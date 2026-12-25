import type { GameEvent } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { improvement, improvementBlocked, isKind, LEARN, researchBlocked, stat } from './rules';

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
    case 'improvement/bought': {
      if (state.phase !== 'playing') return 'research is done only during the battle';
      const { seat, improvement: id } = event.payload as { seat?: string; improvement?: string };
      if (!seat || !(seat in state.purses)) return `no purse for seat ${seat}`;
      const bought = improvement(id);
      if (!bought) return `no improvement called ${id}`;
      const blocked = improvementBlocked(state, seat, bought);
      if (blocked === 'known') return `seat ${seat} already has ${id}`;
      if (blocked === 'kind') return `seat ${seat} has not learned the ${bought.kind}`;
      if (blocked === 'coins') return 'not enough coins';
      const before = state.research[seat] ?? [];
      const research = [...before, bought.id];
      // It holds at once for the seat's defenders already on the field: more health or a larger supply is added to what each has left.
      const more = bought.stat === 'health' || bought.stat === 'supply' ? stat(research, bought.kind, bought.stat) - stat(before, bought.kind, bought.stat) : 0;
      const pool = bought.stat as 'health' | 'supply';
      return {
        ...state,
        purses: { ...state.purses, [seat]: state.purses[seat] - bought.cost },
        research: { ...state.research, [seat]: research },
        defenders: more ? state.defenders.map((d) => (d.seat === seat && d.kind === bought.kind ? { ...d, [pool]: d[pool] + more } : d)) : state.defenders
      };
    }
    default:
      return null;
  }
}
