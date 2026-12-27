import { describe, expect, it } from 'vitest';
import type { WorkState } from '$lib/game/state';
import { closes, EDGE, onField, outward, RING_GAP, SECTORS, turn, worked, WORKED } from './rings';

/** Stretch `k` of the circle from `start`, as a finished work. */
const stretch = (start: { x: number; y: number }, k: number, extra: Partial<WorkState> = {}): WorkState => {
  const a = turn(start, k);
  const b = turn(start, k + 1);
  return { id: `w${k}`, seat: 'bottom-1', kind: 'ditch', ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: 0, doneAt: 30, health: 3, ...extra };
};
const EAST = { x: 1020, y: 450 };

describe('turn', () => {
  it('turns a start point about the hole a twenty-fourth of the way round at a time, clockwise as the table is seen, to a tenth of a unit', () => {
    expect([SECTORS, RING_GAP, EDGE, WORKED]).toEqual([24, 70, 20, 20]);
    expect(turn(EAST, 0)).toEqual(EAST);
    expect(turn(EAST, 1)).toEqual({ x: 1012.5, y: 506.9 });
    expect(turn(EAST, 6)).toEqual({ x: 800, y: 670 });
    expect(turn(EAST, 12)).toEqual({ x: 580, y: 450 });
    expect(turn(EAST, 18)).toEqual({ x: 800, y: 230 });
  });
  it('comes round again after 24, and counts backwards too', () => {
    expect(turn(EAST, 24)).toEqual(turn(EAST, 0));
    expect(turn(EAST, 29)).toEqual(turn(EAST, 5));
    expect(turn(EAST, -1)).toEqual(turn(EAST, 23));
  });
  it('keeps to the circle through the start point, whatever its radius and wherever on it the start is', () => {
    const start = { x: 223.4, y: 660.8 };
    const radius = Math.hypot(start.x - 800, start.y - 450);
    for (let k = 0; k < SECTORS; k++) {
      const p = turn(start, k);
      expect(Math.abs(Math.hypot(p.x - 800, p.y - 450) - radius)).toBeLessThan(0.1);
      expect(p.x * 10).toBeCloseTo(Math.round(p.x * 10), 9);
    }
    // Every corner is worked out from the start, not from the corner before: nothing drifts.
    expect(turn(turn(start, 3), 0)).toEqual(turn(start, 3));
  });
});

describe('outward', () => {
  it('is 70 units further from the hole on the line from the hole', () => {
    expect(outward(EAST)).toEqual({ x: 1090, y: 450 });
    expect(outward({ x: 800, y: 230 })).toEqual({ x: 800, y: 160 });
    expect(outward({ x: 500, y: 50 })).toEqual({ x: 458, y: -6 });
    expect(outward({ x: 800, y: 450 }, 10)).toEqual({ x: 810, y: 450 });
  });
});

describe('onField', () => {
  it('is 20 units or more inside every edge', () => {
    expect(onField({ x: 20, y: 20 })).toBe(true);
    expect(onField({ x: 1580, y: 880 })).toBe(true);
    expect([{ x: 19, y: 450 }, { x: 1581, y: 450 }, { x: 800, y: 19 }, { x: 800, y: 881 }].map(onField)).toEqual([false, false, false, false]);
  });
});

describe('worked', () => {
  const a = turn(EAST, 0);
  const b = turn(EAST, 1);
  it('is a stretch whose middle and far end lie within 20 units of a work of that kind, built or being built', () => {
    expect(worked([], 'ditch', a, b)).toBe(false);
    expect(worked([stretch(EAST, 0)], 'ditch', a, b)).toBe(true);
    expect(worked([stretch(EAST, 0, { doneAt: 9999 })], 'ditch', a, b)).toBe(true);
    expect(worked([stretch(EAST, 0)], 'wall', a, b)).toBe(false);
    expect(worked([stretch(EAST, 1)], 'ditch', a, b)).toBe(false);
  });
  it('is not one a work only reaches part of the way along', () => {
    // Cut short at half: the far end is 28 units beyond it.
    const half = stretch(EAST, 0, { bx: (a.x + b.x) / 2, by: (a.y + b.y) / 2 });
    expect(worked([half], 'ditch', a, b)).toBe(false);
  });
  it('takes works begun from another start, or a little off the circle, for what they are', () => {
    // A circle from 7 degrees further round, 10 units wider: its stretches straddle this one's corners.
    const other = { x: 1028.3, y: 478 };
    expect(worked([stretch(other, 23), stretch(other, 0)], 'ditch', a, b)).toBe(true);
    expect(worked([stretch(other, 23)], 'ditch', a, b)).toBe(false);
    // A circle 70 units out is other ground.
    expect(worked([stretch(outward(EAST), 0)], 'ditch', a, b)).toBe(false);
  });
});

describe('closes', () => {
  const all = Array.from({ length: SECTORS }, (_, k) => stretch(EAST, k));
  it('is true for the one open stretch of a circle otherwise worked all round', () => {
    expect(closes(all.slice(0, 23), 'ditch', EAST, 23)).toBe(true);
    expect(closes(all.filter((_, k) => k !== 7), 'ditch', EAST, 7)).toBe(true);
  });
  it('is false while another stretch is open, and for works of the other kind', () => {
    expect(closes(all.slice(0, 22), 'ditch', EAST, 22)).toBe(false);
    expect(closes(all.slice(0, 22), 'ditch', EAST, 23)).toBe(false);
    expect(closes([], 'ditch', EAST, 0)).toBe(false);
    expect(closes(all.slice(0, 23).map((w, k) => (k ? w : { ...w, kind: 'wall' as const })), 'ditch', EAST, 23)).toBe(false);
  });
});
