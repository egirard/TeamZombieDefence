import { HOLE, type Point } from '$features/map/world';
import type { DefenderKind, GameState } from '$lib/game/state';

export const STARTING_PURSE = 10;
/** The cheapest defender: he has no post, and marches on the nearest zombie wherever it is. */
export const TROOPER = {
  cost: 3,
  radius: 16,
  health: 2,
  /** The blows he has in him. */
  supply: 8,
  speed: 2.2,
  reach: 25,
  damage: 1,
  strikeEvery: 5
} as const;

export const SENTRY = {
  cost: 5,
  radius: 16,
  /** A brute's blows he can take. */
  health: 4,
  /** The blows he has in him before he is spent and leaves. */
  supply: 24,
  /** He guards this far around his post. */
  guard: 150,
  /** Once he is after a zombie he follows it this far from his post before giving up. */
  leash: 220,
  speed: 2.5,
  /** He can hit a zombie this close. */
  reach: 25,
  /** What each blow takes from a zombie. */
  damage: 1,
  /** One blow every this many ticks. */
  strikeEvery: 5
} as const;

export const ARCHER = {
  cost: 8,
  radius: 16,
  health: 2,
  /** He never runs out of arrows: nothing is taken from this, and he wears no ring for it. */
  supply: 1,
  /** He shoots at zombies this far from his post, and never leaves it. */
  range: 180,
  /** One point of damage every this many ticks: very slow, until the table has him practise. */
  shootEvery: 45
} as const;

/** What is different about an archer in a battle with counted arrows: a quiver that empties, and a quicker hand. */
export const QUIVERED = {
  /** The arrows in his quiver. */
  supply: 20,
  shootEvery: 15
} as const;

export const NETTER = {
  cost: 6,
  radius: 16,
  health: 2,
  /** The nets he carries. */
  supply: 8,
  /** He throws at zombies this far from his post, and never leaves it. */
  range: 140,
  /** One net every this many ticks, the first this long after picking his mark. */
  throwEvery: 30,
  /** A netted zombie neither moves nor attacks for this many ticks. */
  holdFor: 60
} as const;

export const FLAMER = {
  cost: 12,
  radius: 16,
  health: 3,
  /** The bursts in his tank. */
  supply: 30,
  /** His flame reaches this far from his post, and he never leaves it. */
  range: 110,
  /** One point of damage to every zombie in the flame every this many ticks. */
  burnEvery: 8,
  /** The flame is a cone 30 degrees either side of the zombie he has turned to: the cosine of that angle. */
  spread: 0.866
} as const;

/** A ditch digger: no fighter, but a builder. He digs a ditch round the hole, a stretch of a ring at a time, and the zombies go for him. */
export const DITCHER = {
  cost: 5,
  radius: 16,
  health: 2,
  /** The stretches he digs before he is spent: half the way round. */
  supply: 12,
  /** He walks to his corner, and out to the next ring, at this many units a tick. */
  speed: 2.5
} as const;

/** A wall builder: a builder like the ditch digger. He raises a wall round the hole, a stretch of a ring at a time, and the zombies go for him. */
export const WALLER = {
  cost: 8,
  radius: 16,
  health: 2,
  /** The stretches he raises before he is spent: half the way round. */
  supply: 12,
  speed: 2.5
} as const;
export const DEFENDER_KINDS: readonly DefenderKind[] = ['trooper', 'sentry', 'archer', 'netter', 'flamer', 'ditcher', 'waller'];
/** The kinds that build works and do not fight: zombies do not run from them, they go for them. */
export const isBuilder = (kind: DefenderKind) => kind === 'ditcher' || kind === 'waller';
/**
 * The kinds that are prey: zombies do not run from them, they go for them as for a general or a headquarters.
 * The builders, and the archer, who is no match for a zombie that reaches him; in a battle with feared archers only the builders.
 */
export const isPrey = (kind: DefenderKind, feared = false) => isBuilder(kind) || (kind === 'archer' && !feared);
export const COST: Record<DefenderKind, number> = { trooper: TROOPER.cost, sentry: SENTRY.cost, archer: ARCHER.cost, netter: NETTER.cost, flamer: FLAMER.cost, ditcher: DITCHER.cost, waller: WALLER.cost };
/** What each recruit of a kind adds to the price of the seat's next one of that kind: a fifth of what the first costs, to the nearest coin. */
export const DEARER: Record<DefenderKind, number> = { trooper: 1, sentry: 1, archer: 2, netter: 1, flamer: 2, ditcher: 1, waller: 2 };

/**
 * What a seat pays for its next defender of a kind: the kind's cost, and more for every one of
 * that kind the seat has recruited before, so that a line of one kind costs more than a mixed one.
 * In a battle with flat prices it is the kind's cost every time.
 */
export function price(state: GameState, seat: string, kind: DefenderKind): number {
  return COST[kind] + (state.flatPrices ? 0 : DEARER[kind] * (state.bought[seat]?.[kind] ?? 0));
}

/** How many of a brute's blows each kind can take (a builder: of any zombie's). */
export const HEALTH: Record<DefenderKind, number> = { trooper: TROOPER.health, sentry: SENTRY.health, archer: ARCHER.health, netter: NETTER.health, flamer: FLAMER.health, ditcher: DITCHER.health, waller: WALLER.health };
/** What each kind can do before it is spent: a trooper's or a sentry's blows, an archer's arrows, a net-thrower's nets, a flamethrower's bursts, a ditch digger's or a wall builder's stretches. */
export const SUPPLY: Record<DefenderKind, number> = { trooper: TROOPER.supply, sentry: SENTRY.supply, archer: ARCHER.supply, netter: NETTER.supply, flamer: FLAMER.supply, ditcher: DITCHER.supply, waller: WALLER.supply };
/** For how many ticks an archer's arrow is drawn on its way to where it struck. */
export const ARROW_FLIGHT = 3;

/** Every defender is this big: a brute strikes one from its own radius plus this. */
export const DEFENDER_RADIUS = 16;
export const isDefenderKind = (kind: unknown): kind is DefenderKind => DEFENDER_KINDS.includes(kind as DefenderKind);

/** Nobody can be posted this close to the hole. */
export const NO_POST_RADIUS = 200;

export const tooNearHole = (p: Point) => Math.hypot(p.x - HOLE.x, p.y - HOLE.y) < NO_POST_RADIUS;

/** Why a seat cannot recruit a defender of some kind right now: not enough coins, its general is out of action, or its general stands too near the hole. Null when it can. */
export type Blocked = 'coins' | 'out' | 'hole' | null;

export function recruitBlocked(state: GameState, seat: string, kind: DefenderKind = 'sentry'): Blocked {
  if ((state.purses[seat] ?? 0) < price(state, seat, kind)) return 'coins';
  const general = state.generals.find((g) => g.seat === seat);
  if (general && general.outUntil > 0) return 'out';
  if (general && tooNearHole(general)) return 'hole';
  return null;
}
