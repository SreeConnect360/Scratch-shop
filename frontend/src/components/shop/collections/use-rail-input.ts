import { useRef, type KeyboardEvent, type PointerEvent, type WheelEvent } from "react";
import { END_SLACK, centredIndex, centringLimit, centringOffset, clampOffset, garmentUnder, indexAt, maxOffset } from "./rail-math";
import type { RailController } from "./rail-controller";

/** Movement, in pixels, before a press counts as a drag instead of a click. */
const DRAG_THRESHOLD = 6;
const SPIN_PER_PIXEL = 0.011;
/** How far a flick carries on, in frames of its last speed. */
const FLICK_CARRY = 9;

const PHONE_WIDTH = 768;

/** On phones the garment in the middle of the rail faces you as you swipe. */
export const isPhoneView = (): boolean => window.innerWidth < PHONE_WIDTH;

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

  const limit = () =>
    isPhoneView() ? centringLimit(count, controller.gap) : maxOffset(count, controller.gap, controller.viewWidth);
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

  const faceMiddle = () => onHover(centredIndex(controller.targetOffset, count, controller.gap));

  /** Phones: comes to rest with the nearest garment in the middle, facing you. */
  const settleOnMiddle = (offset: number) => {
    const index = centredIndex(offset, count, controller.gap);
    slideTo(centringOffset(index, count, controller.gap));
    onHover(index);
  };

  /** Phones: a garment opens in close-up; the empty space around them turns the middle one back. */
  const tap = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const scale = unitsPerPixel(event.currentTarget);
    const index = garmentUnder({
      x: (event.clientX - box.left - box.width / 2) * scale,
      y: (box.top + box.height / 2 - event.clientY) * scale,
      offset: controller.offset,
      count,
      gap: controller.gap,
      facing: controller.hovered,
    });
    if (index === null) onHover(null);
    else onSelect(index);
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
      if (selected === null && event.pointerType === "mouse" && !isPhoneView()) onHover(indexUnder(event));
      return;
    }
    const step = event.clientX - active.lastX;
    const moved = active.moved || Math.abs(event.clientX - active.startX) > DRAG_THRESHOLD;
    if (moved && !active.moved) {
      event.currentTarget.setPointerCapture(event.pointerId);
      if (selected === null && !isPhoneView()) onHover(null);
    }
    press.current = { ...active, lastX: event.clientX, lastStep: step, moved };
    if (!moved) return;
    if (selected !== null) {
      controller.spin += step * SPIN_PER_PIXEL;
      controller.wake();
      return;
    }
    slideTo(controller.targetOffset + step * unitsPerPixel(event.currentTarget), END_SLACK);
    if (isPhoneView()) faceMiddle();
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
      if (isPhoneView()) settleOnMiddle(controller.targetOffset + carry);
      else slideTo(controller.targetOffset + carry);
      return;
    }
    if (isPhoneView()) {
      tap(event);
      return;
    }
    const index = indexUnder(event);
    if (index !== null) onSelect(index);
  };

  const onPointerCancel = () => {
    const wasSwiping = press.current?.moved;
    press.current = null;
    if (selected !== null) return;
    if (isPhoneView() && wasSwiping) settleOnMiddle(controller.targetOffset);
    else slideTo(controller.targetOffset);
  };

  const onPointerLeave = () => {
    // A finger "leaves" whenever it is lifted; the middle garment stays facing you.
    if (!press.current && !isPhoneView()) onHover(null);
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
