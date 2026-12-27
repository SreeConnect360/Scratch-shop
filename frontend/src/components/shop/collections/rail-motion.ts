import { GARMENT_CENTRE_Y } from "./cloth-shape";
import type { RailController } from "./rail-controller";
import { railGap, railY, slotX, spreadShift } from "./rail-math";

/**
 * How the garments move, worked out once per frame. The 3D scene and the plain canvas drawing both
 * use it, so the rail looks and feels the same in every browser.
 */
export const CAMERA_DISTANCE = 7.7;
export const CAMERA_FOV = 28;
export const RAIL_TOP = 1.34;
/** Resting turn on the rail: almost side-on, like clothes in a wardrobe. */
const SIDE_ANGLE = -1.2;
/** Longest step taken at once, so a slow device drops frames instead of slowing down. */
const MAX_FRAME = 0.1;
const FIRST_FRAME = 1 / 60;
const SETTLED = 0.0006;
const WIDE_LAYOUT = 1.05;
/** World units the camera sees from top to bottom at the rail. */
export const VIEW_HEIGHT = 2 * Math.tan((CAMERA_FOV * Math.PI) / 360) * CAMERA_DISTANCE;

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface GarmentMotion {
  open: number;
  focus: number;
  sway: number;
  swayVelocity: number;
  lastX: number;
  velocity: number;
}

const RESTING: GarmentMotion = { open: 0, focus: 0, sway: 0, swayVelocity: 0, lastX: 0, velocity: 0 };

export interface RailState {
  /** 1 while a garment is open in close-up, 0 on the rail. */
  stage: number;
  spin: number;
  motions: readonly GarmentMotion[];
  /** How much is still moving; close to 0 once the last sway dies away. */
  unrest: number;
  isResting: boolean;
}

export const RESTING_RAIL: RailState = { stage: 0, spin: 0, motions: [], unrest: 0, isResting: true };

export interface GarmentPose {
  position: [x: number, y: number, z: number];
  /** Swing of the whole hanger, and its turn around the hook. */
  tilt: number;
  turn: number;
  sway: number;
  opacity: number;
  open: number;
  focus: number;
  tag: { x: number; z: number; tilt: number; turn: number; scale: number };
}

interface RailInput {
  controller: RailController;
  count: number;
  selected: number | null;
  size: { width: number; height: number };
  /** Seconds since the last frame. */
  delta: number;
  reducedMotion: boolean;
}

/** One frame: moves the controller's rail and returns where every garment is now. */
export function advanceRail(state: RailState, input: RailInput) {
  const { controller, count, selected, size, reducedMotion } = input;
  // After a rest, delta covers the whole idle time rather than one frame.
  const dt = state.isResting ? FIRST_FRAME : Math.min(input.delta, MAX_FRAME);
  const ease = (from: number, to: number, speed: number) =>
    reducedMotion ? to : lerp(from, to, 1 - Math.exp(-speed * dt));

  const viewWidth = (VIEW_HEIGHT * size.width) / size.height;
  const gap = railGap(count, viewWidth);
  // The spacing changes when the scene first appears and when a phone is turned. The same garment stays in place.
  const respacing = gap / controller.gap;
  controller.targetOffset *= respacing;
  controller.offset *= respacing;
  controller.viewWidth = viewWidth;
  controller.gap = gap;
  controller.offset = ease(controller.offset, controller.targetOffset, 9);
  const stageTarget = selected === null ? 0 : 1;
  const stage = ease(state.stage, stageTarget, 7);
  const spin = ease(state.spin, controller.spin, 11);

  let unrest =
    Math.abs(spin - controller.spin) +
    Math.abs(controller.offset - controller.targetOffset) +
    Math.abs(stage - stageTarget);

  const eased = Array.from({ length: count }, (_, i) => {
    const motion = state.motions[i] ?? RESTING;
    const openTarget = selected === null && controller.hovered === i ? 1 : 0;
    const focusTarget = selected === i ? 1 : 0;
    const open = ease(motion.open, openTarget, 7);
    const focus = ease(motion.focus, focusTarget, 5);
    unrest += Math.abs(open - openTarget) + Math.abs(focus - focusTarget);
    return { ...motion, open, focus };
  });
  const openAmounts = eased.map((motion) => motion.open);

  const closeUp =
    size.width / size.height > WIDE_LAYOUT
      ? { x: -viewWidth * 0.13, z: 1.9, centre: -0.1 }
      : { x: 0, z: 0.55, centre: -0.08 };

  const garments = eased.map((motion, i) => {
    const { focus, open } = motion;
    const x = slotX(i, count, gap) + controller.offset + spreadShift(i, openAmounts);
    const velocity = (x - motion.lastX) / dt;
    const push = reducedMotion ? 0 : clamp(motion.velocity - velocity, -3, 3);
    const swayVelocity =
      (motion.swayVelocity + push * 0.34) * Math.exp(-3.2 * dt) - motion.sway * 46 * dt;
    const sway = reducedMotion ? 0 : clamp(motion.sway + swayVelocity * dt, -0.5, 0.5);
    unrest += Math.abs(sway) * 0.2 + Math.abs(swayVelocity) * 0.05;

    const lift = Math.sin(focus * Math.PI) * 0.12;
    const pose: GarmentPose = {
      position: [
        lerp(x, closeUp.x, focus),
        lerp(RAIL_TOP + railY(x), closeUp.centre - GARMENT_CENTRE_Y * 0.98, focus) + lift,
        lerp(open * 0.3, closeUp.z, focus),
      ],
      tilt: sway * 0.32 * (1 - focus),
      turn: lerp(SIDE_ANGLE * (1 - open), spin, focus),
      sway: sway * (1 - focus * 0.6),
      opacity: Math.max(focus, 1 - stage),
      open,
      focus,
      tag: {
        x: lerp(0.03, 0.13, open),
        z: lerp(0.06, 0.12, open),
        tilt: sway * 1.4,
        turn: -0.35 + open * 0.35,
        scale: Math.max(0.001, 1 - focus),
      },
    };
    return { pose, motion: { ...motion, sway, swayVelocity, velocity, lastX: x } };
  });

  const next: RailState = {
    stage,
    spin,
    motions: garments.map((garment) => garment.motion),
    unrest,
    isResting: unrest <= SETTLED,
  };
  return { state: next, poses: garments.map((garment) => garment.pose) };
}
