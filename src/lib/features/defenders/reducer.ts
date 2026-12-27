import type { GameEvent } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { knows, stat } from '$features/research/rules';
import { nearestCorner } from '$features/works/rings';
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
      // The defender is posted where the general stands at this tick. A builder sets out from there for the nearest corner of the rings.
      return {
        ...state,
        purses: { ...state.purses, [general.seat]: state.purses[general.seat] - price(state, general.seat, kind) },
        bought: { ...state.bought, [general.seat]: { ...state.bought[general.seat], [kind]: (state.bought[general.seat]?.[kind] ?? 0) + 1 } },
        recruited: state.recruited + 1,
        defenders: [...state.defenders, { id: `d${state.recruited + 1}`, seat: general.seat, kind, px: general.x, py: general.y, x: general.x, y: general.y, strikesAt: 0, quarry: null, health: stat(state.research, kind, 'health'), supply: stat(state.research, kind, 'supply'), ...(isBuilder(kind) ? nearestCorner(general) : {}) }]
      };
    }
    default:
      return null;
  }
}
