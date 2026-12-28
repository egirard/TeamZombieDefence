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
      if (blocked === 'known') return `the table already knows the ${kind}`;
      if (blocked === 'wave') return `the ${kind} is on offer from wave ${LEARN[kind].wave}`;
      if (blocked === 'coins') return 'not enough coins';
      return {
        ...state,
        purses: { ...state.purses, [seat]: state.purses[seat] - LEARN[kind].cost },
        research: [...state.research, kind]
      };
    }
    case 'improvement/bought': {
      if (state.phase !== 'playing') return 'research is done only during the battle';
      const { seat, improvement: id } = event.payload as { seat?: string; improvement?: string };
      if (!seat || !(seat in state.purses)) return `no purse for seat ${seat}`;
      const bought = improvement(id, state.quivers);
      if (!bought) return `no improvement called ${id}`;
      const blocked = improvementBlocked(state, seat, bought);
      if (blocked === 'known') return `the table already has ${id}`;
      if (blocked === 'kind') return `the table has not learned the ${bought.kind}`;
      if (blocked === 'coins') return 'not enough coins';
      const before = state.research;
      const research = [...before, bought.id];
      // It holds at once for every seat's defenders already on the field: more health or a larger supply is added to what each has left.
      const more = bought.stat === 'health' || bought.stat === 'supply' || bought.stat === 'fill' || bought.stat === 'blows' ? stat(research, bought.kind, bought.stat, state.quivers) - stat(before, bought.kind, bought.stat, state.quivers) : 0;
      const pool = bought.stat as 'health' | 'supply';
      // Of a builder's numbers, the spadefuls to fill are his ditches' and the blows to break his walls'.
      const work = bought.stat === 'fill' ? 'ditch' : bought.stat === 'blows' ? 'wall' : null;
      return {
        ...state,
        purses: { ...state.purses, [seat]: state.purses[seat] - bought.cost },
        research,
        // And for every work: one already dug or raised, or being built, takes that many more spadefuls or blows.
        works: more && work ? state.works.map((w) => (w.kind === work ? { ...w, health: w.health + more } : w)) : state.works,
        defenders: more && !work ? state.defenders.map((d) => (d.kind === bought.kind ? { ...d, [pool]: d[pool] + more } : d)) : state.defenders
      };
    }
    default:
      return null;
  }
}
