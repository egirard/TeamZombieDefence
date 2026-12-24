import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { SHAMBLER } from '$features/zombies/sim';
import { SWORDSMAN } from './rules';

/** The zombie nearest to a swordsman among those inside the circle he guards around his post. */
export function guardTarget(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    if (Math.hypot(z.x - d.px, z.y - d.py) > SWORDSMAN.guard) continue;
    const distance = Math.hypot(z.x - d.x, z.y - d.y);
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/** The zombie a swordsman goes for: the one he is already after while it is on his leash, otherwise the nearest in his circle. */
export function quarryOf(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  const current = d.quarry ? zombies.find((z) => z.id === d.quarry) : undefined;
  if (current && Math.hypot(current.x - d.px, current.y - d.py) <= SWORDSMAN.leash) return current;
  return guardTarget(d, zombies);
}

/** Moves from (x, y) towards (tx, ty) by at most `speed`, stopping `short` of it. */
function approach(x: number, y: number, tx: number, ty: number, speed: number, short: number) {
  const d = Math.hypot(tx - x, ty - y);
  const step = Math.min(speed, d - short);
  return step <= 0 ? { x, y } : { x: x + ((tx - x) / d) * step, y: y + ((ty - y) / d) * step };
}

/**
 * One tick of every defender. A swordsman runs at the nearest zombie in his circle, follows it
 * to the end of his leash, and strikes it when in reach; with nothing to chase he walks back to
 * his post. Zombies struck down are
 * removed, counted, and their bounty paid to every purse.
 */
export function stepDefenders(state: GameState): GameState {
  if (state.defenders.length === 0) return state;
  const wounds = new Map<string, number>();

  const defenders = state.defenders.map((d): DefenderState => {
    const target = quarryOf(d, state.zombies);
    if (!target) return { ...d, ...approach(d.x, d.y, d.px, d.py, SWORDSMAN.speed, 0), strikesAt: 0, quarry: null };
    const at = { ...approach(d.x, d.y, target.x, target.y, SWORDSMAN.speed, SWORDSMAN.reach), quarry: target.id };
    if (Math.hypot(target.x - at.x, target.y - at.y) > SWORDSMAN.reach + 1e-9) return { ...d, ...at, strikesAt: 0 };
    // In reach: the first blow lands after one interval, then one every interval.
    if (d.strikesAt === 0) return { ...d, ...at, strikesAt: state.tick + SWORDSMAN.strikeEvery };
    if (state.tick < d.strikesAt) return { ...d, ...at };
    wounds.set(target.id, (wounds.get(target.id) ?? 0) + 1);
    return { ...d, ...at, strikesAt: state.tick + SWORDSMAN.strikeEvery };
  });

  if (wounds.size === 0) return { ...state, defenders };

  const zombies = state.zombies.map((z) => (wounds.has(z.id) ? { ...z, health: z.health - wounds.get(z.id)! } : z)).filter((z) => z.health > 0);
  const fallen = state.zombies.length - zombies.length;
  const purses = Object.fromEntries(Object.entries(state.purses).map(([seat, coins]) => [seat, coins + fallen * SHAMBLER.bounty]));
  return { ...state, defenders, zombies, purses, defeated: state.defeated + fallen };
}
