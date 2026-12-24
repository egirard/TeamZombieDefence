import type { GameState } from '$lib/game/state';
import { parseSeatId, type SeatId } from '$lib/tabletop/seats';
import { HQ_MAX_HEALTH, hqPosition } from './placement';

/** Raises the headquarters of a seat that has just been taken. A seat has at most one. */
export function raiseHq(state: GameState, seatId: SeatId): GameState {
  if (state.hqs.some((h) => h.seat === seatId)) return state;
  const parsed = parseSeatId(seatId)!;
  const count = state.seats.filter((s) => parseSeatId(s.id)?.edge === parsed.edge).length;
  const { x, y } = hqPosition({ ...parsed, count });
  return { ...state, hqs: [...state.hqs, { seat: seatId, x, y, health: HQ_MAX_HEALTH }] };
}
