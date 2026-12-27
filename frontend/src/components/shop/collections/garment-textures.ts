import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  LinearMipmapLinearFilter,
  SRGBColorSpace,
  type Texture,
} from "three";
import { drawPriceTag, loadGarmentPhotos, type GarmentPhotos } from "./garment-photos";
import type { RailProduct } from "./rail-products";

/** The photos of one garment, ready for the graphics card. */
export interface GarmentTextures extends Pick<GarmentPhotos, "lining" | "cutoutAspect"> {
  front: Texture;
  back: Texture | null;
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

export async function loadGarmentTextures(
  product: Pick<RailProduct, "image" | "reverseImage">,
): Promise<GarmentTextures> {
  const { front, back, ...rest } = await loadGarmentPhotos(product);
  return { ...rest, front: toTexture(front), back: back && toTexture(back) };
}

export function disposeGarmentTextures(textures: GarmentTextures) {
  textures.front.dispose();
  textures.back?.dispose();
}

export const createTagTexture = (price: string): Texture => toTexture(drawPriceTag(price));
