package com.reevibes.ai.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import javax.imageio.ImageIO;
import javax.imageio.ImageReadParam;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.awt.Color;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/** The picture other apps show when a product is shared: its photo beside or above the store's name. */
@Service
public class ShareImages {

    /** Wide for link previews, tall for sending the picture itself. */
    public enum Shape {
        WIDE(1200, 630), TALL(1080, 1350);

        private final int width;
        private final int height;

        Shape(int width, int height) {
            this.width = width;
            this.height = height;
        }
    }

    private static final Logger log = LoggerFactory.getLogger(ShareImages.class);
    private static final Duration WAIT = Duration.ofSeconds(8);
    private static final int LARGEST_FILE = 10 << 20;
    private static final long MOST_PIXELS = 60_000_000;
    private static final int NEEDED_SIDE = 1400;
    private static final int MOST_REDIRECTS = 3;
    /** About 100 KB each. */
    static final int KEPT = 120;
    private static final int BAND = 190;
    private static final int LINE = 6;
    private static final Color PAPER = new Color(0xFBF6EC);
    private static final Color PAPER_END = new Color(0xEBD9B4);
    private static final Color GOLD = new Color(0xC8A96A);

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(WAIT).followRedirects(HttpClient.Redirect.NEVER).build();
    private final BufferedImage logo;
    private final Map<String, byte[]> made = Collections.synchronizedMap(new LinkedHashMap<>(KEPT, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, byte[]> oldest) {
            return size() > KEPT;
        }
    });

    public ShareImages() throws IOException {
        logo = ImageIO.read(new ByteArrayInputStream(InvoiceDocuments.file("logo.png")));
    }

    boolean isReady(String photo, Shape shape) {
        return made.containsKey(keyOf(photo, shape));
    }

    private static String keyOf(String photo, Shape shape) {
        return shape + " " + photo;
    }

    /** Empty when the photo cannot be used; the caller then sends the photo's own address. */
    public Optional<byte[]> of(String photo, Shape shape) {
        String key = keyOf(photo, shape);
        byte[] known = made.get(key);
        if (known != null) {
            return Optional.of(known);
        }
        try {
            byte[] picture = draw(read(download(URI.create(photo), MOST_REDIRECTS)), shape);
            made.put(key, picture);
            return Optional.of(picture);
        } catch (IOException | IllegalArgumentException e) {
            log.warn("No share picture from {}: {}", photo, e.getMessage());
            return Optional.empty();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        }
    }

    byte[] draw(BufferedImage photo, Shape shape) throws IOException {
        BufferedImage picture = new BufferedImage(shape.width, shape.height, BufferedImage.TYPE_INT_RGB);
        Graphics2D canvas = picture.createGraphics();
        canvas.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        canvas.setPaint(new GradientPaint(0, 0, PAPER, shape.width, shape.height, PAPER_END));
        canvas.fillRect(0, 0, shape.width, shape.height);
        if (shape == Shape.WIDE) {
            int photoWidth = shape.width / 2;
            cover(canvas, photo, shape.width - photoWidth, photoWidth, shape.height);
            canvas.setColor(GOLD);
            canvas.fillRect(shape.width - photoWidth - LINE, 0, LINE, shape.height);
            placeLogo(canvas, (shape.width - photoWidth - LINE) / 2, shape.height / 2, 460);
        } else {
            int photoHeight = shape.height - BAND;
            cover(canvas, photo, 0, shape.width, photoHeight);
            canvas.setColor(GOLD);
            canvas.fillRect(0, photoHeight, shape.width, LINE);
            placeLogo(canvas, shape.width / 2, photoHeight + LINE + (BAND - LINE) / 2, 470);
        }
        canvas.dispose();
        return PhotoCleaner.write(picture);
    }

    /** Fills the box. What does not fit is cut mostly from the bottom, so faces stay in the picture. */
    private static void cover(Graphics2D canvas, BufferedImage photo, int left, int width, int height) {
        double scale = Math.max((double) width / photo.getWidth(), (double) height / photo.getHeight());
        int partWidth = (int) Math.min(photo.getWidth(), Math.round(width / scale));
        int partHeight = (int) Math.min(photo.getHeight(), Math.round(height / scale));
        int x = (photo.getWidth() - partWidth) / 2;
        int y = (photo.getHeight() - partHeight) / 6;
        canvas.drawImage(photo, left, 0, left + width, height, x, y, x + partWidth, y + partHeight, Color.WHITE, null);
    }

    private void placeLogo(Graphics2D canvas, int middle, int center, int width) {
        int height = logo.getHeight() * width / logo.getWidth();
        canvas.drawImage(logo, middle - width / 2, center - height / 2, width, height, null);
    }

    private byte[] download(URI address, int redirectsLeft) throws IOException, InterruptedException {
        requirePublic(address);
        HttpRequest request = HttpRequest.newBuilder(address).timeout(WAIT)
                .header("Accept", "image/jpeg,image/png,image/webp;q=0.8,image/*;q=0.5").header("User-Agent", "Mozilla/5.0 (compatible; ShopImages)").build();
        HttpResponse<InputStream> answer = http.send(request, HttpResponse.BodyHandlers.ofInputStream());
        try (InputStream body = answer.body()) {
            Optional<String> next = answer.headers().firstValue("Location");
            if (answer.statusCode() / 100 == 3 && next.isPresent() && redirectsLeft > 0) {
                return download(address.resolve(next.get()), redirectsLeft - 1);
            }
            if (answer.statusCode() != 200) {
                throw new IOException("status " + answer.statusCode());
            }
            byte[] file = body.readNBytes(LARGEST_FILE + 1);
            if (file.length > LARGEST_FILE) {
                throw new IOException("too large");
            }
            return file;
        }
    }

    /** The address comes from the catalogue. It must not lead into the server's own network. */
    static void requirePublic(URI address) throws IOException {
        if (!"https".equalsIgnoreCase(address.getScheme()) || address.getHost() == null) {
            throw new IOException("not a web address");
        }
        for (InetAddress place : InetAddress.getAllByName(address.getHost())) {
            boolean isInner = place.isLoopbackAddress() || place.isAnyLocalAddress() || place.isLinkLocalAddress()
                    || place.isSiteLocalAddress() || place.isMulticastAddress() || (place.getAddress()[0] & 0xFE) == 0xFC && place.getAddress().length == 16;
            if (isInner) {
                throw new IOException("not a public address");
            }
        }
    }

    /** Large photos are read with fewer dots, so that one of them cannot fill the server's memory. */
    static BufferedImage read(byte[] file) throws IOException {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(file))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new IOException("not a picture");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if ((long) width * height > MOST_PIXELS) {
                    throw new IOException("too many dots");
                }
                int step = Math.max(1, Math.min(width, height) / NEEDED_SIDE);
                ImageReadParam options = reader.getDefaultReadParam();
                options.setSourceSubsampling(step, step, 0, 0);
                return reader.read(0, options);
            } finally {
                reader.dispose();
            }
        }
    }
}
