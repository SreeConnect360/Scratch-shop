import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  type Texture,
} from "three";
import { getSizedImage } from "@/lib/image-size";
import type { RailProduct } from "./rail-products";

const PHOTO_WIDTH = 768;
const PHOTO_HEIGHT = 1024;
/** Sharp enough for an opened garment, and far smaller than the original upload. */
const DOWNLOAD_WIDTH = 768;
const SAMPLE_SIZE = 48;
const TAG_WIDTH = 160;
const TAG_HEIGHT = 224;
/** Below this alpha a pixel counts as empty background. */
const EMPTY_ALPHA = 24;

export interface GarmentTextures {
  front: Texture;
  /** Second photo, or a plain silhouette for cut-outs. Null means plain cloth. */
  back: Texture | null;
  /** Colour of the cloth where no photo is printed, taken from the photo. */
  lining: string;
  /** Width / height when the photo is a cut-out on a transparent background, else null. */
  cutoutAspect: number | null;
}

interface PhotoSample {
  lining: string;
  /** Bounding box of the visible pixels as 0..1 fractions, when the background is transparent. */
  bounds: { x: number; y: number; width: number; height: number } | null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load product photo ${src}`));
    image.src = getSizedImage(src, DOWNLOAD_WIDTH);
  });
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("2D canvas is not available");
  return { canvas, context };
}

function toTexture(canvas: HTMLCanvasElement): Texture {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = ClampToEdgeWrapping;
  texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  return texture;
}

function samplePhoto(image: HTMLImageElement): PhotoSample {
  const { canvas, context } = createCanvas(SAMPLE_SIZE, SAMPLE_SIZE);
  context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const total = [0, 0, 0];
  let weight = 0;
  let minX = SAMPLE_SIZE;
  let minY = SAMPLE_SIZE;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < SAMPLE_SIZE; y++) {
    for (let x = 0; x < SAMPLE_SIZE; x++) {
      const at = (y * SAMPLE_SIZE + x) * 4;
      if (data[at + 3] < EMPTY_ALPHA) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      // The middle of the frame is where the garment is.
      const centred = 1 - Math.abs(x / SAMPLE_SIZE - 0.5) * 1.8;
      total[0] += data[at] * centred;
      total[1] += data[at + 1] * centred;
      total[2] += data[at + 2] * centred;
      weight += centred;
    }
  }
  const [r, g, b] = total.map((sum) => Math.round(sum / Math.max(weight, 1)));
  const corners = [0, SAMPLE_SIZE - 1, SAMPLE_SIZE * (SAMPLE_SIZE - 1), SAMPLE_SIZE ** 2 - 1];
  const isCutout = maxX >= 0 && corners.every((i) => data[i * 4 + 3] < EMPTY_ALPHA);
  return {
    lining: `rgb(${r}, ${g}, ${b})`,
    bounds: isCutout
      ? {
          x: minX / SAMPLE_SIZE,
          y: minY / SAMPLE_SIZE,
          width: (maxX - minX + 1) / SAMPLE_SIZE,
          height: (maxY - minY + 1) / SAMPLE_SIZE,
        }
      : null,
  };
}

/** Fills the cloth with the photo, keeping the top of tall photos in frame. */
function drawCover(image: HTMLImageElement): HTMLCanvasElement {
  const { canvas, context } = createCanvas(PHOTO_WIDTH, PHOTO_HEIGHT);
  const scale = Math.max(PHOTO_WIDTH / image.naturalWidth, PHOTO_HEIGHT / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, (PHOTO_WIDTH - width) / 2, (PHOTO_HEIGHT - height) * 0.3, width, height);
  return canvas;
}

function drawCutout(image: HTMLImageElement, bounds: NonNullable<PhotoSample["bounds"]>) {
  const sw = image.naturalWidth * bounds.width;
  const sh = image.naturalHeight * bounds.height;
  const scale = Math.min(PHOTO_WIDTH / sw, PHOTO_HEIGHT / sh);
  const { canvas, context } = createCanvas(Math.round(sw * scale), Math.round(sh * scale));
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image,
    image.naturalWidth * bounds.x,
    image.naturalHeight * bounds.y,
    sw,
    sh,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  return canvas;
}

/** The same outline in plain cloth, for the reverse of a cut-out with a single photo. */
function drawSilhouette(source: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const { canvas, context } = createCanvas(source.width, source.height);
  context.translate(source.width, 0);
  context.scale(-1, 1);
  context.drawImage(source, 0, 0);
  context.globalCompositeOperation = "source-in";
  context.fillStyle = colour;
  context.fillRect(0, 0, source.width, source.height);
  return canvas;
}

export async function loadGarmentTextures({
  image: photo,
  reverseImage,
}: Pick<RailProduct, "image" | "reverseImage">): Promise<GarmentTextures> {
  const [image, reverse] = await Promise.all([
    loadImage(photo),
    reverseImage
      ? loadImage(reverseImage).catch((error) => {
          console.warn("[collections] reverse photo skipped:", error);
          return null;
        })
      : null,
  ]);
  const { lining, bounds } = samplePhoto(image);
  const front = bounds ? drawCutout(image, bounds) : drawCover(image);

  let back: HTMLCanvasElement | null = bounds ? drawSilhouette(front, lining) : null;
  if (reverse) {
    const reverseBounds = bounds ? samplePhoto(reverse).bounds : null;
    if (!bounds) back = drawCover(reverse);
    else if (reverseBounds) back = drawCutout(reverse, reverseBounds);
  }

  return {
    front: toTexture(front),
    back: back && toTexture(back),
    lining,
    cutoutAspect: bounds ? front.width / front.height : null,
  };
}

export function disposeGarmentTextures(textures: GarmentTextures) {
  textures.front.dispose();
  textures.back?.dispose();
}

/** White swing tag with the price, like the ones clipped to each hanger. */
export function createTagTexture(price: string): Texture {
  const { canvas, context } = createCanvas(TAG_WIDTH, TAG_HEIGHT);
  context.fillStyle = "#fffdf8";
  context.fillRect(0, 0, TAG_WIDTH, TAG_HEIGHT);
  context.strokeStyle = "#c8a96a";
  context.lineWidth = 6;
  context.strokeRect(3, 3, TAG_WIDTH - 6, TAG_HEIGHT - 6);
  context.fillStyle = "#b8954f";
  context.beginPath();
  context.arc(TAG_WIDTH / 2, 26, 9, 0, Math.PI * 2);
  context.fill();
  context.textAlign = "center";
  context.fillStyle = "#1b1712";
  context.font = "700 34px 'Playfair Display', Georgia, serif";
  context.fillText("Ree", TAG_WIDTH / 2, 92);
  context.fillText("Vibes", TAG_WIDTH / 2, 126);
  context.font = "700 38px Inter, system-ui, sans-serif";
  context.fillText(price, TAG_WIDTH / 2, 188, TAG_WIDTH - 16);
  return toTexture(canvas);
}
