import { describe, expect, it } from 'vitest';
import { seatColour } from './colours';

describe('seatColour', () => {
  it('gives every seat of a six-seat table its own colour', () => {
    const ids = ['bottom-1', 'bottom-2', 'right-1', 'top-1', 'top-2', 'left-1'] as const;
    expect(new Set(ids.map(seatColour)).size).toBe(6);
  });
  it('is stable for a seat', () => {
    expect(seatColour('bottom-1')).toBe(seatColour('bottom-1'));
  });
});
