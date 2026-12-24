import type { GameEvent } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { insideField } from './sim';

export function reduceGenerals(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'general/ordered': {
      if (state.phase !== 'playing') return 'generals take orders only during the battle';
      const { seat, x, y } = event.payload as { seat?: string; x?: number; y?: number };
      const general = state.generals.find((g) => g.seat === seat);
      if (!general) return `no general for seat ${seat}`;
      if (general.outUntil > 0) return 'the general is out of action';
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return 'general/ordered needs a point on the field';
      const to = insideField({ x, y });
      return { ...state, generals: state.generals.map((g) => (g.seat === seat ? { ...g, tx: to.x, ty: to.y } : g)) };
    }
    default:
      return null;
  }
}
