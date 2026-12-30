import type { GameEvent } from '$lib/game/events';
import { streamStart } from '$lib/game/random';
import type { GameState } from '$lib/game/state';
import { FIRST_EMERGENCE, programme, waveSize } from '$features/zombies/sim';

// Starting the battle and recording that its clock has run. The reducer has already advanced
// the simulation to the event's tick before this step sees it (see reduce.ts).
export function reduceClock(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'game/started': {
      if (state.phase !== 'lobby') return 'the battle has already started';
      if (state.seed === null) return 'no game to start';
      const { seat, tick } = event.payload as { seat?: string; tick?: number };
      if (!state.seats.some((s) => s.id === seat && s.uid)) return 'only a seated player can start the battle';
      if (tick !== 0) return 'the battle starts at tick 0';
      return {
        ...state,
        phase: 'playing',
        tick: 0,
        rng: { wander: streamStart(state.seed, 'wander') },
        nextEmergence: FIRST_EMERGENCE,
        wave: state.firstWave,
        level: state.firstWave,
        extra: null,
        met: [],
        waveLeft: waveSize(programme(state.tiered)[state.firstWave - 1], state.hqs.length),
        waveSize: waveSize(programme(state.tiered)[state.firstWave - 1], state.hqs.length),
        waveBegan: 0
      };
    }
    case 'time/advanced': {
      // Legal once the battle has begun, and still legal as the record of the tick it was lost or won on.
      if (state.phase === 'lobby') return 'the battle is not running';
      if (typeof event.payload.tick !== 'number') return 'time/advanced needs a tick';
      return { ...state };
    }
    case 'game/paused':
    case 'game/resumed':
    case 'game/abandoned': {
      if (state.phase !== 'playing') return 'there is no battle running';
      const { seat } = event.payload as { seat?: string };
      if (!state.seats.some((s) => s.id === seat && s.uid)) return 'only a seated player can stop, restart or abandon the battle';
      if (event.type === 'game/paused') return state.paused ? 'the battle is already paused' : { ...state, paused: true };
      if (event.type === 'game/resumed') return state.paused ? { ...state, paused: false } : 'the battle is not paused';
      // Given up: the battle is over, with nobody the winner.
      return { ...state, phase: 'abandoned', paused: false };
    }
    default:
      return null;
  }
}
