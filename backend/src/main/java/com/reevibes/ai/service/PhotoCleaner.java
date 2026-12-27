package com.reevibes.ai.service;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageInputStream;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Iterator;

/**
 * Draws an uploaded photo again as a plain JPEG. That drops the place and phone details cameras write into the
 * file, and anything that is not a picture never gets stored.
 */
final class PhotoCleaner {

    private static final int LONGEST_SIDE = 1600;
    private static final long MAX_PIXELS = 30_000_000;
    private static final float QUALITY = 0.82f;
    private static final int EXIF_MARKER = 0xE1;
    private static final int IMAGE_DATA_MARKER = 0xDA;
    private static final int ORIENTATION_TAG = 0x0112;

    private PhotoCleaner() {
    }

    static byte[] clean(byte[] upload) {
        try {
            BufferedImage photo = read(upload);
            int turn = orientation(upload);
            boolean isSideways = turn >= 5;
            double scale = Math.min(1, (double) LONGEST_SIDE / Math.max(photo.getWidth(), photo.getHeight()));
            int width = Math.max(1, (int) Math.round(photo.getWidth() * scale));
            int height = Math.max(1, (int) Math.round(photo.getHeight() * scale));
            BufferedImage plain = new BufferedImage(isSideways ? height : width, isSideways ? width : height,
                    BufferedImage.TYPE_INT_RGB);
            Graphics2D canvas = plain.createGraphics();
            canvas.setColor(Color.WHITE);
            canvas.fillRect(0, 0, plain.getWidth(), plain.getHeight());
            canvas.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            canvas.transform(upright(turn, width, height));
            canvas.drawImage(photo, 0, 0, width, height, null);
            canvas.dispose();
            return write(plain);
        } catch (IOException | RuntimeException e) {
            throw CustomerPhotos.refused("A photo could not be read. Please choose a JPG or PNG photo.");
        }
    }

    private static BufferedImage read(byte[] upload) throws IOException {
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(upload))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new IOException("not a picture");
            }
            ImageReader reader = readers.next();
            try {
                reader.setInput(input, true, true);
                // Checked before decoding: a tiny file can claim a size that fills the server's memory.
                if ((long) reader.getWidth(0) * reader.getHeight(0) > MAX_PIXELS) {
                    throw new IOException("too large");
                }
                return reader.read(0);
            } finally {
                reader.dispose();
            }
        }
    }

    private static byte[] write(BufferedImage photo) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        ImageWriter writer = ImageIO.getImageWritersByFormatName("jpeg").next();
        try (var output = ImageIO.createImageOutputStream(bytes)) {
            writer.setOutput(output);
            ImageWriteParam options = writer.getDefaultWriteParam();
            options.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            options.setCompressionQuality(QUALITY);
            writer.write(null, new IIOImage(photo, null, null), options);
        } finally {
            writer.dispose();
        }
        return bytes.toByteArray();
    }

    /** Phones save photos lying on their side and note how to turn them (1 to 8). */
    private static AffineTransform upright(int turn, int width, int height) {
        return switch (turn) {
            case 2 -> new AffineTransform(-1, 0, 0, 1, width, 0);
            case 3 -> new AffineTransform(-1, 0, 0, -1, width, height);
            case 4 -> new AffineTransform(1, 0, 0, -1, 0, height);
            case 5 -> new AffineTransform(0, 1, 1, 0, 0, 0);
            case 6 -> new AffineTransform(0, 1, -1, 0, height, 0);
            case 7 -> new AffineTransform(0, -1, -1, 0, height, width);
            case 8 -> new AffineTransform(0, -1, 1, 0, 0, width);
            default -> new AffineTransform();
        };
    }

    static int orientation(byte[] file) {
        try {
            ByteBuffer data = ByteBuffer.wrap(file);
            if ((data.getShort(0) & 0xFFFF) != 0xFFD8) {
                return 1;
            }
            int at = 2;
            while (at + 4 < file.length && (file[at] & 0xFF) == 0xFF) {
                int marker = file[at + 1] & 0xFF;
                if (marker == EXIF_MARKER && data.getInt(at + 4) == 0x45786966) {
                    return orientationIn(data, at + 10);
                }
                if (marker == IMAGE_DATA_MARKER) {
                    return 1;
                }
                at += 2 + (data.getShort(at + 2) & 0xFFFF);
            }
        } catch (IndexOutOfBoundsException e) {
            // A damaged note about the direction is no reason to refuse the photo.
            return 1;
        }
        return 1;
    }

    private static int orientationIn(ByteBuffer data, int start) {
        data.order(data.getShort(start) == 0x4949 ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
        int directory = start + data.getInt(start + 4);
        int entries = data.getShort(directory) & 0xFFFF;
        for (int i = 0; i < entries; i++) {
            int entry = directory + 2 + i * 12;
            if ((data.getShort(entry) & 0xFFFF) == ORIENTATION_TAG) {
                return data.getShort(entry + 8);
            }
        }
        return 1;
    }
}
