// The circles the builders work on: each builder's own, round the hole through the spot where he
// was recruited, cut into equal stretches.
import { HOLE, WORLD, type Point } from '$features/map/world';
import type { WorkKind, WorkState } from '$lib/game/state';
import { distanceToSegment } from './rules';

/** A builder who may not go on round his circle starts a new one this much further from the hole: room for a zombie to walk between two walls. */
export const RING_GAP = 70;
/** A circle is cut into this many stretches, each a twenty-fourth of the way round. */
export const SECTORS = 24;
/** Nothing is built nearer to the edge of the field than this. */
export const EDGE = 20;
/** A point this near a work of a builder's kind is on ground already worked. */
export const WORKED = 20;

// The 24 turns about the hole, as cosine and sine. Rounded, so that every machine builds on the same points.
const UNIT: readonly (readonly [number, number])[] = Array.from({ length: SECTORS }, (_, j) => {
  const a = (j * 2 * Math.PI) / SECTORS;
  return [Math.round(Math.cos(a) * 1e6) / 1e6, Math.round(Math.sin(a) * 1e6) / 1e6] as const;
});

const tenth = (v: number) => Math.round(v * 10) / 10;

/**
 * Where a circle that starts at `start` has its corner after `turns` stretches: `start` turned
 * that many twenty-fourths about the hole, clockwise as the table is seen, to a tenth of a unit.
 * Stretch k of the circle runs from corner k to corner k + 1, and corner 24 is corner 0 again.
 */
export function turn(start: Point, turns: number): Point {
  const [c, s] = UNIT[((turns % SECTORS) + SECTORS) % SECTORS];
  const vx = start.x - HOLE.x;
  const vy = start.y - HOLE.y;
  return { x: tenth(HOLE.x + vx * c - vy * s), y: tenth(HOLE.y + vx * s + vy * c) };
}

/** The point `by` units further from the hole than `p`, on the line from the hole through it, to a tenth of a unit. */
export function outward(p: Point, by: number = RING_GAP): Point {
  const d = Math.hypot(p.x - HOLE.x, p.y - HOLE.y);
  return d === 0 ? { x: tenth(p.x + by), y: tenth(p.y) } : { x: tenth(p.x + ((p.x - HOLE.x) / d) * by), y: tenth(p.y + ((p.y - HOLE.y) / d) * by) };
}

export const onField = (p: Point) => p.x >= EDGE && p.x <= WORLD.width - EDGE && p.y >= EDGE && p.y <= WORLD.height - EDGE;

const near = (p: Point, works: readonly WorkState[], kind: WorkKind) => works.some((w) => w.kind === kind && distanceToSegment(p, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by }) <= WORKED);

/**
 * Whether the stretch from `a` to `b` is ground already worked by builders of `kind`: its middle
 * and its far end both lie along a work of that kind, built or being built (whoever began it,
 * and from whatever start: the works need not be stretches of the same circle).
 */
export function worked(works: readonly WorkState[], kind: WorkKind, a: Point, b: Point): boolean {
  return near({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, works, kind) && near(b, works, kind);
}

/**
 * Whether building stretch `turns` of the circle from `start` would close the circle: every
 * other stretch of it is worked already.
 */
export function closes(works: readonly WorkState[], kind: WorkKind, start: Point, turns: number): boolean {
  for (let k = 1; k < SECTORS; k++) {
    if (!worked(works, kind, turn(start, turns + k), turn(start, turns + k + 1))) return false;
  }
  return true;
}
