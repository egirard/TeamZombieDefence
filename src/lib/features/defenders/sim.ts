import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { woundZombies } from '$features/zombies/sim';
import { ARCHER, FLAMER, isBuilder, NETTER, SENTRY, TROOPER } from './rules';
import { stepBuilder, type Site } from './builder';
import { stat } from '$features/research/rules';
import { LIP_REACH, lipBeside, pitAt, pits, wayToLip, type Dug } from '$features/works/rules';

/** The zombie nearest to a sentry among those inside the circle he guards around his post. */
export function guardTarget(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    const gx = z.x - d.px;
    const gy = z.y - d.py;
    // A zombie further off along either axis than could matter is passed over without measuring: no distance is less than its longer side.
    if (gx > SENTRY.guard || -gx > SENTRY.guard || gy > SENTRY.guard || -gy > SENTRY.guard) continue;
    if (Math.hypot(gx, gy) > SENTRY.guard) continue;
    const ex = z.x - d.x;
    const ey = z.y - d.y;
    if (ex >= bestDistance || -ex >= bestDistance || ey >= bestDistance || -ey >= bestDistance) continue;
    const distance = Math.hypot(ex, ey);
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/** The zombie nearest to a trooper, wherever on the field it is: the one he marches on. */
export function nearestZombie(d: { x: number; y: number }, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    const ex = z.x - d.x;
    const ey = z.y - d.y;
    // A zombie further off along either axis than could matter is passed over without measuring: no distance is less than its longer side.
    if (ex >= bestDistance || -ex >= bestDistance || ey >= bestDistance || -ey >= bestDistance) continue;
    const distance = Math.hypot(ex, ey);
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/** The zombie a sentry goes for: the one he is already after while it is on his leash, otherwise the nearest in his circle. */
export function quarryOf(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  const current = d.quarry ? zombies.find((z) => z.id === d.quarry) : undefined;
  if (current && Math.hypot(current.x - d.px, current.y - d.py) <= SENTRY.leash) return current;
  return guardTarget(d, zombies);
}

/** The zombie an archer shoots at: the one he is already aiming at while it is in range of his post, otherwise the nearest in range. (A flamethrower turns to his the same way, within his own `range`.) */
export function archerTarget(d: DefenderState, zombies: readonly ZombieState[], range: number = ARCHER.range): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    const ex = z.x - d.px;
    const ey = z.y - d.py;
    // A zombie further off along either axis than could matter is passed over without measuring: no distance is less than its longer side.
    if (ex > range || -ex > range || ey > range || -ey > range) continue;
    const distance = Math.hypot(ex, ey);
    if (distance > range) continue;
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
    const ex = z.x - d.px;
    const ey = z.y - d.py;
    if (ex > NETTER.range || -ex > NETTER.range || ey > NETTER.range || -ey > NETTER.range) continue;
    const distance = Math.hypot(ex, ey);
    if (distance > NETTER.range) continue;
    if (z.id === d.quarry) return z;
    if (distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The zombies in a flamethrower's flame when he is turned towards `mark`: those within his range
 * and inside the cone, 30 degrees either side of the line from his post to his mark. Measured
 * with a dot product, so no trigonometry.
 */
export function inFlame(d: DefenderState, mark: { x: number; y: number }, zombies: readonly ZombieState[], range: number = FLAMER.range): ZombieState[] {
  const ux = mark.x - d.px;
  const uy = mark.y - d.py;
  const ul = Math.hypot(ux, uy);
  return zombies.filter((z) => {
    const vx = z.x - d.px;
    const vy = z.y - d.py;
    const vl = Math.hypot(vx, vy);
    if (vl > range) return false;
    // One standing on the post, or a mark standing on it, is in the flame whichever way it points.
    return ul === 0 || vl === 0 || ux * vx + uy * vy >= FLAMER.spread * ul * vl - 1e-9;
  });
}

/** Moves from (x, y) towards (tx, ty) by at most `speed`, stopping `short` of it. */
function approach(x: number, y: number, tx: number, ty: number, speed: number, short: number) {
  const d = Math.hypot(tx - x, ty - y);
  const step = Math.min(speed, d - short);
  return step <= 0 ? { x, y } : { x: x + ((tx - x) / d) * step, y: y + ((ty - y) / d) * step };
}

/**
 * One tick of every defender. A ditch digger digs and a wall builder builds (`stepBuilder`). An archer stands at his post and shoots; a net-thrower throws
 * nets from his; a flamethrower burns every zombie in his cone. A trooper marches on the nearest
 * zombie on the field and strikes it when in reach; with none he stands where he is. A sentry runs at the nearest zombie in his circle, follows it
 * to the end of his leash, and strikes it when in reach; with nothing to chase he walks back to
 * his post. Every blow, arrow, net and burst takes one from the defender's supply, and one
 * whose supply is spent is gone.
 */
export function stepDefenders(state: GameState): GameState {
  if (state.defenders.length === 0) return state;
  const wounds = new Map<string, number>();
  /** Zombies netted this tick, and the tick each net gives. */
  const nets = new Map<string, number>();
  /** The works as the builders leave them, and the builders who leave the field, this tick. */
  let site: Site | null = null;
  const left = new Set<string>();
  /** The ditches as pits, worked out once a sentry is after a zombie caught in one. */
  let holes: Dug[] | null = null;

  /**
   * A sentry or a trooper after a zombie caught in a pit: it strikes nobody, and he keeps out of the pit. He goes to the lip across from it
   * and strikes it from there. `null` when his zombie is not caught, or there is no dry ground beside it: he goes at it as on open ground.
   */
  const fromLip = (d: DefenderState, target: ZombieState, speed: number, every: number): DefenderState | null => {
    if (target.fell === undefined || target.climbed || state.shallow) return null;
    holes ??= pits(state.works, state.tick);
    const hole = pitAt(target, holes);
    const spot = hole && lipBeside(target, d, hole, holes);
    if (!hole || !spot) return null;
    const way = wayToLip(d, spot, hole);
    const at = { ...approach(d.x, d.y, way.x, way.y, speed, 0), quarry: target.id };
    if (Math.hypot(target.x - at.x, target.y - at.y) > LIP_REACH + 1e-9 || pitAt(at, holes)) return { ...d, ...at, strikesAt: 0 };
    if (d.strikesAt === 0) return { ...d, ...at, strikesAt: state.tick + every };
    if (state.tick < d.strikesAt) return { ...d, ...at };
    wounds.set(target.id, (wounds.get(target.id) ?? 0) + stat(state.research, d.kind, 'damage', state.quivers));
    return { ...d, ...at, strikesAt: state.tick + every, supply: d.supply - 1 };
  };

  const defenders = state.defenders.map((d): DefenderState => {
    if (isBuilder(d.kind)) {
      site ??= { works: [...state.works], started: state.worksStarted };
      const next = stepBuilder(d, state, site);
      if (!next) left.add(d.id);
      return next ?? d;
    }
    // His numbers are his kind's, as improved by what the table has researched.
    const of = (name: string) => stat(state.research, d.kind, name, state.quivers);
    if (d.kind === 'netter') {
      // A net-thrower never leaves his post: he picks a zombie in range that is free and throws a net over it every interval.
      const mark = netTarget(d, state.zombies, state.tick, nets);
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + NETTER.throwEvery };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      nets.set(mark.id, state.tick + of('holdFor'));
      return { ...d, quarry: null, strikesAt: 0, supply: d.supply - 1 };
    }
    if (d.kind === 'flamer') {
      // A flamethrower never leaves his post: he turns to a zombie in range and burns everything in the cone that way every interval.
      const range = of('range');
      const mark = archerTarget(d, state.zombies, range);
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + FLAMER.burnEvery };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      for (const z of inFlame(d, mark, state.zombies, range)) wounds.set(z.id, (wounds.get(z.id) ?? 0) + 1);
      return { ...d, quarry: mark.id, strikesAt: state.tick + FLAMER.burnEvery, supply: d.supply - 1 };
    }
    if (d.kind === 'archer') {
      // An archer never leaves his post: he takes aim at a zombie in range and looses one arrow every interval.
      // He never runs out of them, except in a battle with counted arrows, where each takes one from his quiver.
      const mark = archerTarget(d, state.zombies, of('range'));
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + of('shootEvery') };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      wounds.set(mark.id, (wounds.get(mark.id) ?? 0) + 1);
      return { ...d, quarry: mark.id, strikesAt: state.tick + of('shootEvery'), supply: state.quivers ? d.supply - 1 : d.supply, shot: { at: state.tick, x: mark.x, y: mark.y } };
    }
    if (d.kind === 'trooper') {
      // A trooper has no post: he marches on the nearest zombie, wherever it is, and strikes it when in reach.
      const prey = nearestZombie(d, state.zombies);
      if (!prey) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      const beside = fromLip(d, prey, TROOPER.speed, TROOPER.strikeEvery);
      if (beside) return beside;
      const at = { ...approach(d.x, d.y, prey.x, prey.y, TROOPER.speed, TROOPER.reach), quarry: prey.id };
      if (Math.hypot(prey.x - at.x, prey.y - at.y) > TROOPER.reach + 1e-9) return { ...d, ...at, strikesAt: 0 };
      if (d.strikesAt === 0) return { ...d, ...at, strikesAt: state.tick + TROOPER.strikeEvery };
      if (state.tick < d.strikesAt) return { ...d, ...at };
      wounds.set(prey.id, (wounds.get(prey.id) ?? 0) + of('damage'));
      return { ...d, ...at, strikesAt: state.tick + TROOPER.strikeEvery, supply: d.supply - 1 };
    }
    const target = quarryOf(d, state.zombies);
    if (!target) return { ...d, ...approach(d.x, d.y, d.px, d.py, SENTRY.speed, 0), strikesAt: 0, quarry: null };
    const beside = fromLip(d, target, SENTRY.speed, SENTRY.strikeEvery);
    if (beside) return beside;
    const at = { ...approach(d.x, d.y, target.x, target.y, SENTRY.speed, SENTRY.reach), quarry: target.id };
    if (Math.hypot(target.x - at.x, target.y - at.y) > SENTRY.reach + 1e-9) return { ...d, ...at, strikesAt: 0 };
    // In reach: the first blow lands after one interval, then one every interval.
    if (d.strikesAt === 0) return { ...d, ...at, strikesAt: state.tick + SENTRY.strikeEvery };
    if (state.tick < d.strikesAt) return { ...d, ...at };
    wounds.set(target.id, (wounds.get(target.id) ?? 0) + of('damage'));
    return { ...d, ...at, strikesAt: state.tick + SENTRY.strikeEvery, supply: d.supply - 1 };
  });

  const zombies = nets.size ? state.zombies.map((z) => (nets.has(z.id) ? { ...z, heldUntil: nets.get(z.id)! } : z)) : state.zombies;
  // A defender who has used the last of his supply leaves the field: the blow, arrow, net or burst that emptied it still counts.
  const built = site && (site as Site).started !== state.worksStarted ? { works: (site as Site).works, worksStarted: (site as Site).started } : null;
  return woundZombies({ ...state, ...built, defenders: defenders.some((d) => d.supply <= 0 || left.has(d.id)) ? defenders.filter((d) => d.supply > 0 && !left.has(d.id)) : defenders, zombies }, wounds);
}
