import type { Point } from '$features/map/world';
import type { DefenderState, WorkKind, WorkState } from '$lib/game/state';

/** A ditch slows the zombies that are in it. */
export const DITCH = {
  /** Units of its length dug each tick. */
  rate: 2,
  /** A zombie within half of this of the ditch's line is in it. */
  width: 28,
  /** In it, a zombie moves at this fraction of its speed. */
  slow: 0.4,
  /** A digger fills it in with this many spadefuls. */
  health: 3
} as const;

/** A wall stops zombies: they must find a way round it. */
export const WALL = {
  /** Slower to raise than a ditch is to dig. */
  rate: 1,
  width: 14,
  /** A zombie's centre comes no nearer to the wall's line than this: half the wall plus the zombie's own body. */
  clearance: 19,
  /** A breaker breaks a stretch down with this many blows. */
  health: 5
} as const;

export const workLength = (w: { ax: number; ay: number; bx: number; by: number }) => Math.hypot(w.bx - w.ax, w.by - w.ay);

/** A work does nothing until the last of it is built. */
export const isDone = (w: WorkState, tick: number) => tick >= w.doneAt;

/** How much of a work is built at `tick`, from 0 to 1. */
export const builtFraction = (w: WorkState, tick: number) => Math.min(1, Math.max(0, (tick - w.startedAt) / (w.doneAt - w.startedAt)));

/** The distance from `p` to the nearest point of the segment from `a` to `b`. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
  return Math.hypot(p.x - (a.x + vx * t), p.y - (a.y + vy * t));
}

/** The point of the segment from `a` to `b` nearest to `p`. */
export function nearestOnSegment(p: Point, a: Point, b: Point): Point {
  const vx = b.x - a.x;
  const vy = b.y - a.y;
  const l2 = vx * vx + vy * vy;
  const t = l2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
  return { x: a.x + vx * t, y: a.y + vy * t };
}

/** The nearest finished work of `kind` whose line is within `notice` of `p`, if any: what a digger makes for. */
export function noticedWork(p: Point, works: readonly WorkState[], kind: WorkKind, tick: number, notice: number): WorkState | null {
  let best: WorkState | null = null;
  let bestDistance = Infinity;
  for (const w of works) {
    if (w.kind !== kind || !isDone(w, tick)) continue;
    const d = distanceToSegment(p, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by });
    if (d <= notice && d < bestDistance) {
      best = w;
      bestDistance = d;
    }
  }
  return best;
}

/** How near its line a zombie must be to undo a work: a digger stands in the ditch. */
export const RAZE_REACH: Record<WorkKind, number> = { ditch: DITCH.width / 2, wall: WALL.clearance + 1 };

/** The fraction of its speed a zombie standing at `p` moves at: slowed in a finished ditch (by `slowOf` it, when its seat has deepened its ditches), otherwise 1. */
export function paceAt(p: Point, works: readonly WorkState[], tick: number, slowOf: (ditch: WorkState) => number = () => DITCH.slow): number {
  for (const w of works) {
    if (w.kind === 'ditch' && isDone(w, tick) && distanceToSegment(p, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by }) <= DITCH.width / 2) return slowOf(w);
  }
  return 1;
}

/**
 * The works without the stretches left unfinished by a builder who is gone: one that is being
 * built and that no builder on the field is building. Works that were not built by builders stay.
 */
export function withoutOrphans(works: readonly WorkState[], defenders: readonly DefenderState[], tick: number): WorkState[] {
  return works.filter((w) => w.ring === undefined || isDone(w, tick) || defenders.some((d) => d.ring !== undefined && d.quarry === w.id));
}

const ends = (w: WorkState) => ({ a: { x: w.ax, y: w.ay }, b: { x: w.bx, y: w.by } });

/** The walls that stand: finished ones. */
export const standingWalls = (works: readonly WorkState[], tick: number) => works.filter((w) => w.kind === 'wall' && isDone(w, tick));

/**
 * The wall that stops a zombie stepping from `from` to `to`, if any. A zombie may not come
 * nearer to a wall it would then be within the clearance of; it may always move along one or
 * away from it, so one caught where a wall is raised can walk out.
 */
export function wallStopping(from: Point, to: Point, walls: readonly WorkState[]): WorkState | null {
  const c = WALL.clearance;
  for (const w of walls) {
    // A wall whose line is nowhere near is passed over without measuring.
    if (to.x < Math.min(w.ax, w.bx) - c || to.x > Math.max(w.ax, w.bx) + c || to.y < Math.min(w.ay, w.by) - c || to.y > Math.max(w.ay, w.by) + c) continue;
    const { a, b } = ends(w);
    const after = distanceToSegment(to, a, b);
    if (after < WALL.clearance && after < distanceToSegment(from, a, b) - 1e-9) return w;
  }
  return null;
}

/**
 * Where a zombie stopped by `wall` goes instead: one step of `speed` along the wall, towards
 * whichever of its ends gives the shorter way round to `goal` (for one running away, pass a
 * point far off in the direction it runs). Stays where it is if another wall stops that too.
 */
export function slideAlong(from: Point, wall: WorkState, speed: number, goal: Point, walls: readonly WorkState[]): Point {
  const { a, b } = ends(wall);
  const round = (e: Point) => Math.hypot(e.x - from.x, e.y - from.y) + Math.hypot(goal.x - e.x, goal.y - e.y);
  const [near, far] = round(a) <= round(b) ? [a, b] : [b, a];
  const length = Math.hypot(near.x - far.x, near.y - far.y);
  const to = { x: from.x + ((near.x - far.x) / length) * speed, y: from.y + ((near.y - far.y) / length) * speed };
  return wallStopping(from, to, walls) ? from : to;
}
