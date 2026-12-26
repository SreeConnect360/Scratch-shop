/**
 * Live input shared by the page and the 3D scene. It changes on every pointer move, so it is
 * kept outside React state: the scene reads it once per frame.
 */
export interface RailController {
  /** Where the rail should be, in world units from centre. */
  targetOffset: number;
  /** Where it is right now (written by the scene). */
  offset: number;
  /** Visible width in world units (written by the scene). */
  viewWidth: number;
  gap: number;
  hovered: number | null;
  /** Rotation of the opened garment, in radians. 0 is the front, PI the reverse. */
  spin: number;
  /** Asks the scene for a frame. Set by the scene once it is running. */
  wake: () => void;
}

export function createRailController(): RailController {
  return {
    targetOffset: 0,
    offset: 0,
    viewWidth: 10,
    gap: 1,
    hovered: null,
    spin: 0,
    wake: () => {},
  };
}
