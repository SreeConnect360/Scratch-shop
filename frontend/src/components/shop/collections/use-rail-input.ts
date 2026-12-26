import { useRef, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import { END_SLACK, clampOffset, indexAt, maxOffset } from "./rail-math";
import type { RailController } from "./rail-controller";

/** Movement, in pixels, before a press counts as a drag instead of a click. */
const DRAG_THRESHOLD = 6;
const SPIN_PER_PIXEL = 0.011;
/** How far a flick carries on, in frames of its last speed. */
const FLICK_CARRY = 9;

interface RailInputOptions {
  controller: RailController;
  count: number;
  selected: number | null;
  onHover: (index: number | null) => void;
  onSelect: (index: number) => void;
  /** Called after the opened garment is turned by hand. */
  onSpin: (radians: number) => void;
}

interface Press {
  pointerId: number;
  startX: number;
  lastX: number;
  lastStep: number;
  moved: boolean;
}

export function useRailInput({
  controller,
  count,
  selected,
  onHover,
  onSelect,
  onSpin,
}: RailInputOptions) {
  const press = useRef<Press | null>(null);

  const limit = () => maxOffset(count, controller.gap, controller.viewWidth);
  const unitsPerPixel = (element: Element) =>
    controller.viewWidth / element.getBoundingClientRect().width;

  const indexUnder = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const height = (event.clientY - box.top) / box.height;
    if (height < 0.12 || height > 0.92) return null;
    const x = (event.clientX - box.left - box.width / 2) * unitsPerPixel(event.currentTarget);
    return indexAt(x, controller.offset, count, controller.gap);
  };

  const slideTo = (offset: number, slack = 0) => {
    controller.targetOffset = clampOffset(offset, limit(), slack);
    controller.wake();
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    press.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
      lastStep: 0,
      moved: false,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const active = press.current;
    if (!active || active.pointerId !== event.pointerId) {
      if (selected === null && event.pointerType === "mouse") onHover(indexUnder(event));
      return;
    }
    const step = event.clientX - active.lastX;
    const moved = active.moved || Math.abs(event.clientX - active.startX) > DRAG_THRESHOLD;
    if (moved && !active.moved) {
      event.currentTarget.setPointerCapture(event.pointerId);
      if (selected === null) onHover(null);
    }
    press.current = { ...active, lastX: event.clientX, lastStep: step, moved };
    if (!moved) return;
    if (selected !== null) {
      controller.spin += step * SPIN_PER_PIXEL;
      controller.wake();
      return;
    }
    slideTo(controller.targetOffset + step * unitsPerPixel(event.currentTarget), END_SLACK);
  };

  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    const active = press.current;
    press.current = null;
    if (!active || active.pointerId !== event.pointerId) return;
    if (selected !== null) {
      if (active.moved) onSpin(controller.spin);
      return;
    }
    if (active.moved) {
      const carry = active.lastStep * FLICK_CARRY * unitsPerPixel(event.currentTarget);
      slideTo(controller.targetOffset + carry);
      return;
    }
    const index = indexUnder(event);
    if (index !== null) onSelect(index);
  };

  const onPointerCancel = () => {
    press.current = null;
    if (selected === null) slideTo(controller.targetOffset);
  };

  const onPointerLeave = () => {
    if (!press.current) onHover(null);
  };

  const onWheel = (event: WheelEvent<HTMLElement>) => {
    if (selected !== null || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    slideTo(controller.targetOffset - event.deltaX * unitsPerPixel(event.currentTarget));
  };

  /** Brings a garment into view when it is reached from the keyboard. */
  const reveal = (index: number) => {
    const resting = (index - (count - 1) / 2) * controller.gap;
    const reach = controller.viewWidth / 2 - 0.8;
    const shown = resting + controller.targetOffset;
    if (Math.abs(shown) > reach) slideTo(Math.sign(shown) * reach - resting);
  };

  return {
    reveal,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onWheel,
    },
  };
}

/** Left and right arrows walk along the row of piece buttons. */
export function moveFocusAlongRow(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
  if (!step) return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
  const next = buttons[buttons.indexOf(document.activeElement as HTMLButtonElement) + step];
  if (!next) return;
  event.preventDefault();
  next.focus();
}
