import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { woundZombies } from '$features/zombies/sim';
import { ARCHER, NETTER, SWORDSMAN } from './rules';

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

/** The zombie an archer shoots at: the one he is already aiming at while it is in range of his post, otherwise the nearest in range. */
export function archerTarget(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    const distance = Math.hypot(z.x - d.px, z.y - d.py);
    if (distance > ARCHER.range) continue;
    if (z.id === d.quarry) return z;
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/** The zombie a net-thrower throws at: the nearest to his post within range that is not in a net already (nor about to be, `taken`); he keeps to the one he has picked while it is. */
export function netTarget(d: DefenderState, zombies: readonly ZombieState[], tick: number, taken: ReadonlyMap<string, number> = new Map()): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    if (tick < z.heldUntil || taken.has(z.id)) continue;
    const distance = Math.hypot(z.x - d.px, z.y - d.py);
    if (distance > NETTER.range) continue;
    if (z.id === d.quarry) return z;
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/** Moves from (x, y) towards (tx, ty) by at most `speed`, stopping `short` of it. */
function approach(x: number, y: number, tx: number, ty: number, speed: number, short: number) {
  const d = Math.hypot(tx - x, ty - y);
  const step = Math.min(speed, d - short);
  return step <= 0 ? { x, y } : { x: x + ((tx - x) / d) * step, y: y + ((ty - y) / d) * step };
}

/**
 * One tick of every defender. An archer stands at his post and shoots. A swordsman runs at the nearest zombie in his circle, follows it
 * to the end of his leash, and strikes it when in reach; with nothing to chase he walks back to
 * his post.
 */
export function stepDefenders(state: GameState): GameState {
  if (state.defenders.length === 0) return state;
  const wounds = new Map<string, number>();
  /** Zombies netted this tick, and the tick each net gives. */
  const nets = new Map<string, number>();

  const defenders = state.defenders.map((d): DefenderState => {
    if (d.kind === 'netter') {
      // A net-thrower never leaves his post: he picks a zombie in range that is free and throws a net over it every interval.
      const mark = netTarget(d, state.zombies, state.tick, nets);
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + NETTER.throwEvery };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      nets.set(mark.id, state.tick + NETTER.holdFor);
      return { ...d, quarry: null, strikesAt: 0 };
    }
    if (d.kind === 'archer') {
      // An archer never leaves his post: he takes aim at a zombie in range and looses one arrow every interval.
      const mark = archerTarget(d, state.zombies);
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + ARCHER.shootEvery };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      wounds.set(mark.id, (wounds.get(mark.id) ?? 0) + 1);
      return { ...d, quarry: mark.id, strikesAt: state.tick + ARCHER.shootEvery };
    }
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

  const zombies = nets.size ? state.zombies.map((z) => (nets.has(z.id) ? { ...z, heldUntil: nets.get(z.id)! } : z)) : state.zombies;
  return woundZombies({ ...state, defenders, zombies }, wounds);
}
