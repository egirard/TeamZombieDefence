import { HOLE, type Point } from '$features/map/world';
import type { GameState } from '$lib/game/state';

export const STARTING_PURSE = 10;
export const SWORDSMAN = { cost: 5, radius: 16 } as const;

/** Nobody can be posted this close to the hole. */
export const NO_POST_RADIUS = 200;

export const tooNearHole = (p: Point) => Math.hypot(p.x - HOLE.x, p.y - HOLE.y) < NO_POST_RADIUS;

/** Why a seat cannot recruit a swordsman right now: not enough coins, or its general stands too near the hole. Null when it can. */
export type Blocked = 'coins' | 'hole' | null;

export function recruitBlocked(state: GameState, seat: string): Blocked {
  if ((state.purses[seat] ?? 0) < SWORDSMAN.cost) return 'coins';
  const general = state.generals.find((g) => g.seat === seat);
  if (general && tooNearHole(general)) return 'hole';
  return null;
}
