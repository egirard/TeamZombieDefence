// The battle is a fixed-tick simulation: a pure function from one tick's state to the next.
// Nothing here reads a clock or an unseeded random number (docs/rules.md).
import type { GameState } from './state';
import { stepZombies } from '$features/zombies/sim';

export const TICK_MS = 100;

export function stepTick(state: GameState): GameState {
  return stepZombies({ ...state, tick: state.tick + 1 });
}

/** Runs the battle forward to `tick`. A battle that is not being played does not move. */
export function advanceTo(state: GameState, tick: number): GameState {
  let s = state;
  while (s.phase === 'playing' && s.tick < tick) s = stepTick(s);
  return s;
}
