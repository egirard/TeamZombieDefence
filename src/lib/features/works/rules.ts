import type { Point } from '$features/map/world';
import { WORLD } from '$features/map/world';
import type { DefenderState, GameState, WorkKind, WorkState } from '$lib/game/state';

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

/** A wall stops zombies: they must go round its ends. */
export const WALL = {
  cost: 8,
  /** A wall runs from the general to the point tapped, no shorter and no longer than this. */
  minLength: 40,
  maxLength: 200,
  /** Slower to raise than a ditch is to dig. */
  rate: 1,
  width: 14,
  /** A zombie's centre comes no nearer to the wall's line than this: half the wall plus the zombie's own body. */
  clearance: 19,
  health: 5
} as const;

/** The works a general starts by tapping the field. (Ditches are dug by ditch diggers.) */
export type TappedKind = Exclude<WorkKind, 'ditch'>;
export const WORK_KINDS: readonly TappedKind[] = ['wall'];
export const WORK: Record<TappedKind, { cost: number; minLength: number; maxLength: number; rate: number; width: number; health: number }> = { wall: WALL };
export const isWorkKind = (kind: unknown): kind is TappedKind => WORK_KINDS.includes(kind as TappedKind);

export const workLength = (w: { ax: number; ay: number; bx: number; by: number }) => Math.hypot(w.bx - w.ax, w.by - w.ay);

/**
 * Where a work started at `from` towards `to` ends: at `to`, or at the work's greatest length
 * (`longest`, when the seat has lengthened it) on the way there. Null when `to` is nearer than its least length.
 */
export function workEnd(kind: TappedKind, from: Point, to: Point, longest: number = WORK[kind].maxLength): Point | null {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d < WORK[kind].minLength) return null;
  const length = Math.min(d, longest);
  return { x: from.x + ((to.x - from.x) / d) * length, y: from.y + ((to.y - from.y) / d) * length };
}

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

/** Why a seat cannot start a work right now: not enough coins, or its general is out of action. Null when it can. */
export type WorkBlocked = 'coins' | 'out' | null;

export function workBlocked(state: GameState, seat: string, kind: TappedKind): WorkBlocked {
  if ((state.purses[seat] ?? 0) < WORK[kind].cost) return 'coins';
  const general = state.generals.find((g) => g.seat === seat);
  if (general && general.outUntil > 0) return 'out';
  return null;
}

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

export const insideWorld = (p: Point) => p.x >= 0 && p.x <= WORLD.width && p.y >= 0 && p.y <= WORLD.height;

const ends = (w: WorkState) => ({ a: { x: w.ax, y: w.ay }, b: { x: w.bx, y: w.by } });

/** The walls that stand: finished ones. */
export const standingWalls = (works: readonly WorkState[], tick: number) => works.filter((w) => w.kind === 'wall' && isDone(w, tick));

/**
 * The wall that stops a zombie stepping from `from` to `to`, if any. A zombie may not come
 * nearer to a wall it would then be within the clearance of; it may always move along one or
 * away from it, so one caught where a wall is raised can walk out.
 */
export function wallStopping(from: Point, to: Point, walls: readonly WorkState[]): WorkState | null {
  for (const w of walls) {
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
