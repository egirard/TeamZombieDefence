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
  it.each([1, 2, 4])('are won on seed 7 by careful seats at a table of %i, with every headquarters standing', (players) => {
    const result = battle(7, players, true);
    expect(result).toMatchObject({ phase: 'won', left: 0, rejected: 0 });
    expect(result.hq).toBeGreaterThanOrEqual(10);
  });
  it('are not always won by careful seats: a lone one loses seed 1234 in the fourth wave', () => {
    expect(battle(1234, 1, true)).toMatchObject({ phase: 'lost', wave: 4, rejected: 0 });
  });
  it.each([2, 4])('are won on seed 1234 by careful seats at a table of %i, where a lone one loses', (players) => {
    expect(battle(1234, players, true)).toMatchObject({ phase: 'won', rejected: 0 });
  });
  it.each([
    [1, 154],
    [2, 231],
    [4, 385]
  ])('face a horde sized for the table: at a table of %i, %i zombies', (players, horde) => {
    expect(battle(7, players, true).defeated).toBe(horde);
  });
});
