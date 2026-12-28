import type { GameEvent } from '$lib/game/events';
import type { DefenderState, GameState } from '$lib/game/state';
import { knows, stat } from '$features/research/rules';
import { settle, type Site } from './builder';
import { isBuilder, isDefenderKind, price, recruitBlocked } from './rules';

export function reduceDefenders(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'defender/recruited': {
      if (state.phase !== 'playing') return 'defenders are recruited only during the battle';
      const { seat, kind } = event.payload as { seat?: string; kind?: string };
      const general = state.generals.find((g) => g.seat === seat);
      if (!general) return `no general for seat ${seat}`;
      if (!isDefenderKind(kind)) return `no such defender ${kind}`;
      if (!knows(state, general.seat, kind)) return `the table has not learned the ${kind}`;
      const blocked = recruitBlocked(state, general.seat, kind);
      if (blocked === 'coins') return 'not enough coins';
      if (blocked === 'out') return 'the general is out of action';
      if (blocked === 'hole') return 'too close to the hole';
      // The defender is posted where the general stands at this tick.
      const recruit: DefenderState = { id: `d${state.recruited + 1}`, seat: general.seat, kind, px: general.x, py: general.y, x: general.x, y: general.y, strikesAt: 0, quarry: null, health: stat(state.research, kind, 'health'), supply: stat(state.research, kind, 'supply', state.quivers) };
      // A builder sets to work there and then, on the circle round the hole through that spot.
      const site: Site = { works: [...state.works], started: state.worksStarted };
      const posted = isBuilder(kind) ? settle(recruit, state, site) : recruit;
      if (!posted) return 'no room to build from here';
      return {
        ...state,
        purses: { ...state.purses, [general.seat]: state.purses[general.seat] - price(state, general.seat, kind) },
        bought: { ...state.bought, [general.seat]: { ...state.bought[general.seat], [kind]: (state.bought[general.seat]?.[kind] ?? 0) + 1 } },
        recruited: state.recruited + 1,
        defenders: [...state.defenders, posted],
        ...(site.started === state.worksStarted ? null : { works: site.works, worksStarted: site.started })
      };
    }
    default:
      return null;
  }
}
