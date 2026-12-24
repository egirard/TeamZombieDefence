// The battlefield is measured in world units, independent of the screen it is drawn on.
// The table draws it as an SVG whose viewBox is the world, so one unit scales with the screen.
export const WORLD = { width: 1600, height: 900 } as const;

/** Where the zombies come out. */
export const HOLE = { x: WORLD.width / 2, y: WORLD.height / 2, radius: 40 } as const;

export interface Point {
  x: number;
  y: number;
}
