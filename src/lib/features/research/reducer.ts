import type { GameEvent } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { isKind, LEARN, researchBlocked } from './rules';

export function reduceResearch(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'kind/learned': {
      if (state.phase !== 'playing') return 'research is done only during the battle';
      const { seat, kind } = event.payload as { seat?: string; kind?: string };
      if (!seat || !(seat in state.purses)) return `no purse for seat ${seat}`;
      if (!isKind(kind)) return `nothing to learn called ${kind}`;
      const blocked = researchBlocked(state, seat, kind);
      if (blocked === 'known') return `seat ${seat} already knows the ${kind}`;
      if (blocked === 'wave') return `the ${kind} is on offer from wave ${LEARN[kind].wave}`;
      if (blocked === 'coins') return 'not enough coins';
      return {
        ...state,
        purses: { ...state.purses, [seat]: state.purses[seat] - LEARN[kind].cost },
        research: { ...state.research, [seat]: [...(state.research[seat] ?? []), kind] }
      };
    }
    default:
      return null;
  }
}
