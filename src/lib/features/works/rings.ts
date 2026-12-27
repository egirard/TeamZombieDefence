// The rings the builders work on: circles around the hole, each cut into equal stretches.
import { HOLE, WORLD, type Point } from '$features/map/world';
import type { WorkKind, WorkState } from '$lib/game/state';

/** The innermost ring is this far from the hole: outside the ring where nobody is posted. */
export const RING0 = 220;
/** Each ring is this much wider than the one inside it: room for a zombie to walk between two walls. */
export const RING_GAP = 70;
/** A ring is cut into this many stretches, each a twenty-fourth of the way round. */
export const SECTORS = 24;
/** Nothing is built nearer to the edge of the field than this. */
export const EDGE = 20;

// The corners of a ring, as unit vectors. Rounded, so that every machine builds on the same points.
const UNIT: readonly (readonly [number, number])[] = Array.from({ length: SECTORS }, (_, j) => {
  const a = (j * 2 * Math.PI) / SECTORS;
  return [Math.round(Math.cos(a) * 1e6) / 1e6, Math.round(Math.sin(a) * 1e6) / 1e6] as const;
});

export const ringRadius = (ring: number) => RING0 + ring * RING_GAP;

const wrap = (sector: number) => ((sector % SECTORS) + SECTORS) % SECTORS;

/** Where stretch `sector` of ring `ring` begins, to the nearest unit. It ends where the next begins: stretches run clockwise as the table is seen. */
export function corner(ring: number, sector: number): Point {
  const [c, s] = UNIT[wrap(sector)];
  const r = ringRadius(ring);
  return { x: Math.round(HOLE.x + r * c), y: Math.round(HOLE.y + r * s) };
}

export const onField = (p: Point) => p.x >= EDGE && p.x <= WORLD.width - EDGE && p.y >= EDGE && p.y <= WORLD.height - EDGE;

/** The corner a builder recruited at `p` starts from: the nearest ring and, on it, the corner nearest in direction; a ring further in if that corner is off the field. */
export function nearestCorner(p: Point): { ring: number; sector: number } {
  const dx = p.x - HOLE.x;
  const dy = p.y - HOLE.y;
  let sector = 0;
  let best = -Infinity;
  for (let j = 0; j < SECTORS; j++) {
    const along = dx * UNIT[j][0] + dy * UNIT[j][1];
    if (along > best + 1e-9) {
      best = along;
      sector = j;
    }
  }
  let ring = Math.max(0, Math.round((Math.hypot(dx, dy) - RING0) / RING_GAP));
  while (ring > 0 && !onField(corner(ring, sector))) ring -= 1;
  return { ring, sector };
}

/** Whether a ring lies wholly on the field, so that it could be closed. */
export const wholeRing = (ring: number) => UNIT.every((_, j) => onField(corner(ring, j)));

const taken = (works: readonly WorkState[], kind: WorkKind, ring: number, sector: number) => works.some((w) => w.kind === kind && w.ring === ring && w.sector === wrap(sector));

/**
 * Whether a builder may build stretch `sector` of ring `ring`: not where a work of its kind
 * already lies (or is being built), and not the last open stretch of a ring, which would close it.
 */
export function stretchFree(works: readonly WorkState[], kind: WorkKind, ring: number, sector: number): boolean {
  if (taken(works, kind, ring, sector)) return false;
  if (!wholeRing(ring)) return true;
  return works.filter((w) => w.kind === kind && w.ring === ring).length < SECTORS - 1;
}
