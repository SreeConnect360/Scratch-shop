import { useState, type PointerEvent } from "react";

const MIN_ZOOM = 1;
const MAX_ZOOM = 2;

interface ImagePosition {
  focalX: number;
  focalY: number;
  scale: number;
}

interface ImageFocalAdjusterProps extends Partial<ImagePosition> {
  imageUrl: string;
  aspectRatioClass?: string;
  onChange: (position: ImagePosition) => void;
}

const toPercent = (value: number): number => Math.min(100, Math.max(0, Math.round(value)));

/** Drag on the photo to pick the part that must stay visible when the shop crops it. */
export function ImageFocalAdjuster({ imageUrl, focalX = 50, focalY = 50, scale = 1, aspectRatioClass = "aspect-[21/9]", onChange }: ImageFocalAdjusterProps) {
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  if (!imageUrl.trim()) return null;
  if (brokenUrl === imageUrl) return <p role="alert" className="text-sm text-rose-500">This photo link does not open. Paste another one.</p>;

  const x = toPercent(focalX);
  const y = toPercent(focalY);
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, scale));
  const isMoved = x !== 50 || y !== 50 || zoom !== MIN_ZOOM;

  const moveTo = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (!box.width || !box.height) return;
    onChange({ focalX: toPercent(((event.clientX - box.left) / box.width) * 100), focalY: toPercent(((event.clientY - box.top) / box.height) * 100), scale: zoom });
  };

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Drag the circle to the part of the photo that must stay visible.</p>
      <div
        className={`relative max-h-64 w-full touch-none select-none overflow-hidden rounded-lg border border-foreground/15 ${aspectRatioClass} cursor-crosshair`}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); moveTo(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) moveTo(event); }}
      >
        <img
          src={imageUrl}
          alt=""
          draggable={false}
          onError={() => setBrokenUrl(imageUrl)}
          className="pointer-events-none h-full w-full object-cover"
          style={{ objectPosition: `${x}% ${y}%`, transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` }}
        />
        <span className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-black/30 shadow-lg" style={{ left: `${x}%`, top: `${y}%` }} />
      </div>
      <div className="flex min-h-11 items-center gap-4">
        <label className="flex flex-1 items-center gap-3 text-sm text-foreground">
          Zoom
          <input type="range" min={MIN_ZOOM} max={MAX_ZOOM} step={0.05} value={zoom} onChange={(event) => onChange({ focalX: x, focalY: y, scale: Number(event.target.value) })} className="h-11 flex-1 cursor-pointer accent-accent" />
        </label>
        <button type="button" disabled={!isMoved} onClick={() => onChange({ focalX: 50, focalY: 50, scale: MIN_ZOOM })} className="min-h-11 cursor-pointer px-2 text-sm text-muted-foreground transition-colors hover:text-foreground disabled:cursor-default disabled:opacity-40">
          Reset
        </button>
      </div>
    </div>
  );
}
