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

/**
 * The part of a work that is in being at `tick`, from its near end to where its builder has got
 * to. A ditch works as far as it is dug, from the tick it is dug; a wall only once the whole
 * stretch stands. Null while there is nothing of it yet.
 */
export function builtPart(w: WorkState, tick: number): { a: Point; b: Point } | null {
  if (isDone(w, tick)) return { a: { x: w.ax, y: w.ay }, b: { x: w.bx, y: w.by } };
  if (w.kind !== 'ditch') return null;
  const built = builtFraction(w, tick);
  if (!(built > 0)) return null;
  return { a: { x: w.ax, y: w.ay }, b: { x: w.ax + (w.bx - w.ax) * built, y: w.ay + (w.by - w.ay) * built } };
}

/** The nearest work of `kind` with a part in being (`builtPart`) within `notice` of `p`, if any: what a digger makes for. */
export function noticedWork(p: Point, works: readonly WorkState[], kind: WorkKind, tick: number, notice: number): WorkState | null {
  let best: WorkState | null = null;
  let bestDistance = Infinity;
  for (const w of works) {
    if (w.kind !== kind) continue;
    const part = builtPart(w, tick);
    if (!part) continue;
    const d = distanceToSegment(p, part.a, part.b);
    if (d <= notice && d < bestDistance) {
      best = w;
      bestDistance = d;
    }
  }
  return best;
}

/** How near its line a zombie must be to undo a work: a digger stands in the ditch. */
export const RAZE_REACH: Record<WorkKind, number> = { ditch: DITCH.width / 2, wall: WALL.clearance + 1 };

/** The fraction of its speed a zombie standing at `p` moves at: slowed in the dug part of a ditch (by `slowOf` it, when its seat has deepened its ditches), otherwise 1. */
export function paceAt(p: Point, works: readonly WorkState[], tick: number, slowOf: (ditch: WorkState) => number = () => DITCH.slow): number {
  for (const w of works) {
    if (w.kind !== 'ditch') continue;
    const part = builtPart(w, tick);
    if (part && distanceToSegment(p, part.a, part.b) <= DITCH.width / 2) return slowOf(w);
  }
  return 1;
}

/** The least distance between the segment from `a` to `b` and the segment from `c` to `d`: 0 where they cross. */
export function segmentDistance(a: Point, b: Point, c: Point, d: Point): number {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  return Math.min(distanceToSegment(a, c, d), distanceToSegment(b, c, d), distanceToSegment(c, a, b), distanceToSegment(d, a, b));
}

/** The dug part of a ditch, and the pit it is part of. */
export interface Dug {
  work: WorkState;
  a: Point;
  b: Point;
  /** Dug parts with the same number are one pit. */
  pit: number;
}

/**
 * The ditches as pits. A zombie in a ditch is in a pit, and ditches that touch are one pit:
 * two dug parts whose lines come within half a ditch's width of each other, so that a zombie in
 * the middle of one's end is in the other. Stretches dug corner to corner are one pit all the
 * way along, and so is a link with the circles it joins.
 */
export function pits(works: readonly WorkState[], tick: number): Dug[] {
  const dug: Dug[] = [];
  for (const work of works) {
    if (work.kind !== 'ditch') continue;
    const part = builtPart(work, tick);
    if (part) dug.push({ work, a: part.a, b: part.b, pit: dug.length });
  }
  const reach = DITCH.width / 2;
  for (let i = 0; i < dug.length; i++) {
    for (let j = i + 1; j < dug.length; j++) {
      const p = dug[i];
      const q = dug[j];
      if (p.pit === q.pit) continue;
      if (Math.min(q.a.x, q.b.x) - Math.max(p.a.x, p.b.x) > reach || Math.min(p.a.x, p.b.x) - Math.max(q.a.x, q.b.x) > reach || Math.min(q.a.y, q.b.y) - Math.max(p.a.y, p.b.y) > reach || Math.min(p.a.y, p.b.y) - Math.max(q.a.y, q.b.y) > reach) continue;
      if (segmentDistance(p.a, p.b, q.a, q.b) > reach) continue;
      const from = Math.max(p.pit, q.pit);
      const to = Math.min(p.pit, q.pit);
      for (const d of dug) if (d.pit === from) d.pit = to;
    }
  }
  return dug;
}

/** The dug part a zombie standing at `p` is in, if any; of the pit numbered `pit` only, when given. */
export function pitAt(p: Point, dug: readonly Dug[], pit?: number): Dug | null {
  const reach = DITCH.width / 2;
  for (const d of dug) {
    if (pit !== undefined && d.pit !== pit) continue;
    if (p.x < Math.min(d.a.x, d.b.x) - reach || p.x > Math.max(d.a.x, d.b.x) + reach || p.y < Math.min(d.a.y, d.b.y) - reach || p.y > Math.max(d.a.y, d.b.y) + reach) continue;
    if (distanceToSegment(p, d.a, d.b) <= reach) return d;
  }
  return null;
}

/** How far outside a pit's edge a sentry stands to strike a zombie caught in it. */
export const LIP = 2;
/** From the lip he reaches a caught zombie wherever it is across the trench: the trench's width and the lip. */
export const LIP_REACH = DITCH.width + LIP;

/**
 * Where a sentry at `from` stands to strike the zombie at `p`, caught in the dug part `hole`: on the lip of the pit straight across from
 * the zombie, `LIP` outside the edge, on his own side of the trench. Where that spot is itself in a pit (the inside of a corner) it is the
 * lip on the other side; `null` when both are, and he has no dry ground beside it.
 */
export function lipBeside(p: Point, from: Point, hole: Dug, dug: readonly Dug[]): Point | null {
  const c = nearestOnSegment(p, hole.a, hole.b);
  const length = Math.hypot(hole.b.x - hole.a.x, hole.b.y - hole.a.y);
  // Across the trench; for a part with no length yet, away from it towards him.
  const away = Math.hypot(from.x - c.x, from.y - c.y);
  const n = length > 0 ? { x: -(hole.b.y - hole.a.y) / length, y: (hole.b.x - hole.a.x) / length } : away > 0 ? { x: (from.x - c.x) / away, y: (from.y - c.y) / away } : { x: 1, y: 0 };
  const side = (from.x - c.x) * n.x + (from.y - c.y) * n.y < 0 ? -1 : 1;
  const out = DITCH.width / 2 + LIP;
  for (const s of [side, -side]) {
    const spot = { x: c.x + n.x * s * out, y: c.y + n.y * s * out };
    if (!pitAt(spot, dug)) return spot;
  }
  return null;
}

/**
 * Where a sentry at `from` makes for on his way to the `spot` on the lip of `hole`: the spot itself, unless he is nearer the line of the
 * trench than the lip is, on the lip's side (he is in the trench, or beyond its end). Then it is straight out to the lip's distance first,
 * so that he comes along the lip and not down the trench.
 */
export function wayToLip(from: Point, spot: Point, hole: Dug): Point {
  const length = Math.hypot(hole.b.x - hole.a.x, hole.b.y - hole.a.y);
  if (length === 0) return spot;
  const n = { x: -(hole.b.y - hole.a.y) / length, y: (hole.b.x - hole.a.x) / length };
  const mine = (from.x - hole.a.x) * n.x + (from.y - hole.a.y) * n.y;
  const its = (spot.x - hole.a.x) * n.x + (spot.y - hole.a.y) * n.y;
  if (mine * its < 0 || Math.abs(mine) >= Math.abs(its) - 1e-9) return spot;
  return { x: from.x + n.x * (its - mine), y: from.y + n.y * (its - mine) };
}

/**
 * The works once builders have gone from the field: of a stretch left unfinished with no builder
 * at it, a ditch stays as far as it was dug, finished there and then, and a wall goes, since a
 * wall stops nothing until the whole stretch stands. Finished works and those still being built
 * are as they were.
 */
export function withoutBuilders(works: readonly WorkState[], defenders: readonly DefenderState[], tick: number): WorkState[] {
  const left: WorkState[] = [];
  for (const w of works) {
    if (isDone(w, tick) || defenders.some((d) => (d.kind === 'ditcher' || d.kind === 'waller') && d.quarry === w.id)) {
      left.push(w);
      continue;
    }
    const part = builtPart(w, tick);
    if (part) left.push({ ...w, bx: Math.round(part.b.x * 10) / 10, by: Math.round(part.b.y * 10) / 10, doneAt: tick });
  }
  return left;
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
