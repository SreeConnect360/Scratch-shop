import { useEffect, useMemo, useRef, useState } from "react";
import { createCanvas, drawPriceTag, loadGarmentPhotos, type GarmentPhotos } from "./garment-photos";
import { paintGarment, prepareGarment, strokeTube } from "./garment-painter";
import type { RailController } from "./rail-controller";
import { railY } from "./rail-math";
import { RAIL_TOP, RESTING_RAIL, advanceRail } from "./rail-motion";
import type { RailProduct } from "./rail-products";
import { createLens, paintOrder, project } from "./rail-projection";

interface RailCanvasProps {
  products: RailProduct[];
  selected: number | null;
  controller: RailController;
  reducedMotion: boolean;
  /** False while the rail is scrolled out of view. */
  active: boolean;
}

/** Without a graphics card every pixel is drawn by the processor, so very dense screens are eased. */
const MAX_DENSITY = 1.25;
/** On slower computers a moving rail is drawn with fewer pixels, then sharply once it rests. */
const MOVING_DETAIL = 0.62;
const SLOW_FRAME_MS = 14;
const FAINT_MOVEMENT = 0.04;
const PLAIN_CLOTH = "#8b857b";
const GOLD = [
  { colour: "#7d6432", width: 1, rise: 0 },
  { colour: "#c8a96a", width: 0.76, rise: 0.1 },
  { colour: "#f3e3bf", width: 0.24, rise: 0.4 },
];

/** Loads every photo of the rail; a garment hangs as plain cloth until its own arrives. */
function useGarments(products: RailProduct[]) {
  const [photos, setPhotos] = useState<ReadonlyMap<string, GarmentPhotos>>(new Map());

  useEffect(() => {
    let cancelled = false;
    products.forEach((product) => {
      loadGarmentPhotos(product)
        .then((loaded) => {
          if (!cancelled) setPhotos((known) => new Map(known).set(product.id, loaded));
        })
        .catch((error) => console.warn("[collections] photo unavailable:", error));
    });
    return () => {
      cancelled = true;
    };
  }, [products]);

  const cache = useRef(new Map<string, { photos: GarmentPhotos | null; garment: ReturnType<typeof prepareGarment> }>());
  return useMemo(
    () =>
      products.map((product) => {
        const own = photos.get(product.id) ?? null;
        const known = cache.current.get(product.id);
        if (known && known.photos === own) return known.garment;
        const garment = prepareGarment(own, drawPriceTag(product.price), PLAIN_CLOTH);
        cache.current.set(product.id, { photos: own, garment });
        return garment;
      }),
    [products, photos],
  );
}

/**
 * The clothes rail for browsers that cannot draw 3D (graphics acceleration switched off, or a
 * blocked graphics card). Same camera, cloth and movement as the 3D scene, on a plain canvas.
 */
export default function RailCanvas({ products, selected, controller, reducedMotion, active }: RailCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const garments = useGarments(products);
  const state = useRef(RESTING_RAIL);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context || !active) return;
    const bench = createCanvas(1, 1);
    let frame = 0;
    let last = 0;
    let cost = 0;
    let detail = 1;

    /** Setting the size also wipes the canvas, so this runs only right before drawing. */
    const fitCanvas = () => {
      const density = Math.min(window.devicePixelRatio || 1, MAX_DENSITY) * detail;
      const width = Math.round(canvas.clientWidth * density);
      const height = Math.round(canvas.clientHeight * density);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
    };

    const draw = (now: number) => {
      frame = 0;
      const started = performance.now();
      fitCanvas();
      const { width, height } = canvas;
      if (width === 0 || height === 0) return;
      const { state: next, poses } = advanceRail(state.current, {
        controller,
        count: garments.length,
        selected,
        size: { width, height },
        delta: (now - last) / 1000,
        reducedMotion,
      });
      state.current = next;
      last = now;

      const lens = createLens(width, height);
      context.clearRect(0, 0, width, height);
      context.globalAlpha = 1 - next.stage;
      const bar = Array.from({ length: 25 }, (_, i) => project(lens, [i - 12, RAIL_TOP + railY(i - 12), 0]));
      if (next.stage < 0.99) strokeTube(context, bar, 0.021, GOLD);

      paintOrder(poses).forEach((index) => {
        const pose = poses[index];
        if (pose.opacity < 0.01) return;
        context.globalAlpha = pose.opacity;
        paintGarment(context, bench, lens, garments[index], pose);
      });
      if (next.isResting) {
        const isSharp = detail === 1;
        cost = 0;
        detail = 1;
        if (!isSharp) wake();
        return;
      }
      cost = cost * 0.7 + (performance.now() - started) * 0.3;
      // The last faint sway is slow enough to draw sharply already.
      detail = cost > SLOW_FRAME_MS && next.unrest > FAINT_MOVEMENT ? MOVING_DETAIL : 1;
      wake();
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };

    wake();
    const observer = new ResizeObserver(wake);
    observer.observe(canvas);
    controller.wake = wake;
    return () => {
      controller.wake = () => {};
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [garments, selected, controller, reducedMotion, active]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 h-full w-full" />;
}
