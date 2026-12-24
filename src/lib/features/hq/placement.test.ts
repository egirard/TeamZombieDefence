import { describe, expect, it } from 'vitest';
import { hqPosition } from './placement';
import { seatsFor } from '$lib/tabletop/seats';

describe('hqPosition', () => {
  it('stands in front of each single seat, 150 units in from its edge', () => {
    const at = Object.fromEntries(seatsFor({ bottom: 1, top: 1, left: 1, right: 1 }).map((s) => [s.id, hqPosition(s)]));
    expect(at).toEqual({
      'bottom-1': { x: 800, y: 750 },
      'right-1': { x: 1450, y: 450 },
      'top-1': { x: 800, y: 150 },
      'left-1': { x: 150, y: 450 }
    });
  });
  it('follows the seat along an edge shared by two seats, mirrored on the far side', () => {
    const seats = seatsFor({ bottom: 2, top: 2, left: 0, right: 0 });
    expect(seats.map(hqPosition)).toEqual([
      { x: 400, y: 750 },
      { x: 1200, y: 750 },
      { x: 1200, y: 150 },
      { x: 400, y: 150 }
    ]);
  });
});
