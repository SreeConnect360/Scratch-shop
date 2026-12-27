/** Maths of the full-screen photo viewer. Positions are pixels from the centre of the screen. */

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 5;
/** Zoom reached by a click or a double tap. */
export const STEP_ZOOM = 2.5;
const SWIPE_PART = 0.22;
const FLICK_SPEED = 0.45;

export interface Size {
  width: number;
  height: number;
}

export interface PhotoView {
  scale: number;
  x: number;
  y: number;
}

export const WHOLE_PHOTO: PhotoView = { scale: MIN_ZOOM, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Size of a photo when all of it is shown inside the screen. */
export function fitPhoto(photo: Size, screen: Size): Size {
  if (photo.width <= 0 || photo.height <= 0) return screen;
  const scale = Math.min(screen.width / photo.width, screen.height / photo.height);
  return { width: photo.width * scale, height: photo.height * scale };
}

/** Stops a photo being pushed away from the edges of the screen. */
export function keepInView({ scale, x, y }: PhotoView, photo: Size, screen: Size): PhotoView {
  const reachX = Math.max(0, (photo.width * scale - screen.width) / 2);
  const reachY = Math.max(0, (photo.height * scale - screen.height) / 2);
  return { scale, x: clamp(x, -reachX, reachX), y: clamp(y, -reachY, reachY) };
}

/** Changes the zoom while the spot under the finger or mouse stays where it is. */
export function zoomAt(view: PhotoView, scale: number, spot: { x: number; y: number }): PhotoView {
  const next = clamp(scale, MIN_ZOOM, MAX_ZOOM);
  const growth = next / view.scale;
  return { scale: next, x: spot.x - (spot.x - view.x) * growth, y: spot.y - (spot.y - view.y) * growth };
}

/** Which way a sideways swipe turns: 1 for the next photo, -1 for the previous one, 0 to spring back. */
export function swipeStep(distance: number, speed: number, width: number): -1 | 0 | 1 {
  const isFlick = Math.abs(speed) > FLICK_SPEED && Math.sign(speed) === Math.sign(distance);
  if (!isFlick && Math.abs(distance) < width * SWIPE_PART) return 0;
  return distance < 0 ? 1 : -1;
}
