import { describe, expect, it } from 'vitest';
import { DIAGONALS, mmPerPx, otherDiagonal, pxFor } from './screen';

describe('the screen-size setting', () => {
  it('switches between the 27 inch and the 55 inch table', () => {
    expect(DIAGONALS).toEqual([27, 55]);
    expect(otherDiagonal(55)).toBe(27);
    expect(otherDiagonal(27)).toBe(55);
    expect(otherDiagonal(43)).toBe(27);
  });
  it('gives a 12 mm control 44 px on either table at 1920 by 1080, where the floor is what counts', () => {
    expect(pxFor(12, mmPerPx(55, 1920, 1080))).toBe(44);
    expect(pxFor(12, mmPerPx(27, 1920, 1080))).toBe(44);
  });
  it('gives it 77 px on a 27 inch screen with 4K pixels, and the floor on a 55 inch one', () => {
    expect(pxFor(12, mmPerPx(27, 3840, 2160))).toBe(77);
    expect(pxFor(12, mmPerPx(55, 3840, 2160))).toBe(44);
  });
});
