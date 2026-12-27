import type { Point3 } from "./cloth-shape";
import { swayDepth } from "./cloth-shape";
import { CAMERA_DISTANCE, VIEW_HEIGHT, type GarmentPose } from "./rail-motion";

/** The 3D scene's camera, worked out by hand for drawing without a graphics card. */
export interface Lens {
  centreX: number;
  centreY: number;
  /** Pixels per world unit, times the camera distance. */
  focal: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
  /** Pixels per world unit at this depth. */
  scale: number;
}

export function createLens(width: number, height: number): Lens {
  return { centreX: width / 2, centreY: height / 2, focal: (height / VIEW_HEIGHT) * CAMERA_DISTANCE };
}

export function project(lens: Lens, [x, y, z]: Point3): ScreenPoint {
  const scale = lens.focal / (CAMERA_DISTANCE - z);
  return { x: lens.centreX + x * scale, y: lens.centreY - y * scale, scale };
}

function turnY([x, y, z]: Point3, angle: number): Point3 {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos + z * sin, y, z * cos - x * sin];
}

function tiltZ([x, y, z]: Point3, angle: number): Point3 {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [x * cos - y * sin, x * sin + y * cos, z];
}

const add = (a: Point3, b: Point3): Point3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** A point on the garment, in the garment's own measure, to the world. */
export function garmentToWorld(pose: GarmentPose, point: Point3): Point3 {
  return add(tiltZ(turnY(point, pose.turn), pose.tilt), pose.position);
}

/** The same for the cloth, which also trails behind when the rail moves. */
export function clothToWorld(pose: GarmentPose, [x, y, z]: Point3): Point3 {
  return garmentToWorld(pose, [x, y, z + swayDepth(x, y, pose.sway)]);
}

/** A point on the price tag, which hangs from the hook and faces the room. */
export function tagToWorld({ tag, tilt, position }: GarmentPose, [x, y]: Point3): Point3 {
  const hung = tiltZ(turnY([x * tag.scale, y * tag.scale, 0], tag.turn), tag.tilt);
  return add(tiltZ(add(hung, [tag.x, -0.03, tag.z]), tilt), position);
}

/** Direction a surface faces after the garment has turned. */
export const facing = (pose: GarmentPose, normal: Point3): Point3 => turnY(normal, pose.turn);

/**
 * Back to front. Side-on garments are parallel sheets, so the further one is the one whose plane is
 * further from the camera; an opened garment always comes last.
 */
export function paintOrder(poses: readonly GarmentPose[]): number[] {
  const depth = ({ position, turn, open, focus }: GarmentPose) => {
    const [nx, , nz] = turnY([0, 0, 1], turn);
    const distance = Math.abs(nz * (CAMERA_DISTANCE - position[2]) - nx * position[0]);
    return distance - (open + focus) * 100;
  };
  return poses
    .map((pose, index) => ({ index, depth: depth(pose) }))
    .sort((a, b) => b.depth - a.depth)
    .map(({ index }) => index);
}
