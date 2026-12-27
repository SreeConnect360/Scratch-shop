import * as Dialog from "@radix-ui/react-dialog";
import { animate, motion, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Minus, Plus, X } from "@/components/icons";
import { CARD_WIDTHS, getImageSet, getSizedImage, VIEWER_WIDTHS } from "@/lib/image-size";
import { springs } from "@/lib/motion";
import {
  fitPhoto,
  keepInView,
  MAX_ZOOM,
  MIN_ZOOM,
  STEP_ZOOM,
  swipeStep,
  WHOLE_PHOTO,
  zoomAt,
  type PhotoView,
} from "@/lib/photo-zoom";
import { cn } from "@/lib/utils";

type Props = {
  photos: string[];
  name: string;
  index: number;
  onIndexChange: (index: number) => void;
  isOpen: boolean;
  onClose: () => void;
};

const TAP_MOVE = 8;
const DOUBLE_TAP_MS = 300;
const CLOSE_PULL = 110;
const WHEEL_SPEED = 0.0022;
const ZOOMED = 1.02;
const BUTTON_ZOOM = 1.6;
const ROUND = "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/12 text-white backdrop-blur-md transition-colors hover:bg-white/25 disabled:cursor-default disabled:opacity-35";

/** Full-screen photos: pinch, double tap, click or wheel to zoom; drag to look around; swipe to turn. */
export function PhotoViewer({ isOpen, onClose, ...rest }: Props) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          data-no-press
          // It fills the screen, so anything outside it is a menu or message lying on top.
          onInteractOutside={(event) => event.preventDefault()}
          className="fixed inset-0 z-[210] flex select-none flex-col bg-black text-white outline-none data-[state=open]:animate-in data-[state=open]:fade-in data-[state=closed]:animate-out data-[state=closed]:fade-out"
        >
          <Dialog.Title className="sr-only">Photos of {rest.name}</Dialog.Title>
          <Stage {...rest} onClose={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

interface Finger {
  x: number;
  y: number;
}

/** What one touch or mouse drag has done since it began. */
interface Gesture {
  start: Finger;
  last: Finger;
  lastTime: number;
  speed: number;
  hasMoved: boolean;
  /** A pinch never ends as a tap or a swipe. */
  wasPinch: boolean;
  axis: "x" | "y" | null;
}

function usePhotoStage({ photos, index, onIndexChange, onClose }: Omit<Props, "isOpen" | "name">) {
  const stage = useRef<HTMLDivElement>(null);
  const view = useRef<PhotoView>(WHOLE_PHOTO);
  const fingers = useRef(new Map<number, Finger>());
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState(MIN_ZOOM);
  const isStill = useReducedMotion();
  const track = useMotionValue(0);
  const [scale, x, y] = [useMotionValue(1), useMotionValue(0), useMotionValue(0)];
  const isZoomed = zoom > ZOOMED;

  const screen = () => {
    const box = stage.current?.getBoundingClientRect();
    return { left: box?.left ?? 0, top: box?.top ?? 0, width: box?.width || 1, height: box?.height || 1 };
  };
  const fromCentre = (point: Finger): Finger => {
    const { left, top, width, height } = screen();
    return { x: point.x - left - width / 2, y: point.y - top - height / 2 };
  };
  const fitted = () => {
    const image = stage.current?.querySelector<HTMLImageElement>(`[data-photo="${index}"]`);
    return fitPhoto({ width: image?.naturalWidth ?? 0, height: image?.naturalHeight ?? 0 }, screen());
  };

  const show = (next: PhotoView, isSmooth: boolean) => {
    const kept = keepInView(next, fitted(), screen());
    view.current = kept;
    setZoom(kept.scale);
    const glide = isSmooth && !isStill;
    ([[scale, kept.scale], [x, kept.x], [y, kept.y]] as const).forEach(([value, target]) => {
      value.stop();
      if (glide) animate(value, target, springs.smooth);
      else value.set(target);
    });
  };
  const settleTrack = (to: number) => {
    const target = -to * screen().width;
    if (isStill) track.set(target);
    else animate(track, target, springs.smooth);
  };
  const turn = (step: number) => {
    const next = Math.min(photos.length - 1, Math.max(0, index + step));
    if (next === index) return settleTrack(index);
    show(WHOLE_PHOTO, false);
    onIndexChange(next);
  };
  const zoomBy = (factor: number) => show(zoomAt(view.current, view.current.scale * factor, { x: 0, y: 0 }), true);
  const toggleZoom = (point: Finger) =>
    show(isZoomed ? WHOLE_PHOTO : zoomAt(view.current, STEP_ZOOM, fromCentre(point)), true);

  // The first photo is placed at once; later ones slide in.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current) settleTrack(index);
    else track.set(-index * screen().width);
    placed.current = true;
  }, [index]);
  useEffect(() => {
    const onResize = () => {
      track.set(-index * screen().width);
      show(WHOLE_PHOTO, false);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [index]);

  // React listens to the wheel passively, which would let the page zoom or scroll as well.
  useEffect(() => {
    const element = stage.current;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * WHEEL_SPEED * (event.ctrlKey ? 4 : 1));
      show(zoomAt(view.current, view.current.scale * factor, fromCentre({ x: event.clientX, y: event.clientY })), false);
    };
    element?.addEventListener("wheel", onWheel, { passive: false });
    return () => element?.removeEventListener("wheel", onWheel);
  });

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, point);
    if (fingers.current.size > 1) {
      if (gesture.current) gesture.current.wasPinch = true;
      settleTrack(index);
      return;
    }
    track.stop();
    gesture.current = { start: point, last: point, lastTime: event.timeStamp, speed: 0, hasMoved: false, wasPinch: false, axis: null };
  };

  const pinch = (moved: number, point: Finger) => {
    const other = [...fingers.current].find(([id]) => id !== moved)?.[1];
    const before = fingers.current.get(moved);
    if (!other || !before) return;
    const spread = (finger: Finger) => Math.hypot(finger.x - other.x, finger.y - other.y);
    const middle = (finger: Finger) => fromCentre({ x: (finger.x + other.x) / 2, y: (finger.y + other.y) / 2 });
    const [from, to] = [middle(before), middle(point)];
    const zoomed = zoomAt(view.current, view.current.scale * (spread(point) / Math.max(1, spread(before))), from);
    show({ ...zoomed, x: zoomed.x + to.x - from.x, y: zoomed.y + to.y - from.y }, false);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!active || !fingers.current.has(event.pointerId)) return;
    const point = { x: event.clientX, y: event.clientY };
    if (fingers.current.size > 1) {
      pinch(event.pointerId, point);
      fingers.current.set(event.pointerId, point);
      return;
    }
    fingers.current.set(event.pointerId, point);
    const [stepX, stepY] = [point.x - active.last.x, point.y - active.last.y];
    const [farX, farY] = [point.x - active.start.x, point.y - active.start.y];
    active.speed = stepX / Math.max(1, event.timeStamp - active.lastTime);
    active.last = point;
    active.lastTime = event.timeStamp;
    if (!active.hasMoved && Math.hypot(farX, farY) < TAP_MOVE) return;
    active.hasMoved = true;
    active.axis ??= Math.abs(farX) >= Math.abs(farY) ? "x" : "y";
    if (isZoomed) {
      const { scale: now, x: px, y: py } = view.current;
      show({ scale: now, x: px + stepX, y: py + stepY }, false);
    } else if (!active.wasPinch && active.axis === "x") {
      const isPastEnd = (index === 0 && farX > 0) || (index === photos.length - 1 && farX < 0);
      track.set(-index * screen().width + farX * (isPastEnd ? 0.3 : 1));
    } else if (!active.wasPinch) {
      y.set(Math.max(0, farY));
    }
  };

  const onTap = (event: PointerEvent, point: Finger) => {
    if (event.pointerType === "mouse") return toggleZoom(point);
    const previous = lastTap.current;
    const isSecond = previous && event.timeStamp - previous.time < DOUBLE_TAP_MS && Math.hypot(point.x - previous.x, point.y - previous.y) < 40;
    lastTap.current = isSecond ? null : { time: event.timeStamp, ...point };
    if (isSecond) toggleZoom(point);
  };

  const endPointer = (event: PointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!fingers.current.delete(event.pointerId) || !active) return;
    if (fingers.current.size > 0) {
      // The finger that stays down carries on from where it is.
      active.last = [...fingers.current.values()][0];
      return;
    }
    gesture.current = null;
    if (active.wasPinch) return view.current.scale < 1.1 ? show(WHOLE_PHOTO, true) : undefined;
    if (event.type === "pointercancel") return isZoomed ? undefined : (show(WHOLE_PHOTO, true), settleTrack(index));
    const point = { x: event.clientX, y: event.clientY };
    if (!active.hasMoved) return onTap(event, point);
    if (isZoomed) return;
    if (active.axis === "x") return turn(swipeStep(point.x - active.start.x, active.speed, screen().width));
    if (point.y - active.start.y > CLOSE_PULL) onClose();
    else show(WHOLE_PHOTO, true);
  };

  return {
    stage, track, scale, x, y, zoom, isZoomed, turn, zoomBy,
    handlers: { onPointerDown, onPointerMove, onPointerUp: endPointer, onPointerCancel: endPointer },
  };
}

function Stage({ photos, name, index, onIndexChange, onClose }: Omit<Props, "isOpen">) {
  const { stage, track, scale, x, y, zoom, isZoomed, turn, zoomBy, handlers } = usePhotoStage({ photos, index, onIndexChange, onClose });
  const hasMany = photos.length > 1;

  // Pressing the photo leaves no button focused, so keys are read from the whole window.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") turn(1);
      if (event.key === "ArrowLeft") turn(-1);
      if (event.key === "+" || event.key === "=") zoomBy(BUTTON_ZOOM);
      if (event.key === "-") zoomBy(1 / BUTTON_ZOOM);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <div className="flex h-full flex-col">
      <div className="z-10 flex items-center gap-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5">
        <span className="mr-auto text-sm tabular-nums text-white/75" aria-live="polite">{index + 1} / {photos.length}</span>
        <RoundButton label="Zoom out" isDisabled={zoom <= MIN_ZOOM} onClick={() => zoomBy(1 / BUTTON_ZOOM)}><Minus size={18} /></RoundButton>
        <RoundButton label="Zoom in" isDisabled={zoom >= MAX_ZOOM} onClick={() => zoomBy(BUTTON_ZOOM)}><Plus size={18} /></RoundButton>
        <RoundButton label="Close photos" onClick={onClose}><X size={20} /></RoundButton>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={stage}
          {...handlers}
          className={cn("absolute inset-0 touch-none overflow-hidden", isZoomed ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in")}
        >
          <motion.div style={{ x: track }} className="absolute inset-0">
            {photos.map((photo, place) => {
              const isShown = place === index;
              return (
                <div key={photo + place} aria-hidden={!isShown} className="absolute inset-0" style={{ left: `${place * 100}%`, right: `${-place * 100}%` }}>
                  {Math.abs(place - index) <= 1 && (
                    <motion.img
                      data-photo={place}
                      src={getSizedImage(photo, VIEWER_WIDTHS[1])}
                      srcSet={getImageSet(photo, VIEWER_WIDTHS)}
                      sizes={isShown && isZoomed ? "250vw" : "100vw"}
                      alt={isShown ? `${name}, photo ${place + 1}` : ""}
                      draggable={false}
                      style={{
                        ...(isShown ? { scale, x, y } : {}),
                        // The copy from the page is already here, so it shows until the sharp one arrives.
                        backgroundImage: `url("${getSizedImage(photo, CARD_WIDTHS[3])}")`,
                      }}
                      className="h-full w-full bg-contain bg-center bg-no-repeat object-contain will-change-transform"
                    />
                  )}
                </div>
              );
            })}
          </motion.div>
        </div>
        {hasMany && (
          <>
            <RoundButton label="Previous photo" isDisabled={index === 0} onClick={() => turn(-1)} className="absolute left-5 top-1/2 -translate-y-1/2 max-sm:hidden"><ChevronLeft size={22} /></RoundButton>
            <RoundButton label="Next photo" isDisabled={index === photos.length - 1} onClick={() => turn(1)} className="absolute right-5 top-1/2 -translate-y-1/2 max-sm:hidden"><ChevronRight size={22} /></RoundButton>
          </>
        )}
      </div>

      <div className="z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
        {hasMany && (
          <div className="no-scrollbar mx-auto flex w-fit max-w-full gap-2 overflow-x-auto">
            {photos.map((photo, place) => (
              <button
                key={photo + place}
                type="button"
                aria-label={`Photo ${place + 1}`}
                aria-current={place === index}
                onClick={() => turn(place - index)}
                className={cn("h-14 w-11 shrink-0 cursor-pointer overflow-hidden rounded-md border-2 transition-[opacity,border-color]", place === index ? "border-white" : "border-transparent opacity-50 hover:opacity-90")}
              >
                <img src={getSizedImage(photo, CARD_WIDTHS[0])} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <p className="mt-2 text-center text-xs text-white/60">
          <span className="[@media(pointer:coarse)]:hidden">Click or scroll to zoom. Drag to look around.</span>
          <span className="hidden [@media(pointer:coarse)]:inline">Pinch or double tap to zoom.{hasMany && " Swipe for more photos."}</span>
        </p>
      </div>
    </div>
  );
}

type RoundButtonProps = { label: string; onClick: () => void; isDisabled?: boolean; className?: string; children: ReactNode };

function RoundButton({ label, onClick, isDisabled, className, children }: RoundButtonProps) {
  return (
    <button type="button" aria-label={label} disabled={isDisabled} onClick={onClick} className={cn(ROUND, className)}>
      {children}
    </button>
  );
}
