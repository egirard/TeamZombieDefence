// Where zombies have died. Every death leaves a mark on the field for a while; stalkers will not go near one.
import type { Point } from '$features/map/world';
import type { GraveState } from '$lib/game/state';

export const GRAVE = {
  /** A stalker's centre comes no nearer to a death site than this. */
  dread: 50,
  /** A death site is forgotten after this many ticks. */
  ticks: 600
} as const;

/** The death sites still remembered at `tick`. */
export const remembered = (graves: GraveState[], tick: number): GraveState[] => (graves.some((g) => tick >= g.at + GRAVE.ticks) ? graves.filter((g) => tick < g.at + GRAVE.ticks) : graves);

/**
 * The death site that stops a stalker stepping from `from` to `to`, if any. Like a wall: it may
 * not come nearer to one it would then be within the dread of, but it may always move round one
 * or away from it, so one that is beside a zombie as it dies can walk out.
 */
export function graveStopping(from: Point, to: Point, graves: readonly GraveState[]): GraveState | null {
  for (const g of graves) {
    const ex = to.x - g.x;
    const ey = to.y - g.y;
    // A site further off along either axis than its dread is passed over without measuring: no distance is less than its longer side.
    if (ex >= GRAVE.dread || -ex >= GRAVE.dread || ey >= GRAVE.dread || -ey >= GRAVE.dread) continue;
    const after = Math.hypot(ex, ey);
    if (after < GRAVE.dread && after < Math.hypot(from.x - g.x, from.y - g.y) - 1e-9) return g;
  }
  return null;
}

/**
 * Where a stalker stopped by `grave` goes instead: one step of `speed` round it, at right angles
 * to the line from the death site, whichever way leads towards `goal`.
 */
export function skirt(from: Point, grave: Point, speed: number, goal: Point): Point {
  const rx = from.x - grave.x;
  const ry = from.y - grave.y;
  const r = Math.hypot(rx, ry);
  // Standing on the very spot: any way out will do.
  if (r === 0) return { x: from.x + speed, y: from.y };
  const tx = -ry / r;
  const ty = rx / r;
  const sign = tx * (goal.x - from.x) + ty * (goal.y - from.y) >= 0 ? 1 : -1;
  return { x: from.x + sign * tx * speed, y: from.y + sign * ty * speed };
}
