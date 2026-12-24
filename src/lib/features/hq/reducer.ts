import type { GameState } from '$lib/game/state';
import { parseSeatId, type SeatId } from '$lib/tabletop/seats';
import { HQ_MAX_HEALTH, hqPosition } from './placement';
import { generalStart } from '$features/generals/rules';
import { STARTING_PURSE } from '$features/defenders/rules';

/** Raises the headquarters of a seat that has just been taken, with its general beside it and its purse. A seat has at most one. */
export function raiseHq(state: GameState, seatId: SeatId): GameState {
  if (state.hqs.some((h) => h.seat === seatId)) return state;
  const parsed = parseSeatId(seatId)!;
  const count = state.seats.filter((s) => parseSeatId(s.id)?.edge === parsed.edge).length;
  const { x, y } = hqPosition({ ...parsed, count });
  const g = generalStart(parsed.edge, { x, y });
  return {
    ...state,
    hqs: [...state.hqs, { seat: seatId, x, y, health: HQ_MAX_HEALTH }],
    generals: [...state.generals, { seat: seatId, x: g.x, y: g.y, tx: g.x, ty: g.y, strikesAt: 0, outUntil: 0 }],
    purses: { ...state.purses, [seatId]: STARTING_PURSE }
  };
}
