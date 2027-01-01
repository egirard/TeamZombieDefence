import { HOLE, WORLD } from '$features/map/world';
import { draw } from '$lib/game/random';
import type { DefenderState, GameState, GeneralState, HqState, WorkKind, WorkState, ZombieKind, ZombieState } from '$lib/game/state';
import { GENERAL, generalStart } from '$features/generals/rules';
import { parseSeatId } from '$lib/tabletop/seats';
import { HQ_RADIUS } from '$features/hq/placement';
import { DEFENDER_RADIUS, isBuilder, isPrey } from '$features/defenders/rules';
import { builtPart, DITCH, distanceToSegment, nearestOnSegment, noticedWork, paceAt, pitAt, pits, RAZE_REACH, slideAlong, standingWalls, wallStopping, withoutBuilders } from '$features/works/rules';
import { stat } from '$features/research/rules';
import { graveStopping, remembered, skirt } from './graves';
import { atLadder, climb, crosses, LADDER_REACH, ladderOver, laddersUp } from './ladders';
import { CELL, wayPoint, waysOver, wayTo } from '$features/works/paths';

export interface Tier {
  speed: number;
  radius: number;
  legMin: number;
  legMax: number;
  notice: number;
  strikeEvery: number;
  grabAfter: number;
  health: number;
  bounty: number;
  /** Will not go near a place where a zombie has died. */
  dreads: boolean;
  /** Goes for a defender it notices and strikes him, where the others run. */
  fights: boolean;
  /** The kind of work it makes for and undoes, if any. */
  razes: WorkKind | null;
  /** Makes for a standing wall and stands at it as a ladder the others climb. */
  bridges: boolean;
}

/** Tier 1. Slow, aimless. */
export const SHAMBLER: Tier = {
  speed: 1.2,
  radius: 12,
  legMin: 40,
  legMax: 120,
  /** How close something must be before a shambler notices it. Very short. */
  notice: 90,
  /** One point of damage every this many ticks while attacking. */
  strikeEvery: 20,
  /** A shambler that has had a general in its grasp for this many ticks carries them off. */
  grabAfter: 12,
  health: 2,
  /** Coins paid to every purse when one is defeated. */
  bounty: 2,
  dreads: false,
  fights: false,
  razes: null,
  bridges: false
};

/** Tier 2. Notices further and moves slightly faster; otherwise a shambler. */
export const RUNNER: Tier = { ...SHAMBLER, speed: 1.5, notice: 140, bounty: 3 };

/** Tier 3. Sharper and quicker again, and it keeps away from places where zombies have died. */
export const STALKER: Tier = { ...SHAMBLER, speed: 1.6, notice: 160, bounty: 4, dreads: true };

/** Tier 4. Big and hard to bring down, and it attacks the defenders the lower tiers run from. */
export const BRUTE: Tier = { ...SHAMBLER, speed: 1.3, radius: 16, notice: 140, health: 10, bounty: 6, fights: true };

/** Tier 5. It makes for a finished ditch it notices and fills it in. */
export const DIGGER: Tier = { ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, razes: 'ditch' };

/** Tier 6. It makes for a standing wall it notices and breaks it down. */
export const BREAKER: Tier = { ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, razes: 'wall' };

/** Tier 7. It makes for a standing wall it notices and stands at it as a ladder: the others climb over where it stands. */
export const LADDER: Tier = { ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, bridges: true };

export const TIERS: Record<ZombieKind, Tier> = { shambler: SHAMBLER, runner: RUNNER, stalker: STALKER, brute: BRUTE, digger: DIGGER, breaker: BREAKER, ladder: LADDER };

export const FIRST_EMERGENCE = 10;

/** A wave: how many zombies it lets out at a table of one, the ticks between them, and the kinds it is made of, which repeat in this order from its first zombie. */
export interface Wave {
  count: number;
  every: number;
  mix: readonly ZombieKind[];
  /** A repeated level only: the kind it adds, as every fourth zombie from the first. */
  extra?: ZombieKind;
}

/**
 * The levels of a battle, in order. The first seven are the climb from shamblers to brutes; any
 * of them may be played again with one more kind (see `repeatDue`). The last two are the end:
 * three times the first level's shamblers, in the time the first took, and three times the brutes.
 */
export const LEVELS: readonly Wave[] = [
  { count: 10, every: 40, mix: ['shambler'] },
  { count: 20, every: 20, mix: ['shambler'] },
  { count: 18, every: 26, mix: ['stalker'] },
  { count: 22, every: 20, mix: ['shambler', 'stalker'] },
  { count: 26, every: 14, mix: ['shambler', 'stalker', 'brute'] },
  { count: 30, every: 12, mix: ['stalker', 'brute'] },
  { count: 34, every: 10, mix: ['brute'] },
  { count: 30, every: 13, mix: ['shambler'] },
  { count: 102, every: 3, mix: ['brute'] }
];

/** The levels that may be played again with one more kind: the first seven, not the two at the end. */
export const CLIMB = 7;

/** The waves of a battle by tiers, as battles were before the levels: seven, each bringing a kind no wave before it had. */
export const TIER_WAVES: readonly Wave[] = [
  { count: 10, every: 40, mix: ['shambler'] },
  { count: 14, every: 32, mix: ['shambler', 'shambler', 'runner'] },
  { count: 18, every: 26, mix: ['shambler', 'runner', 'stalker'] },
  { count: 22, every: 20, mix: ['shambler', 'runner', 'stalker', 'brute'] },
  { count: 26, every: 14, mix: ['digger', 'runner', 'stalker', 'brute'] },
  { count: 30, every: 12, mix: ['breaker', 'runner', 'stalker', 'brute', 'digger'] },
  { count: 34, every: 10, mix: ['ladder', 'stalker', 'brute', 'digger', 'breaker'] }
];

/** The waves a battle goes through: the levels, or the seven tiers of a battle created with them. */
export const programme = (tiered: boolean): readonly Wave[] => (tiered ? TIER_WAVES : LEVELS);

type Battle = Pick<GameState, 'tiered' | 'level' | 'extra'>;

/** The wave that is out: its level, with the kind it adds if it is a level played again. */
export function waveOut(state: Battle): Wave {
  const level = programme(state.tiered)[state.level - 1];
  return state.extra ? { ...level, extra: state.extra } : level;
}

/**
 * The kinds the zombies bring against what the players have built, each once in a battle and in
 * this order: against walls the ladder zombie and then the breaker, against ditches the digger.
 */
export const ANSWERS: readonly { kind: ZombieKind; to: WorkKind }[] = [
  { kind: 'ladder', to: 'wall' },
  { kind: 'breaker', to: 'wall' },
  { kind: 'digger', to: 'ditch' }
];

/**
 * The kind the level that has just been played is played again with, if any: the first answer
 * not yet given to a work that is on the field (built or being built). Only on the climb, and
 * never in a battle by tiers.
 */
export function repeatDue(state: Pick<GameState, 'tiered' | 'level' | 'met' | 'works'>): ZombieKind | null {
  if (state.tiered || state.level > CLIMB) return null;
  return ANSWERS.find((answer) => !state.met.includes(answer.kind) && state.works.some((w) => w.kind === answer.to))?.kind ?? null;
}

/** What the table calls each kind of zombie. */
export const ZOMBIE_NAMES: Record<ZombieKind, string> = { shambler: 'shambler', runner: 'runner', stalker: 'stalker', brute: 'brute', digger: 'digger', breaker: 'breaker', ladder: 'ladder zombie' };

/** The kinds the wave that is out brings for the first time: what it is announced by. A level played again brings the kind it adds. */
export function newcomers(state: Battle): ZombieKind[] {
  if (state.extra) return [state.extra];
  const waves = programme(state.tiered);
  const seen = new Set(waves.slice(0, state.level - 1).flatMap((w) => w.mix));
  return [...new Set(waves[state.level - 1]?.mix ?? [])].filter((kind) => !seen.has(kind));
}

/** The kinds the wave that is out is made of, each once, the kind a repeated level adds first. */
export function kindsOut(state: Battle): ZombieKind[] {
  const wave = programme(state.tiered)[state.level - 1];
  return wave ? [...new Set([...(state.extra ? [state.extra] : []), ...wave.mix])] : [];
}

/** A wave is announced on the table for this many ticks from the tick it begins. */
export const ANNOUNCE = 60;

/** Whether the current wave is still being announced. */
export const announcing = (state: GameState) => state.phase === 'playing' && state.wave >= 1 && state.tick - state.waveBegan < ANNOUNCE;

/** How a wave grows with the table: half as large again for every seat taken after the first. */
/** How much of a bounty a table is paid, in tenths: all of it alone, 80% at two seats, 70% at three, 60% at four, half at five or six. */
export const payout = (seats: number) => (seats <= 1 ? 10 : seats >= 5 ? 5 : 10 - seats);
export const horde = (seats: number) => (Math.max(1, seats) + 1) / 2;

/** How many zombies a wave lets out when `seats` seats are taken. */
export const waveSize = (wave: Wave, seats: number) => Math.round(wave.count * horde(seats));

/** The ticks between the zombies of a wave let out `size` strong: as much shorter as the wave is larger, so that it lasts as long as it does for one seat. */
export const waveEvery = (wave: Wave, size: number) => Math.max(1, Math.round((wave.every * wave.count) / size));

/** How often the kind a repeated level adds comes: every fourth zombie, from the first. */
export const EXTRA_EVERY = 4;

/** The kind of the `index`th zombie (from 0) of a wave. */
export function kindOf(wave: Wave, index: number): ZombieKind {
  if (!wave.extra) return wave.mix[index % wave.mix.length];
  if (index % EXTRA_EVERY === 0) return wave.extra;
  // The others keep the level's own order among themselves.
  return wave.mix[(index - Math.floor(index / EXTRA_EVERY) - 1) % wave.mix.length];
}

/** A zombie that has been out of the hole this long stops wandering and marches on the nearest headquarters. */
export const HUNGER = 300;

/** The nearest standing headquarters, however far: where a hungry zombie marches. */
export function nearestHq(z: { x: number; y: number }, hqs: readonly HqState[]): HqState | null {
  let best: HqState | null = null;
  let bestDistance = Infinity;
  for (const hq of hqs) {
    if (hq.health <= 0) continue;
    const ex = hq.x - z.x;
    const ey = hq.y - z.y;
    // One further off along either axis than it could matter is passed over without measuring: no distance is less than its longer side.
    if (ex >= bestDistance || -ex >= bestDistance || ey >= bestDistance || -ey >= bestDistance) continue;
    const d = Math.hypot(ex, ey);
    if (d < bestDistance) {
      best = hq;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * What zombies make of a fighter. One by itself runs from him, but only once he is well inside
 * its notice range; one with others about it takes courage from them and goes for him instead.
 */
export const COURAGE = {
  /** A zombie runs from a fighter within this fraction of its notice range (to the nearest unit); one further off it lets be. */
  fear: 2 / 3,
  /** A pack is this many zombies or more, itself among them... */
  pack: 3,
  /** ...within this many units of it. */
  range: 80
} as const;

/** How near a fighter must be before a zombie of this tier, with no pack about it, runs from him: 60 units for a shambler, 93 for a runner, 107 for a stalker. */
export const fearRange = (tier: Tier) => Math.round(tier.notice * COURAGE.fear);

/** Whether a zombie has numbers: at least `COURAGE.pack` zombies, itself among them, within `COURAGE.range` of it. One caught in a net is no company. */
export function inPack(z: ZombieState, zombies: readonly ZombieState[], tick: number): boolean {
  let others = 0;
  for (let i = 0; i < zombies.length; i++) {
    const o = zombies[i];
    if (o === z || o.id === z.id) continue;
    const ex = o.x - z.x;
    const ey = o.y - z.y;
    if (ex > COURAGE.range || -ex > COURAGE.range || ey > COURAGE.range || -ey > COURAGE.range) continue;
    if (tick < o.heldUntil) continue;
    if (Math.hypot(ex, ey) <= COURAGE.range && ++others >= COURAGE.pack - 1) return true;
  }
  return false;
}

/**
 * The packs on the field: for each zombie, the number of its pack, or -1 if it has none. Zombies
 * within `COURAGE.range` of one another are together, and so are those joined through others, so
 * a pack is as long as its chain; it is a pack from `COURAGE.pack` zombies up. One caught in a
 * net is no company and is in none.
 */
export function packsOf(zombies: readonly ZombieState[], tick: number): number[] {
  const root = zombies.map((_, i) => i);
  const find = (i: number): number => {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  };
  const free = (z: ZombieState) => tick >= z.heldUntil;
  // Only neighbours can be within range: each zombie is looked for in its own square of the field and the eight about it.
  const squares = new Map<number, number[]>();
  const square = (z: ZombieState) => Math.floor(z.x / COURAGE.range) * 4096 + Math.floor(z.y / COURAGE.range);
  for (let i = 0; i < zombies.length; i++) {
    const z = zombies[i];
    if (!free(z)) continue;
    const own = square(z);
    for (let cx = -1; cx <= 1; cx++) {
      for (let cy = -1; cy <= 1; cy++) {
        for (const j of squares.get(own + cx * 4096 + cy) ?? []) {
          const o = zombies[j];
          if (Math.hypot(o.x - z.x, o.y - z.y) > COURAGE.range) continue;
          const a = find(i);
          const b = find(j);
          // The earlier zombie names the pack, so the numbering does not depend on the order they were joined in.
          if (a !== b) root[Math.max(a, b)] = Math.min(a, b);
        }
      }
    }
    const here = squares.get(own);
    if (here) here.push(i);
    else squares.set(own, [i]);
  }
  const size = new Map<number, number>();
  for (let i = 0; i < zombies.length; i++) if (free(zombies[i])) size.set(find(i), (size.get(find(i)) ?? 0) + 1);
  return zombies.map((z, i) => (free(z) && size.get(find(i))! >= COURAGE.pack ? find(i) : -1));
}

/** A zombie that is out of the pit: on open ground again, with nothing left of its fall. */
function outOfPit(z: ZombieState): ZombieState {
  if (z.fell === undefined && z.climbed === undefined) return z;
  const { fell: _fell, climbed: _climbed, ...rest } = z;
  return rest;
}

/** Ticks between the last zombie of one wave and the first of the next. */
export const LULL = 200;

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

/** The furthest a wanderer turns from its way at the end of a leg, to either side: 60 degrees. */
export const TURN = Math.PI / 3;

/**
 * A heading turned through `angle` radians (no more than a right angle either way). The sine and
 * cosine are summed as series and the result normalised, so that, like `randomHeading`, it
 * depends only on IEEE arithmetic and sqrt and every screen of a shared table turns alike.
 */
export function turned(dx: number, dy: number, angle: number): { dx: number; dy: number } {
  const a2 = angle * angle;
  let sin = angle;
  let cos = 1;
  let term = angle;
  let even = 1;
  for (let n = 1; n <= 8; n++) {
    even = (-even * a2) / ((2 * n - 1) * (2 * n));
    term = (-term * a2) / ((2 * n) * (2 * n + 1));
    cos += even;
    sin += term;
  }
  const x = dx * cos - dy * sin;
  const y = dx * sin + dy * cos;
  const d = Math.sqrt(x * x + y * y);
  return { dx: x / d, dy: y / d };
}

/**
 * Starts a new wandering leg at `tick`, held for 40 to 120 ticks. A zombie that has a heading
 * turns from it, up to `TURN` either way; one that has none (fresh from the hole, stopped at a
 * limit, or back from something else), and every zombie of a battle with `aimless` wandering,
 * takes any heading at all.
 */
function newLeg(z: ZombieState, tick: number, position: number, aimless: boolean): { zombie: ZombieState; next: number } {
  const tier = TIERS[z.kind];
  if (aimless || (z.dx === 0 && z.dy === 0)) {
    const heading = randomHeading(position);
    const length = draw(heading.next);
    const ticks = tier.legMin + Math.floor(length.value * (tier.legMax - tier.legMin + 1));
    return { zombie: { ...z, dx: heading.dx, dy: heading.dy, legEnds: tick + ticks }, next: length.next };
  }
  const turn = draw(position);
  const length = draw(turn.next);
  const ticks = tier.legMin + Math.floor(length.value * (tier.legMax - tier.legMin + 1));
  return { zombie: { ...z, ...turned(z.dx, z.dy, (turn.value * 2 - 1) * TURN), legEnds: tick + ticks }, next: length.next };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The nearest standing headquarters whose walls are within notice range (a shambler's unless given), if any. */
export function noticedHq(z: { x: number; y: number }, hqs: readonly HqState[], notice = SHAMBLER.notice): HqState | null {
  let best: HqState | null = null;
  let bestDistance = Infinity;
  for (const hq of hqs) {
    if (hq.health <= 0) continue;
    const ex = hq.x - z.x;
    const ey = hq.y - z.y;
    // One further off along either axis than it could matter is passed over without measuring: no distance is less than its longer side.
    if (ex - HQ_RADIUS > notice || -ex - HQ_RADIUS > notice || ey - HQ_RADIUS > notice || -ey - HQ_RADIUS > notice) continue;
    const d = Math.hypot(ex, ey);
    if (d - HQ_RADIUS <= notice && d < bestDistance) {
      best = hq;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest general in action within notice range, if any. A zombie goes for them as it does for a headquarters. */
export function noticedGeneral(z: { x: number; y: number }, generals: readonly GeneralState[], notice = SHAMBLER.notice): GeneralState | null {
  let best: GeneralState | null = null;
  let bestDistance = Infinity;
  for (const g of generals) {
    if (g.outUntil > 0) continue;
    const ex = g.x - z.x;
    const ey = g.y - z.y;
    // One further off along either axis than it could matter is passed over without measuring: no distance is less than its longer side.
    if (ex > notice || -ex > notice || ey > notice || -ey > notice) continue;
    const d = Math.hypot(ex, ey);
    if (d <= notice && d < bestDistance) {
      best = g;
      bestDistance = d;
    }
  }
  return best;
}

/** The nearest defender within notice range, if any. A zombie runs from it. Prey is no threat and is not counted: a builder, and an archer unless archers are `feared`. */
export function noticedThreat(z: { x: number; y: number }, defenders: readonly DefenderState[], notice = SHAMBLER.notice, feared = false): DefenderState | null {
  let best: DefenderState | null = null;
  let bestDistance = Infinity;
  for (const d of defenders) {
    const ex = d.x - z.x;
    const ey = d.y - z.y;
    // One further off along either axis than it could matter is passed over without measuring: no distance is less than its longer side.
    if (ex > notice || -ex > notice || ey > notice || -ey > notice) continue;
    if (isPrey(d.kind, feared)) continue;
    const distance = Math.hypot(ex, ey);
    if (distance <= notice && distance < bestDistance) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}

/** The nearest of the prey within notice range, if any: a builder, or an archer unless archers are `feared`. A zombie goes for it as it does for a general or a headquarters. */
export function noticedBuilder(z: { x: number; y: number }, defenders: readonly DefenderState[], notice = SHAMBLER.notice, feared = false): DefenderState | null {
  let best: DefenderState | null = null;
  let bestDistance = Infinity;
  for (const d of defenders) {
    if (!isPrey(d.kind, feared)) continue;
    const ex = d.x - z.x;
    const ey = d.y - z.y;
    if (ex > notice || -ex > notice || ey > notice || -ey > notice) continue;
    const distance = Math.hypot(ex, ey);
    if (distance <= notice && distance < bestDistance) {
      best = d;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Takes the blows landed this tick (zombie id to points of damage). Zombies struck down are
 * removed and counted, each one's bounty is paid to every purse, and the place it fell is marked.
 */
export function woundZombies(state: GameState, wounds: ReadonlyMap<string, number>): GameState {
  if (wounds.size === 0) return state;
  const zombies = state.zombies.map((z) => (wounds.has(z.id) ? { ...z, health: z.health - wounds.get(z.id)! } : z)).filter((z) => z.health > 0);
  const fallen = state.zombies.filter((z) => wounds.has(z.id) && z.health - wounds.get(z.id)! <= 0);
  if (fallen.length === 0) return { ...state, zombies };
  // The bounty is shared between the purses in whole coins; what does not go round is kept for the next.
  const seats = Object.keys(state.purses).length;
  // A larger table is paid less of each bounty (`payout`); tenths of a coin are carried to the next as well.
  const tenths = state.dust + fallen.reduce((sum, z) => sum + TIERS[z.kind].bounty, 0) * (state.fullPayout ? 10 : payout(seats));
  const spoils = state.spoils + Math.floor(tenths / 10);
  const share = seats ? Math.floor(spoils / seats) : 0;
  const purses = share ? Object.fromEntries(Object.entries(state.purses).map(([seat, coins]) => [seat, coins + share])) : state.purses;
  const graves = [...state.graves, ...fallen.map((z) => ({ id: z.id, x: z.x, y: z.y, at: state.tick }))];
  return { ...state, zombies, purses, spoils: spoils - share * seats, dust: tenths % 10, graves, defeated: state.defeated + fallen.length };
}

/** One tick of every zombie, then the hole lets the next one out if it is due. */
export function stepZombies(state: GameState): GameState {
  let wander = state.rng.wander;
  const zombies: ZombieState[] = [];
  const damage = new Map<string, number>();
  const caught = new Set<string>();
  /** Blows landed on defenders this tick (defender id to points of damage). */
  const hurt = new Map<string, number>();
  /** Blows landed on works this tick (work id to points of damage). */
  const razed = new Map<string, number>();

  const walls = standingWalls(state.works, state.tick);
  const graves = remembered(state.graves, state.tick);
  const ladders = laddersUp(state.zombies, walls);
  /** In a battle with feared archers an archer is a fighter like the others: zombies run from him. Otherwise he is prey, as a builder is. */
  const feared = state.fearedArchers;
  /** Whether a builder or an archer is on the field: only then is there one to go for. */
  const building = state.defenders.some((d) => isPrey(d.kind, feared));
  /** The ways round the walls and over the ladders, while any wall stands. */
  const ways = walls.length ? waysOver(walls, ladders, LADDER_REACH) : null;
  /** Whether a standing wall lies across the straight line from `p` to `q`: what is behind one is not seen. */
  const hidden = (p: { x: number; y: number }, q: { x: number; y: number }) => walls.some((w) => crosses(p, q, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by }));

  /** The ditches as pits: a zombie in one cannot get out by itself. None in a battle with shallow ditches. */
  const holes = !state.shallow && state.works.length ? pits(state.works, state.tick) : [];

  /**
   * The packs, and the fighter each is after: of all its zombies see, the one nearest to any of them. The whole pack goes
   * for him, those that do not notice him too. Worked out only while a fighter is on the field; never in a battle without
   * courage, nor in one with loose packs, where each zombie goes for the one it notices itself.
   */
  const packs = !state.timid && !state.loosePacks && state.zombies.length >= COURAGE.pack && state.defenders.some((d) => !isPrey(d.kind, feared)) ? packsOf(state.zombies, state.tick) : null;
  const quarry = new Map<number, { fighter: DefenderState; distance: number }>();
  if (packs) {
    for (let i = 0; i < state.zombies.length; i++) {
      if (packs[i] < 0) continue;
      const z = state.zombies[i];
      const notice = TIERS[z.kind].notice;
      const fighter = noticedThreat(z, ways ? state.defenders.filter((d) => Math.hypot(d.x - z.x, d.y - z.y) <= notice && !hidden(z, d)) : state.defenders, notice, feared);
      if (!fighter) continue;
      const distance = Math.hypot(fighter.x - z.x, fighter.y - z.y);
      const best = quarry.get(packs[i]);
      if (!best || distance < best.distance) quarry.set(packs[i], { fighter, distance });
    }
  }

  for (let index = 0; index < state.zombies.length; index++) {
    let z = state.zombies[index];
    // Caught in a net: it stands where it is until the net gives.
    if (z.heldUntil > 0) {
      if (state.tick < z.heldUntil) {
        // Whatever it was at is broken off: freed, it must walk up and wind up its blow again.
        zombies.push(z.strikesAt === 0 && z.mood === 'wander' ? z : { ...z, mood: 'wander', strikesAt: 0 });
        continue;
      }
      z = { ...z, heldUntil: 0 };
    }
    const tier = TIERS[z.kind];
    // A zombie in a ditch, as far as it is holes, is slowed, whatever it is doing.
    const speed = tier.speed * (state.works.length ? paceAt(z, state.works, state.tick, (ditch) => stat(state.research, 'ditcher', 'slow')) : 1);
    const inField = (p: { x: number; y: number }) => ({ x: clamp(p.x, tier.radius, WORLD.width - tier.radius), y: clamp(p.y, tier.radius, WORLD.height - tier.radius) });
    // In a pit it is caught, unless it is a digger, which is at home in a ditch. It gets out over another zombie:
    // one that fell into the same pit before it and that it can reach. Until then it wanders the length of the pit.
    const hole = holes.length && tier.razes !== 'ditch' ? pitAt(z, holes) : null;
    if (!hole) z = outOfPit(z);
    else if (!z.climbed) {
      if (z.fell === undefined) z = { ...z, fell: state.tick };
      const fell = z.fell!;
      const step = state.zombies.some((o, i) => {
        if (i === index || o.fell === undefined || o.climbed || o.fell > fell || (o.fell === fell && i > index)) return false;
        const reach = tier.radius + TIERS[o.kind].radius;
        const ex = o.x - z.x;
        const ey = o.y - z.y;
        return ex <= reach && -ex <= reach && ey <= reach && -ey <= reach && Math.hypot(ex, ey) <= reach && pitAt(o, holes, hole.pit) !== null;
      });
      if (step) z = { ...z, climbed: true };
      else {
        if (z.mood !== 'trapped' || state.tick >= z.legEnds) {
          // A new leg: one way or the other along the stretch it is in, for as long as a wandering leg lasts.
          // Where stretches meet it is in more than one, and takes any of them: that is how it gets round a corner.
          const here = holes.filter((d) => d.pit === hole.pit && distanceToSegment(z, d.a, d.b) <= DITCH.width / 2);
          const way = draw(wander);
          const span = draw(way.next);
          wander = span.next;
          const choice = Math.min(here.length * 2 - 1, Math.floor(way.value * here.length * 2));
          const near = here[choice >> 1];
          const length = Math.hypot(near.b.x - near.a.x, near.b.y - near.a.y);
          const sign = choice % 2 === 0 ? 1 : -1;
          const heading = length > 0 ? { dx: (sign * (near.b.x - near.a.x)) / length, dy: (sign * (near.b.y - near.a.y)) / length } : { dx: sign, dy: 0 };
          z = { ...z, ...heading, mood: 'trapped', strikesAt: 0, legEnds: state.tick + tier.legMin + Math.floor(span.value * (tier.legMax - tier.legMin + 1)) };
        }
        const to = { x: clamp(z.x + z.dx * speed, tier.radius, WORLD.width - tier.radius), y: clamp(z.y + z.dy * speed, tier.radius, WORLD.height - tier.radius) };
        // At the end of the pit the leg is over: it turns on its next tick.
        zombies.push(pitAt(to, holes, hole.pit) ? { ...z, x: to.x, y: to.y } : { ...z, legEnds: state.tick });
        continue;
      }
    }

    /** The death sites this zombie will not go near: all of them for a stalker, none for the others. */
    const dread = tier.dreads ? graves : [];
    const here = { x: z.x, y: z.y };
    /** A step towards `to`; at a wall, a step to and up a ladder over it if there is one, or else along it, the shorter way round to `goal`. */
    const walk = (to: { x: number; y: number }, goal: { x: number; y: number }) => {
      const wall = walls.length ? wallStopping(z, to, walls) : null;
      if (wall) {
        const ladder = ladders.length ? ladderOver(z, goal, wall, ladders) : null;
        const along = inField((ladder && climb(z, ladder, wall, speed, walls)) || slideAlong(z, wall, speed, goal, walls));
        return dread.length && graveStopping(z, along, dread) ? here : along;
      }
      // At a death site, a step round it instead, whichever way leads on; it stands rather than squeeze past a second one or a wall.
      const grave = dread.length ? graveStopping(z, to, dread) : null;
      if (!grave) return to;
      const round = inField(skirt(z, grave, speed, goal));
      return graveStopping(z, round, dread) || (walls.length && wallStopping(z, round, walls)) ? here : round;
    };

    /** Of these, the ones in its notice range that no wall hides. With no wall standing, all of them as they are. */
    const seen = <T extends { x: number; y: number }>(all: readonly T[]): readonly T[] => (ways ? all.filter((t) => Math.hypot(t.x - z.x, t.y - z.y) <= tier.notice && !hidden(z, t)) : all);
    /**
     * A step on the way round the walls to a headquarters: towards the next point of the way
     * that can be walked straight to. A wall in the way of that step is crossed where a ladder
     * stands over it; otherwise, and at the door of the headquarters, it steps as `walk` does.
     */
    const follow = (hq: HqState, reach: number) => {
      const d = Math.hypot(hq.x - z.x, hq.y - z.y);
      const straight = () => walk({ x: z.x + ((hq.x - z.x) / d) * Math.min(speed, d - reach), y: z.y + ((hq.y - z.y) / d) * Math.min(speed, d - reach) }, hq);
      const next = ways ? wayPoint(ways, wayTo(ways, hq), z) : null;
      if (!next) return straight();
      const far = Math.hypot(next.x - z.x, next.y - z.y);
      if (far === 0) return straight();
      const step = Math.min(speed, far);
      const to = { x: z.x + ((next.x - z.x) / far) * step, y: z.y + ((next.y - z.y) / far) * step };
      const wall = wallStopping(z, to, walls);
      if (!wall) return walk(to, hq);
      const over = ladders.some((l) => l.wall === wall.id && Math.hypot(l.x - z.x, l.y - z.y) <= LADDER_REACH + CELL);
      if (over && !wallStopping(z, to, walls.filter((w) => w !== wall))) return dread.length && graveStopping(z, to, dread) ? here : to;
      return walk(to, hq);
    };

    let defender: DefenderState | null;
    let bold: boolean;
    if (packs && packs[index] >= 0) {
      // In a pack it is not afraid, and goes for the fighter the pack is after, whether or not it notices him itself.
      // A brute whose pack is after nobody is still a brute.
      defender = quarry.get(packs[index])?.fighter ?? null;
      bold = true;
    } else {
      // A brute goes for a defender only if no wall hides him, and so does a zombie that takes courage from a loose pack; one without runs
      // from a fighter well inside its notice range, seen or not (in a battle without courage, from any in it, pack or no pack).
      const fighter = tier.fights ? noticedThreat(z, seen(state.defenders), tier.notice, feared) : state.timid || packs ? null : noticedThreat(z, state.defenders, tier.notice, feared);
      bold = tier.fights || (fighter !== null && inPack(z, state.zombies, state.tick));
      // One that is running keeps running until he is out of its notice range: it does not turn round at the edge of its fear.
      defender = !bold ? noticedThreat(z, state.defenders, state.timid || z.mood === 'flee' ? tier.notice : fearRange(tier), feared) : tier.fights ? fighter : noticedThreat(z, seen(state.defenders), tier.notice, feared);
    }
    if (defender && bold) {
      // A brute, or a zombie in a pack, goes for a defender it notices before anything else: up to him, then a blow every interval.
      const reach = tier.radius + DEFENDER_RADIUS;
      const d = Math.hypot(defender.x - z.x, defender.y - z.y);
      if (d > reach + 1e-9) {
        const step = Math.min(speed, d - reach);
        zombies.push({ ...z, ...walk({ x: z.x + ((defender.x - z.x) / d) * step, y: z.y + ((defender.y - z.y) / d) * step }, defender), mood: 'approach', strikesAt: 0 });
      } else if (z.mood !== 'attack') {
        zombies.push({ ...z, mood: 'attack', strikesAt: state.tick + tier.strikeEvery });
      } else if (state.tick >= z.strikesAt) {
        hurt.set(defender.id, (hurt.get(defender.id) ?? 0) + 1);
        zombies.push({ ...z, strikesAt: state.tick + tier.strikeEvery });
      } else {
        zombies.push(z);
      }
      continue;
    }
    const threat = bold ? null : defender;
    if (threat) {
      // A threat in sight comes before everything: straight away from it.
      const d = Math.hypot(z.x - threat.x, z.y - threat.y);
      const away = d > 0 ? { dx: (z.x - threat.x) / d, dy: (z.y - threat.y) / d } : { dx: z.dx, dy: z.dy };
      const to = inField({ x: z.x + away.dx * speed, y: z.y + away.dy * speed });
      zombies.push({ ...z, ...walk(to, { x: z.x + away.dx * 1000, y: z.y + away.dy * 1000 }), mood: 'flee', strikesAt: 0 });
      continue;
    }

    const seeks = tier.razes ?? (tier.bridges ? 'wall' : null);
    // A digger does not make for a ditch that lies behind a wall.
    /** The point of a work nearest to it: of a ditch, of the part that is dug. */
    const nearestOf = (w: WorkState) => {
      const part = builtPart(w, state.tick) ?? { a: { x: w.ax, y: w.ay }, b: { x: w.bx, y: w.by } };
      return nearestOnSegment(z, part.a, part.b);
    };
    const dug = ways && seeks === 'ditch' ? state.works.filter((w) => w.kind !== 'ditch' || !hidden(z, nearestOf(w))) : state.works;
    const work = seeks ? noticedWork(z, dug, seeks, state.tick, tier.notice) : null;
    if (work && seeks) {
      // A work of the kind it undoes comes before a headquarters or a general: to its nearest point, then a blow every interval.
      // A ladder zombie walks up to a wall the same way and then only stands there.
      const at = nearestOf(work);
      const reach = RAZE_REACH[seeks];
      const d = Math.hypot(at.x - z.x, at.y - z.y);
      if (d > reach + 1e-9) {
        const step = Math.min(speed, d - reach);
        zombies.push({ ...z, ...walk({ x: z.x + ((at.x - z.x) / d) * step, y: z.y + ((at.y - z.y) / d) * step }, at), mood: 'approach', strikesAt: 0 });
      } else if (z.mood !== 'attack') {
        zombies.push({ ...z, mood: 'attack', strikesAt: tier.razes ? state.tick + tier.strikeEvery : 0 });
      } else if (tier.razes && state.tick >= z.strikesAt) {
        razed.set(work.id, (razed.get(work.id) ?? 0) + 1);
        zombies.push({ ...z, strikesAt: state.tick + tier.strikeEvery });
      } else {
        zombies.push(z);
      }
      continue;
    }

    const hq = noticedHq(z, state.hqs, tier.notice);
    const general = noticedGeneral(z, seen(state.generals), tier.notice);
    // Of a headquarters and a general in sight, it goes for whichever is nearer (the headquarters measured to its walls).
    const prey = general && (!hq || Math.hypot(general.x - z.x, general.y - z.y) < Math.hypot(hq.x - z.x, hq.y - z.y) - HQ_RADIUS) ? general : null;
    const target = prey ?? hq;
    const builder = building ? noticedBuilder(z, seen(state.defenders), tier.notice, feared) : null;
    if (builder && (!target || Math.hypot(builder.x - z.x, builder.y - z.y) < Math.hypot(target.x - z.x, target.y - z.y) - (prey ? 0 : HQ_RADIUS))) {
      // A builder or an archer in sight, nearer than any general or headquarters: up to it, then a blow every interval.
      // A builder walks while it works, so the zombie keeps up with it as it winds up and strikes; only one that gets out of reach must be caught again.
      const reach = tier.radius + DEFENDER_RADIUS;
      const d = Math.hypot(builder.x - z.x, builder.y - z.y);
      const at = d > reach + 1e-9 ? walk({ x: z.x + ((builder.x - z.x) / d) * Math.min(speed, d - reach), y: z.y + ((builder.y - z.y) / d) * Math.min(speed, d - reach) }, builder) : here;
      if (Math.hypot(builder.x - at.x, builder.y - at.y) > reach + 1e-9) {
        zombies.push({ ...z, ...at, mood: 'approach', strikesAt: 0 });
      } else if (z.mood !== 'attack') {
        zombies.push({ ...z, ...at, mood: 'attack', strikesAt: state.tick + tier.strikeEvery });
      } else if (state.tick >= z.strikesAt) {
        hurt.set(builder.id, (hurt.get(builder.id) ?? 0) + 1);
        zombies.push({ ...z, ...at, strikesAt: state.tick + tier.strikeEvery });
      } else {
        zombies.push({ ...z, ...at });
      }
      continue;
    }
    if (target) {
      // A target in sight: walk up to it, then hit it. A general is grabbed sooner than a wall is dented.
      const reach = prey ? GENERAL.reach : HQ_RADIUS + tier.radius;
      const wait = prey ? tier.grabAfter : tier.strikeEvery;
      const d = Math.hypot(target.x - z.x, target.y - z.y);
      if (d > reach + 1e-9) {
        const step = Math.min(speed, d - reach);
        // To a headquarters, by the way round the walls while any stands; to a general, straight.
        const at = ways && !prey ? follow(target as HqState, reach) : walk({ x: z.x + ((target.x - z.x) / d) * step, y: z.y + ((target.y - z.y) / d) * step }, target);
        zombies.push({ ...z, ...at, mood: 'approach', strikesAt: 0 });
      } else if (z.mood !== 'attack') {
        zombies.push({ ...z, mood: 'attack', strikesAt: state.tick + wait });
      } else if (state.tick >= z.strikesAt) {
        if (prey) caught.add(prey.seat);
        else damage.set(target.seat, (damage.get(target.seat) ?? 0) + 1);
        zombies.push({ ...z, strikesAt: state.tick + wait });
      } else {
        zombies.push(z);
      }
      continue;
    }

    const scent = !state.hungerOff && state.tick - z.born >= HUNGER ? nearestHq(z, state.hqs) : null;
    if (scent) {
      // Hungry, with nothing in sight: it marches on the nearest headquarters until it notices something.
      const d = Math.hypot(scent.x - z.x, scent.y - z.y);
      const step = Math.min(speed, d);
      const at = ways ? follow(scent, 0) : walk({ x: z.x + ((scent.x - z.x) / d) * step, y: z.y + ((scent.y - z.y) / d) * step }, scent);
      zombies.push({ ...z, ...at, mood: 'hunt', strikesAt: 0 });
      continue;
    }

    if (z.mood !== 'wander' || state.tick >= z.legEnds) {
      // Back from something else it has lost its way, and takes any heading; at the end of a leg it turns from the one it had.
      const from = z.mood === 'wander' || state.aimless ? z : { ...z, dx: 0, dy: 0 };
      const leg = newLeg({ ...from, mood: 'wander', strikesAt: 0 }, state.tick, wander, state.aimless);
      z = leg.zombie;
      wander = leg.next;
    }
    const x = z.x + z.dx * speed;
    const y = z.y + z.dy * speed;
    const c = inField({ x, y });
    // At the edge of the field, at a wall, or (a stalker) at a death site the leg is over: it stops, and on its next tick takes
    // a heading that owes nothing to the one that brought it there (in a battle with aimless wandering it keeps the heading it will not use again).
    const stopped = state.aimless ? {} : { dx: 0, dy: 0 };
    const wall = walls.length ? wallStopping(z, c, walls) : null;
    // A wanderer that happens on the foot of a ladder wanders over the wall.
    if ((wall && !atLadder(z, wall, ladders)) || (dread.length && graveStopping(z, c, dread))) zombies.push({ ...z, ...stopped, legEnds: state.tick });
    else if (c.x !== x || c.y !== y) zombies.push({ ...z, ...stopped, x: c.x, y: c.y, legEnds: state.tick });
    else zombies.push({ ...z, x: c.x, y: c.y });
  }

  let { emerged, nextEmergence, wave, waves, level, extra, met, waveLeft, waveSize: size, waveBegan } = state;
  if (state.tick === nextEmergence) {
    // The lull is over: the next wave begins, sized for the seats that are taken now.
    if (waveLeft === 0) {
      // On the climb, the level just played is played again with a kind that answers what has been built; the battle is that much longer.
      const again = repeatDue(state);
      if (again) {
        extra = again;
        met = [...met, again];
        waves += 1;
      } else {
        level += 1;
        extra = null;
      }
      wave += 1;
      waveBegan = state.tick;
      size = waveSize(waveOut({ tiered: state.tiered, level, extra }), state.hqs.length);
      waveLeft = size;
    }
    const out = waveOut({ tiered: state.tiered, level, extra });
    const kind = kindOf(out, size - waveLeft);
    emerged += 1;
    waveLeft -= 1;
    const fresh: ZombieState = { id: `z${emerged}`, kind, born: state.tick, x: HOLE.x, y: HOLE.y, dx: 0, dy: 0, legEnds: 0, mood: 'wander', health: TIERS[kind].health, strikesAt: 0, heldUntil: 0 };
    const leg = newLeg(fresh, state.tick, wander, state.aimless);
    zombies.push(leg.zombie);
    wander = leg.next;
    nextEmergence = waveLeft > 0 ? state.tick + waveEvery(out, size) : wave < waves ? state.tick + LULL : 0;
  }

  const hqs = damage.size ? state.hqs.map((h) => ({ ...h, health: Math.max(0, h.health - (damage.get(h.seat) ?? 0)) })) : state.hqs;
  // The team stands or falls together: one headquarters lost is the battle lost.
  // And it wins when the last wave is out of the hole and not one zombie is left standing.
  const cleared = waves > 0 && wave === waves && waveLeft === 0 && zombies.length === 0;
  const phase = hqs.some((h) => h.health <= 0) ? 'lost' : cleared ? 'won' : state.phase;

  // A general who is caught is carried back to their headquarters and is out of action for a while.
  const generals = caught.size
    ? state.generals.map((g) => {
        if (!caught.has(g.seat)) return g;
        const home = generalStart(parseSeatId(g.seat)!.edge, state.hqs.find((h) => h.seat === g.seat)!);
        return { ...g, x: home.x, y: home.y, tx: home.x, ty: home.y, strikesAt: 0, outUntil: state.tick + GENERAL.outFor };
      })
    : state.generals;

  // A defender struck down is gone for good.
  const defenders = hurt.size ? state.defenders.map((d) => (hurt.has(d.id) ? { ...d, health: d.health - hurt.get(d.id)! } : d)).filter((d) => d.health > 0) : state.defenders;
  // A work undone is gone: a ditch filled in leaves nothing behind, a wall broken down leaves its rubble for a while.
  const struck = razed.size ? state.works.map((w) => (razed.has(w.id) ? { ...w, health: w.health - razed.get(w.id)! } : w)) : state.works;
  const left = razed.size ? struck.filter((w) => w.health > 0) : state.works;
  // Of the stretch a builder was at work on when it was struck down, a ditch stays as far as it was dug and a wall goes.
  const works = defenders.length < state.defenders.length ? withoutBuilders(left, defenders, state.tick) : left;
  const broken = struck.filter((w) => w.health <= 0 && w.kind === 'wall');
  const rubble = broken.length ? [...state.rubble, ...broken.map((w) => ({ id: w.id, seat: w.seat, ax: w.ax, ay: w.ay, bx: w.bx, by: w.by, at: state.tick }))] : state.rubble;

  return { ...state, phase, hqs, generals, defenders, works, rubble, zombies, graves, emerged, nextEmergence, wave, waves, level, extra, met, waveLeft, waveSize: size, waveBegan, bought: state.pricesFall && wave !== state.wave ? {} : state.bought, rng: { ...state.rng, wander } };
}
