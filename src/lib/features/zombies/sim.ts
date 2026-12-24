import { HOLE, WORLD } from '$features/map/world';
import { draw } from '$lib/game/random';
import type { GameState, ZombieState } from '$lib/game/state';

/** Tier 1. Slow, aimless. */
export const SHAMBLER = { speed: 1.2, radius: 12, legMin: 40, legMax: 120 } as const;

export const FIRST_EMERGENCE = 10;

/** Ticks between zombies: 40 at first, 2 fewer every minute of battle, never fewer than 10. */
export function emergenceInterval(tick: number): number {
  return Math.max(10, 40 - 2 * Math.floor(tick / 600));
}

/**
 * A random direction as a unit vector, sampled in the unit disc and normalised. No
 * trigonometry, so the result depends only on IEEE arithmetic and sqrt.
 */
export function randomHeading(position: number): { dx: number; dy: number; next: number } {
  let p = position;
  for (;;) {
    const a = draw(p);
    const b = draw(a.next);
    p = b.next;
    const x = a.value * 2 - 1;
    const y = b.value * 2 - 1;
    const d2 = x * x + y * y;
    if (d2 > 0.01 && d2 <= 1) {
      const d = Math.sqrt(d2);
      return { dx: x / d, dy: y / d, next: p };
    }
  }
}

/** Starts a new wandering leg at `tick`: a fresh heading held for 40 to 120 ticks. */
function newLeg(z: ZombieState, tick: number, position: number): { zombie: ZombieState; next: number } {
  const heading = randomHeading(position);
  const length = draw(heading.next);
  const ticks = SHAMBLER.legMin + Math.floor(length.value * (SHAMBLER.legMax - SHAMBLER.legMin + 1));
  return { zombie: { ...z, dx: heading.dx, dy: heading.dy, legEnds: tick + ticks }, next: length.next };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** One tick of every zombie, then the hole lets the next one out if it is due. */
export function stepZombies(state: GameState): GameState {
  let wander = state.rng.wander;
  const zombies: ZombieState[] = [];

  for (let z of state.zombies) {
    if (state.tick >= z.legEnds) {
      const leg = newLeg(z, state.tick, wander);
      z = leg.zombie;
      wander = leg.next;
    }
    const x = z.x + z.dx * SHAMBLER.speed;
    const y = z.y + z.dy * SHAMBLER.speed;
    const cx = clamp(x, SHAMBLER.radius, WORLD.width - SHAMBLER.radius);
    const cy = clamp(y, SHAMBLER.radius, WORLD.height - SHAMBLER.radius);
    // At the edge of the field the leg is over: it turns on its next tick.
    zombies.push({ ...z, x: cx, y: cy, legEnds: cx !== x || cy !== y ? state.tick : z.legEnds });
  }

  let { emerged, nextEmergence } = state;
  if (state.tick === nextEmergence) {
    emerged += 1;
    const leg = newLeg({ id: `z${emerged}`, x: HOLE.x, y: HOLE.y, dx: 0, dy: 0, legEnds: 0 }, state.tick, wander);
    zombies.push(leg.zombie);
    wander = leg.next;
    nextEmergence = state.tick + emergenceInterval(state.tick);
  }

  return { ...state, zombies, emerged, nextEmergence, rng: { ...state.rng, wander } };
}
