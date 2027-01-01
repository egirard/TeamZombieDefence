import { describe, expect, it } from 'vitest';
import { play } from './balance';

// The balance the numbers were set for (docs/rules.md, "Balance"): pinned on one seed so that a
// change to a price, a supply or a wave that tips it shows up here.
//
// A whole battle is the slowest thing the unit tests do, so each one is played once, however many
// tests read it, and no test plays more than one: a test's time is then one battle's at most.
const played = new Map<string, ReturnType<typeof play>>();
function battle(seed: number, players: number, careful: boolean) {
  const key = `${seed}/${players}/${careful}`;
  let result = played.get(key);
  if (!result) {
    result = play(seed, players, careful);
    played.set(key, result);
  }
  return result;
}

describe('scripted battles', () => {
  it.each([1, 4])('are lost on seed 1234 by a careless seat at a table of %i', (players) => {
    expect(battle(1234, players, false)).toMatchObject({ phase: 'lost', rejected: 0 });
  });
  it('are won on seed 7 by a careful seat alone, through all nine levels, with its headquarters standing', () => {
    const result = battle(7, 1, true);
    expect(result).toMatchObject({ phase: 'won', wave: 9, left: 0, rejected: 0 });
    expect(result.hq).toBeGreaterThanOrEqual(10);
  });
  // A larger table is paid a part of each bounty (80% at two seats down to half at five), and the scripted seats no longer win at two or at four.
  it.each([
    [7, 5],
    [1234, 6]
  ])('are lost on seed %i by careful seats at a table of 4, in level %i', (seed, wave) => {
    expect(battle(seed, 4, true)).toMatchObject({ phase: 'lost', wave, rejected: 0 });
  });
  // The levels are harder than the seven waves by tiers were: a careful seat by itself wins two battles in ten, and this is not one of them.
  it('are lost on seed 1234 by a careful seat alone, in the fifth level', () => {
    expect(battle(1234, 1, true)).toMatchObject({ phase: 'lost', wave: 5, rejected: 0 });
  });
  it('face the whole horde when they win: 292 zombies for a seat alone', () => {
    expect(battle(7, 1, true).defeated).toBe(292);
  });
});
