import type { Point } from '$features/map/world';
import type { WorkState, ZombieState } from '$lib/game/state';
import { distanceToSegment, nearestOnSegment, RAZE_REACH, wallStopping } from '$features/works/rules';

/** A zombie within this of the foot of a ladder can climb it. */
export const LADDER_REACH = 30;

/** A ladder over a wall: the zombie holding it (`id`, standing at `zx`, `zy`), the wall, and the point of the wall's line it crosses at. */
export interface Ladder {
  id: string;
  wall: string;
  x: number;
  y: number;
  zx: number;
  zy: number;
}

/** The ladders that are up: one for every ladder zombie that has taken its place at a standing wall and is not in a net. */
export function laddersUp(zombies: readonly ZombieState[], walls: readonly WorkState[]): Ladder[] {
  const up: Ladder[] = [];
  if (walls.length === 0) return up;
  for (const z of zombies) {
    if (z.kind !== 'ladder' || z.mood !== 'attack' || z.heldUntil > 0) continue;
    let best: WorkState | null = null;
    let bestDistance = RAZE_REACH.wall + 1e-6;
    for (const w of walls) {
      const d = distanceToSegment(z, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by });
      if (d <= bestDistance) {
        best = w;
        bestDistance = d;
      }
    }
    if (!best) continue;
    const foot = nearestOnSegment(z, { x: best.ax, y: best.ay }, { x: best.bx, y: best.by });
    up.push({ id: z.id, wall: best.id, x: foot.x, y: foot.y, zx: z.x, zy: z.y });
  }
  return up;
}

const side = (p: Point, a: Point, b: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

/** Whether the straight way from `p` to `q` crosses the segment from `a` to `b`. */
export function crosses(p: Point, q: Point, a: Point, b: Point): boolean {
  return side(p, a, b) * side(q, a, b) < 0 && side(a, p, q) * side(b, p, q) < 0;
}

/** The nearest ladder over `wall`, for a zombie at `from` whose way to `goal` lies across it. Null when there is none, or the wall is merely beside its way. */
export function ladderOver(from: Point, goal: Point, wall: WorkState, ladders: readonly Ladder[]): Ladder | null {
  if (!crosses(from, goal, { x: wall.ax, y: wall.ay }, { x: wall.bx, y: wall.by })) return null;
  let best: Ladder | null = null;
  let bestDistance = Infinity;
  for (const l of ladders) {
    if (l.wall !== wall.id) continue;
    const d = Math.hypot(l.x - from.x, l.y - from.y);
    if (d < bestDistance) {
      best = l;
      bestDistance = d;
    }
  }
  return best;
}

/** Whether a zombie at `p` is at the foot of a ladder over `wall`. */
export const atLadder = (p: Point, wall: WorkState, ladders: readonly Ladder[]) =>
  ladders.some((l) => l.wall === wall.id && Math.hypot(l.x - p.x, l.y - p.y) <= LADDER_REACH);

/**
 * Where a zombie stopped by `wall` steps to use `ladder`: within reach of its foot, straight
 * onto the wall there (from where its next step leads off the other side); further off, along
 * the wall towards it. Null if another wall stops that step.
 */
export function climb(from: Point, ladder: Ladder, wall: WorkState, speed: number, walls: readonly WorkState[]): Point | null {
  const d = Math.hypot(ladder.x - from.x, ladder.y - from.y);
  if (d <= LADDER_REACH) {
    if (d === 0) return null;
    const step = Math.min(speed, d);
    const to = { x: from.x + ((ladder.x - from.x) / d) * step, y: from.y + ((ladder.y - from.y) / d) * step };
    return wallStopping(from, to, walls.filter((w) => w.id !== wall.id)) ? null : to;
  }
  const length = Math.hypot(wall.bx - wall.ax, wall.by - wall.ay);
  const ux = (wall.bx - wall.ax) / length;
  const uy = (wall.by - wall.ay) / length;
  const way = (ladder.x - from.x) * ux + (ladder.y - from.y) * uy >= 0 ? 1 : -1;
  const to = { x: from.x + ux * way * speed, y: from.y + uy * way * speed };
  return wallStopping(from, to, walls) ? null : to;
}
