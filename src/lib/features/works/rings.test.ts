import { describe, expect, it } from 'vitest';
import type { WorkState } from '$lib/game/state';
import { corner, nearestCorner, onField, RING0, RING_GAP, ringRadius, SECTORS, stretchFree, wholeRing } from './rings';

const stretch = (ring: number, sector: number, extra: Partial<WorkState> = {}): WorkState => {
  const a = corner(ring, sector);
  const b = corner(ring, sector + 1);
  return { id: `w${ring}-${sector}`, seat: 'bottom-1', kind: 'ditch', ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: 0, doneAt: 30, health: 3, ring, sector, ...extra };
};

describe('the rings', () => {
  it('begin 220 units from the hole, 70 apart, each cut into 24 stretches', () => {
    expect([RING0, RING_GAP, SECTORS]).toEqual([220, 70, 24]);
    expect([0, 1, 3].map(ringRadius)).toEqual([220, 290, 430]);
  });
  it('have their corners on whole units, clockwise as the table is seen, and come round again', () => {
    expect(corner(0, 0)).toEqual({ x: 1020, y: 450 });
    expect(corner(0, 1)).toEqual({ x: 1013, y: 507 });
    expect(corner(0, 6)).toEqual({ x: 800, y: 670 });
    expect(corner(0, 12)).toEqual({ x: 580, y: 450 });
    expect(corner(1, 0)).toEqual({ x: 1090, y: 450 });
    expect(corner(0, 24)).toEqual(corner(0, 0));
    expect(corner(0, -1)).toEqual(corner(0, 23));
    for (let j = 0; j < SECTORS; j++) expect(Math.abs(Math.hypot(corner(2, j).x - 800, corner(2, j).y - 450) - 360)).toBeLessThan(1);
  });
});

describe('onField', () => {
  it('is 20 units or more inside every edge', () => {
    expect(onField({ x: 20, y: 20 })).toBe(true);
    expect(onField({ x: 1580, y: 880 })).toBe(true);
    expect([{ x: 19, y: 450 }, { x: 1581, y: 450 }, { x: 800, y: 19 }, { x: 800, y: 881 }].map(onField)).toEqual([false, false, false, false]);
  });
});

describe('wholeRing', () => {
  it('is the four inner rings: the fifth leaves the field above and below', () => {
    expect([0, 1, 2, 3, 4, 5].map(wholeRing)).toEqual([true, true, true, true, false, false]);
    expect(onField(corner(3, 18))).toBe(true);
    expect(onField(corner(4, 6))).toBe(false);
  });
});

describe('nearestCorner', () => {
  it('is on the nearest ring, the corner nearest in direction', () => {
    expect(nearestCorner({ x: 1020, y: 450 })).toEqual({ ring: 0, sector: 0 });
    expect(nearestCorner({ x: 223, y: 660 })).toEqual({ ring: 6, sector: 11 });
    expect(nearestCorner({ x: 800, y: 880 })).toEqual({ ring: 3, sector: 6 });
    // Halfway between two corners in direction: the lower-numbered one.
    expect(nearestCorner({ x: 1011, y: 478 })).toEqual({ ring: 0, sector: 1 });
  });
  it('is never inside the innermost ring, and a ring further in where the nearest corner is off the field', () => {
    expect(nearestCorner({ x: 800, y: 450 })).toEqual({ ring: 0, sector: 0 });
    expect(nearestCorner({ x: 880, y: 450 })).toEqual({ ring: 0, sector: 0 });
    // The corner of the field: ring 10 would be nearest, and its corner is beyond the edge.
    expect(onField(corner(10, 2))).toBe(false);
    expect(nearestCorner({ x: 1590, y: 890 })).toEqual({ ring: 9, sector: 2 });
    expect(onField(corner(9, 2))).toBe(true);
  });
});

describe('stretchFree', () => {
  it('is false where a work of that kind lies or is being built, and true beside it and for the other kind', () => {
    const works = [stretch(0, 5), stretch(1, 7, { doneAt: 9999 })];
    expect(stretchFree([], 'ditch', 0, 5)).toBe(true);
    expect(stretchFree(works, 'ditch', 0, 5)).toBe(false);
    expect(stretchFree(works, 'ditch', 0, 29)).toBe(false);
    expect(stretchFree(works, 'ditch', 1, 7)).toBe(false);
    expect(stretchFree(works, 'ditch', 0, 6)).toBe(true);
    expect(stretchFree(works, 'ditch', 1, 5)).toBe(true);
    expect(stretchFree(works, 'wall', 0, 5)).toBe(true);
  });
  it('takes no notice of works that are on no ring', () => {
    const tapped: WorkState = { id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 1020, ay: 450, bx: 1013, by: 507, startedAt: 0, doneAt: 30, health: 3 };
    expect(stretchFree([tapped], 'ditch', 0, 0)).toBe(true);
  });
  it('is false for the last open stretch of a whole ring: a circle is never closed', () => {
    const all = Array.from({ length: SECTORS - 1 }, (_, j) => stretch(0, j));
    expect(stretchFree(all.slice(0, 22), 'ditch', 0, 22)).toBe(true);
    expect(stretchFree(all.slice(0, 22), 'ditch', 0, 23)).toBe(true);
    expect(stretchFree(all, 'ditch', 0, 23)).toBe(false);
    // Walls on the same ring do not close it for ditches.
    expect(stretchFree(all.map((w, j) => (j ? { ...w, kind: 'wall' as const } : w)), 'ditch', 0, 23)).toBe(true);
  });
  it('is true for every open stretch of a ring that leaves the field, however many are built: it cannot be closed', () => {
    const built = Array.from({ length: SECTORS }, (_, j) => j).filter((j) => j !== 3 && onField(corner(4, j)) && onField(corner(4, j + 1))).map((j) => stretch(4, j));
    expect(stretchFree(built, 'ditch', 4, 3)).toBe(true);
  });
});
