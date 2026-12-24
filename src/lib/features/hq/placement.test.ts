import { describe, expect, it } from 'vitest';
import { HQ_DISTANCE, hqPosition, railAlong } from './placement';
import { HOLE } from '$features/map/world';
import { seatsFor } from '$lib/tabletop/seats';

describe('hqPosition', () => {
  it('stands 150 units in from the edge of each single seat, the long-edge ones to their player\'s left', () => {
    const at = Object.fromEntries(seatsFor({ bottom: 1, top: 1, left: 1, right: 1 }).map((s) => [s.id, hqPosition(s)]));
    expect(at).toEqual({
      'bottom-1': { x: 223, y: 750 },
      'right-1': { x: 1450, y: 450 },
      'top-1': { x: 1377, y: 150 },
      'left-1': { x: 150, y: 450 }
    });
  });
  it('puts all four the same distance from the hole, to within a unit', () => {
    expect(HQ_DISTANCE).toBe(650);
    for (const seat of seatsFor({ bottom: 1, top: 1, left: 1, right: 1 })) {
      const hq = hqPosition(seat);
      expect(Math.abs(Math.hypot(hq.x - HOLE.x, hq.y - HOLE.y) - 650)).toBeLessThan(1);
    }
  });
  it('puts a second seat on a long edge as far to the other side, so that all six are the same distance from the hole and the first four have not moved', () => {
    const at = Object.fromEntries(seatsFor({ bottom: 2, top: 2, left: 1, right: 1 }).map((s) => [s.id, hqPosition(s)]));
    expect(at).toEqual({
      'bottom-1': { x: 223, y: 750 },
      'bottom-2': { x: 1377, y: 750 },
      'right-1': { x: 1450, y: 450 },
      'top-1': { x: 1377, y: 150 },
      'top-2': { x: 223, y: 150 },
      'left-1': { x: 150, y: 450 }
    });
    for (const hq of Object.values(at)) expect(Math.abs(Math.hypot(hq.x - 800, hq.y - 450) - HQ_DISTANCE)).toBeLessThan(1);
  });
  it('spreads three or more seats evenly along an edge', () => {
    expect(seatsFor({ bottom: 4, top: 0, left: 0, right: 0 }).map((s) => hqPosition(s).x)).toEqual([200, 600, 1000, 1400]);
  });
});

describe('railAlong', () => {
  it('is where the headquarters stands along the seat\'s edge, as a fraction from the left or the top', () => {
    const at = Object.fromEntries(seatsFor({ bottom: 1, top: 1, left: 1, right: 1 }).map((s) => [s.id, railAlong(s)]));
    expect(at).toEqual({ 'bottom-1': 223 / 1600, 'right-1': 0.5, 'top-1': 1377 / 1600, 'left-1': 0.5 });
  });
});
