import type { GameEvent } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { knows, stat } from '$features/research/rules';
import { insideWorld, isWorkKind, WORK, workBlocked, workEnd, workLength } from './rules';

export function reduceWorks(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'work/started': {
      if (state.phase !== 'playing') return 'works are started only during the battle';
      const { seat, kind, x, y } = event.payload as { seat?: string; kind?: string; x?: number; y?: number };
      const general = state.generals.find((g) => g.seat === seat);
      if (!general) return `no general for seat ${seat}`;
      if (kind === 'ditch') return 'a ditch is dug by a ditch digger';
      if (!isWorkKind(kind)) return `no such work ${kind}`;
      if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y) || !insideWorld({ x, y })) return 'work/started needs a point on the field';
      if (!knows(state, general.seat, kind)) return `the table has not learned the ${kind}`;
      const blocked = workBlocked(state, general.seat, kind);
      if (blocked === 'coins') return 'not enough coins';
      if (blocked === 'out') return 'the general is out of action';
      // The work runs from where the general stands at this tick towards the point given.
      const mine = state.research;
      const end = workEnd(kind, general, { x, y }, stat(mine, kind, 'maxLength'));
      if (!end) return `a ${kind} is at least ${WORK[kind].minLength} units long`;
      const work = { id: `w${state.worksStarted + 1}`, seat: general.seat, kind, ax: general.x, ay: general.y, bx: end.x, by: end.y, startedAt: state.tick, doneAt: 0, health: stat(mine, kind, 'health') };
      work.doneAt = state.tick + Math.ceil(workLength(work) / WORK[kind].rate);
      return { ...state, purses: { ...state.purses, [general.seat]: state.purses[general.seat] - WORK[kind].cost }, works: [...state.works, work], worksStarted: state.worksStarted + 1 };
    }
    default:
      return null;
  }
}
