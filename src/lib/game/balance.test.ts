import { describe, expect, it } from 'vitest';
import { play } from './balance';

// The balance the numbers were set for (docs/rules.md, "Balance"): pinned on one seed so that a
// change to a price, a supply or a wave that tips it shows up here.
describe('scripted battles on seed 1234', () => {
  it('are lost by a careless seat, alone or at a table of four', () => {
    expect(play(1234, 1, false)).toMatchObject({ phase: 'lost', rejected: 0 });
    expect(play(1234, 4, false)).toMatchObject({ phase: 'lost', rejected: 0 });
  });
  it('are won by careful seats, alone, in a pair and at a table of four, with every headquarters standing', () => {
    for (const players of [1, 2, 4]) {
      const result = play(1234, players, true);
      expect(result).toMatchObject({ phase: 'won', left: 0, rejected: 0 });
      // Research is dear (slice 36): the weakest headquarters ends with 9 to 19 of its 20 health.
      expect(result.hq).toBeGreaterThanOrEqual(9);
    }
  });
  it('face a horde sized for the table: 154 zombies alone, 231 for two, 385 for four', () => {
    expect([1, 2, 4].map((players) => play(1234, players, true).defeated)).toEqual([154, 231, 385]);
  });
});
