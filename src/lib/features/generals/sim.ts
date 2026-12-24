import { WORLD, type Point } from '$features/map/world';
import type { GameState, GeneralState, ZombieState } from '$lib/game/state';
import { SWORDSMAN } from '$features/defenders/rules';
import { woundZombies } from '$features/zombies/sim';
import type { Edge } from '$lib/tabletop/seats';

export const GENERAL = {
  speed: 3,
  radius: 22,
  startOffset: 90,
  /** A general fights like a swordsman: the same reach and the same blows. */
  reach: SWORDSMAN.reach,
  strikeEvery: SWORDSMAN.strikeEvery
} as const;

/** A general starts beside their headquarters, on the side facing the field. */
export function generalStart(edge: Edge, hq: Point): Point {
  switch (edge) {
    case 'bottom': return { x: hq.x, y: hq.y - GENERAL.startOffset };
    case 'top': return { x: hq.x, y: hq.y + GENERAL.startOffset };
    case 'left': return { x: hq.x + GENERAL.startOffset, y: hq.y };
    case 'right': return { x: hq.x - GENERAL.startOffset, y: hq.y };
  }
}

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
  for (const z of zombies) {
    const distance = Math.hypot(z.x - g.x, z.y - g.y);
    if (distance <= GENERAL.reach + 1e-9 && distance < bestDistance) {
      best = z;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * One tick of every general. One with somewhere to go walks 3 units straight towards it. Then,
 * walking or standing, a general with a zombie in reach strikes it as a swordsman does: the
 * first blow one interval after a zombie comes into reach, then one every interval. A general
 * does not chase; the player steers.
 */
export function stepGenerals(state: GameState): GameState {
  if (state.generals.length === 0) return state;
  const wounds = new Map<string, number>();
  let changed = false;

  const generals = state.generals.map((g): GeneralState => {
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
