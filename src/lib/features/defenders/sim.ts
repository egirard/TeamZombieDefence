import type { DefenderState, GameState, WorkState, ZombieState } from '$lib/game/state';
import { woundZombies } from '$features/zombies/sim';
import { ARCHER, DITCHER, FLAMER, isBuilder, NETTER, SENTRY, TROOPER, WALLER } from './rules';
import { stat } from '$features/research/rules';
import { corner, onField, SECTORS, stretchFree } from '$features/works/rings';
import { builtFraction, DITCH, isDone, WALL, workLength } from '$features/works/rules';

/** The zombie nearest to a sentry among those inside the circle he guards around his post. */
export function guardTarget(d: DefenderState, zombies: readonly ZombieState[]): ZombieState | null {
  let best: ZombieState | null = null;
  let bestDistance = Infinity;
  for (const z of zombies) {
    if (Math.hypot(z.x - d.px, z.y - d.py) > SENTRY.guard) continue;
    const distance = Math.hypot(z.x - d.x, z.y - d.y);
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
    const distance = Math.hypot(z.x - d.x, z.y - d.y);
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
    const distance = Math.hypot(z.x - d.px, z.y - d.py);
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
 * One tick of a builder: a ditch digger or a wall builder. He walks to his corner of the rings;
 * there he builds the stretch ahead, standing at the end of what is built; where that stretch is
 * built already (by one of his kind), or would close the ring, he walks out to the next ring
 * instead; and where the field ends he leaves. Every stretch built takes one from his supply,
 * one that crumbled as he finished it too. The works he starts are added to `works` at once, so
 * that the next builder on the same tick finds them. Null when he has left the field.
 */
export function stepBuilder(d: DefenderState, state: GameState, works: WorkState[], started: { count: number }): DefenderState | null {
  let { ring = 0, sector = 0, supply } = d;
  let at = { x: d.x, y: d.y };
  const pace = d.kind === 'waller' ? WALLER.speed : DITCHER.speed;
  if (d.quarry !== null) {
    const work = works.find((w) => w.id === d.quarry);
    if (work && !isDone(work, state.tick)) {
      const built = builtFraction(work, state.tick);
      return { ...d, x: work.ax + (work.bx - work.ax) * built, y: work.ay + (work.by - work.ay) * built };
    }
    // The stretch is built (or is gone): he stands at its far corner with one fewer in him.
    sector = (sector + 1) % SECTORS;
    supply -= 1;
    at = corner(ring, sector);
    if (supply <= 0) return null;
  } else {
    const to = corner(ring, sector);
    // The last step ends on the corner itself, not a rounding error beside it.
    if (Math.hypot(to.x - d.x, to.y - d.y) > pace) return { ...d, ...approach(d.x, d.y, to.x, to.y, pace, 0) };
    at = to;
  }
  // At a corner: the field ends ahead and he leaves; the stretch ahead is not his to dig and he makes for the next ring out; or he digs it.
  if (!onField(corner(ring, sector + 1))) return null;
  const kind = d.kind === 'waller' ? 'wall' : 'ditch';
  if (!stretchFree(works, kind, ring, sector)) {
    if (!onField(corner(ring + 1, sector))) return null;
    return { ...d, ...at, quarry: null, supply, ring: ring + 1, sector };
  }
  const a = corner(ring, sector);
  const b = corner(ring, sector + 1);
  started.count += 1;
  const work: WorkState = { id: `w${started.count}`, seat: d.seat, kind, ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: state.tick, doneAt: 0, health: kind === 'wall' ? stat(state.research, 'waller', 'blows') : stat(state.research, 'ditcher', 'fill'), ring, sector };
  work.doneAt = state.tick + Math.ceil(workLength(work) / (kind === 'wall' ? WALL.rate : DITCH.rate));
  works.push(work);
  return { ...d, ...at, quarry: work.id, supply, ring, sector };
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
  let works: WorkState[] | null = null;
  const started = { count: state.worksStarted };
  const left = new Set<string>();

  const defenders = state.defenders.map((d): DefenderState => {
    if (isBuilder(d.kind)) {
      works ??= [...state.works];
      const next = stepBuilder(d, state, works, started);
      if (!next) left.add(d.id);
      return next ?? d;
    }
    // His numbers are his kind's, as improved by what the table has researched.
    const of = (name: string) => stat(state.research, d.kind, name);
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
      const mark = archerTarget(d, state.zombies, of('range'));
      if (!mark) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      if (d.strikesAt === 0) return { ...d, quarry: mark.id, strikesAt: state.tick + of('shootEvery') };
      if (state.tick < d.strikesAt) return d.quarry === mark.id ? d : { ...d, quarry: mark.id };
      wounds.set(mark.id, (wounds.get(mark.id) ?? 0) + 1);
      return { ...d, quarry: mark.id, strikesAt: state.tick + of('shootEvery'), supply: d.supply - 1 };
    }
    if (d.kind === 'trooper') {
      // A trooper has no post: he marches on the nearest zombie, wherever it is, and strikes it when in reach.
      const prey = nearestZombie(d, state.zombies);
      if (!prey) return d.quarry === null && d.strikesAt === 0 ? d : { ...d, strikesAt: 0, quarry: null };
      const at = { ...approach(d.x, d.y, prey.x, prey.y, TROOPER.speed, TROOPER.reach), quarry: prey.id };
      if (Math.hypot(prey.x - at.x, prey.y - at.y) > TROOPER.reach + 1e-9) return { ...d, ...at, strikesAt: 0 };
      if (d.strikesAt === 0) return { ...d, ...at, strikesAt: state.tick + TROOPER.strikeEvery };
      if (state.tick < d.strikesAt) return { ...d, ...at };
      wounds.set(prey.id, (wounds.get(prey.id) ?? 0) + of('damage'));
      return { ...d, ...at, strikesAt: state.tick + TROOPER.strikeEvery, supply: d.supply - 1 };
    }
    const target = quarryOf(d, state.zombies);
    if (!target) return { ...d, ...approach(d.x, d.y, d.px, d.py, SENTRY.speed, 0), strikesAt: 0, quarry: null };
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
  const built = works && started.count !== state.worksStarted ? { works: works as WorkState[], worksStarted: started.count } : null;
  return woundZombies({ ...state, ...built, defenders: defenders.some((d) => d.supply <= 0 || left.has(d.id)) ? defenders.filter((d) => d.supply > 0 && !left.has(d.id)) : defenders, zombies }, wounds);
}
