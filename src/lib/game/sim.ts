// The battle is a fixed-tick simulation: a pure function from one tick's state to the next.
// Nothing here reads a clock or an unseeded random number (docs/rules.md).
import type { GameState } from './state';
import { stepZombies } from '$features/zombies/sim';
import { stepGenerals } from '$features/generals/sim';
import { stepDefenders } from '$features/defenders/sim';
import { stepWorks } from '$features/works/paths';

export const TICK_MS = 100;

export function stepTick(state: GameState): GameState {
  // Works that are finished take their place, generals walk, defenders act on the zombies as they stand, then the zombies that are left move.
  return stepZombies(stepDefenders(stepGenerals(stepWorks({ ...state, tick: state.tick + 1 }))));
}

/** Runs the battle forward to `tick`. A battle that is not being played, or is paused, does not move. */
export function advanceTo(state: GameState, tick: number): GameState {
  let s = state;
  while (s.phase === 'playing' && !s.paused && s.tick < tick) s = stepTick(s);
  return s;
}
