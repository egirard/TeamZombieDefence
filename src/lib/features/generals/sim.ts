import { WORLD, type Point } from '$features/map/world';
import type { GameState, GeneralState, ZombieState } from '$lib/game/state';
import { GENERAL } from './rules';
import { woundZombies } from '$features/zombies/sim';

export { GENERAL, generalStart } from './rules';

/** The nearest point to `p` at which a general still stands wholly inside the field. */
export function insideField(p: Point): Point {
  return {
    x: Math.min(WORLD.width - GENERAL.radius, Math.max(GENERAL.radius, p.x)),
    y: Math.min(WORLD.height - GENERAL.radius, Math.max(GENERAL.radius, p.y))
  };
}

export const hasArrived = (g: GeneralState) => g.x === g.tx && g.y === g.ty;

/** The zombie a general can hit from where they stand: the nearest within reach, if any. */
export function inReach(g: { x: number; y: number }, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  const REACH = GENERAL.reach + 1e-9;
  for (const z of zombies) {
    const ex = z.x - g.x;
    const ey = z.y - g.y;
    // A zombie further off along either axis than the reach is passed over without measuring: no distance is less than its longer side.
    if (ex > REACH || -ex > REACH || ey > REACH || -ey > REACH) continue;
    const distance = Math.hypot(ex, ey);
    if (distance <= REACH && distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * One tick of every general. One with somewhere to go walks 3 units straight towards it. Then,
 * walking or standing, a general with a zombie in reach strikes it as a sentry does: the
 * first blow one interval after a zombie comes into reach, then one every interval. A general
 * does not chase; the player steers. A general who has been caught does nothing until they
 * are back in action.
 */
export function stepGenerals(state: GameState): GameState {
  if (state.generals.length === 0) return state;
  const wounds = new Map<string, number>();
  let changed = false;

  const generals = state.generals.map((g): GeneralState => {
    if (g.outUntil > 0) {
      // Out of action: no walking, no fighting, until the time is up.
      if (state.tick < g.outUntil) return g;
      changed = true;
      return { ...g, outUntil: 0 };
    }
    const d = Math.hypot(g.tx - g.x, g.ty - g.y);
    const at = d === 0 ? { x: g.x, y: g.y } : d <= GENERAL.speed ? { x: g.tx, y: g.ty } : { x: g.x + ((g.tx - g.x) / d) * GENERAL.speed, y: g.y + ((g.ty - g.y) / d) * GENERAL.speed };
    const target = inReach(at, state.zombies);
    let strikesAt = 0;
    if (target) {
      if (g.strikesAt === 0) strikesAt = state.tick + GENERAL.strikeEvery;
      else if (state.tick < g.strikesAt) strikesAt = g.strikesAt;
      else {
        wounds.set(target.id, (wounds.get(target.id) ?? 0) + 1);
        strikesAt = state.tick + GENERAL.strikeEvery;
      }
    }
    if (d === 0 && strikesAt === g.strikesAt) return g;
    changed = true;
    return { ...g, ...at, strikesAt };
  });

  return changed ? woundZombies({ ...state, generals }, wounds) : state;
}
