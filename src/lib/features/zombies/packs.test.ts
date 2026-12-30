import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce } from '$lib/game/reduce';
import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { battle, created, resetSequence } from '$lib/game/test-fixtures';
import { HEALTH } from '$features/defenders/rules';
import { COURAGE, fearRange, inPack, packsOf, RUNNER, SHAMBLER, STALKER } from './sim';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
/** A defender that stands where he is put: an archer never leaves his post, and this one has no arrows. These are battles with feared archers, so that he is a fighter like the others. */
const defender = (kind: DefenderState['kind'], x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind, px: x, py: y, x, y, strikesAt: 0, quarry: null, health: HEALTH[kind], supply: 99, ...extra
});
const unarmed = (x: number, y: number, extra: Partial<DefenderState> = {}) => defender('archer', x, y, { strikesAt: 99999, quarry: 'nobody', ...extra });
/** A battle with the hole silenced and only the given units on the field. */
const field = (zombies: ZombieState[], defenders: DefenderState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  fearedArchers: true,
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  defenders,
  ...extra
});
const moods = (s: GameState) => s.zombies.map((z) => z.mood);

describe('a pack', () => {
  it('is three zombies or more within 80 units of one another', () => {
    expect(COURAGE).toMatchObject({ pack: 3, range: 80 });
    const a = zombie('a', 400, 300);
    expect(inPack(a, [a], 0)).toBe(false);
    expect(inPack(a, [a, zombie('b', 480, 300)], 0)).toBe(false);
    expect(inPack(a, [a, zombie('b', 480, 300), zombie('c', 400, 380)], 0)).toBe(true);
    expect(inPack(a, [a, zombie('b', 480, 300), zombie('c', 400, 381)], 0)).toBe(false);
  });
  it('is counted about each zombie by itself: the one at the end of a line may have no pack where the one in the middle has', () => {
    const line = [zombie('a', 400, 300), zombie('b', 470, 300), zombie('c', 540, 300)];
    expect(line.map((z) => inPack(z, line, 0))).toEqual([false, true, false]);
  });
  it('does not count a zombie caught in a net', () => {
    const a = zombie('a', 400, 300);
    const all = [a, zombie('b', 420, 300), zombie('c', 400, 320, { heldUntil: 50 })];
    expect(inPack(a, all, 49)).toBe(false);
    expect(inPack(a, all, 50)).toBe(true);
  });
});

describe('a zombie by itself', () => {
  it('runs from a fighter within two thirds of its notice range: 60 units for a shambler, 93 for a runner, 107 for a stalker', () => {
    expect([SHAMBLER, RUNNER, STALKER].map(fearRange)).toEqual([60, 93, 107]);
    expect(moods(advanceTo(field([zombie('a', 360, 300)], [unarmed(300, 300)]), 1))).toEqual(['flee']);
    expect(moods(advanceTo(field([zombie('a', 393, 300, { kind: 'runner' })], [unarmed(300, 300)]), 1))).toEqual(['flee']);
  });
  it('lets one be that is further off, though it notices him: it wanders on', () => {
    const s = advanceTo(field([zombie('a', 361, 300)], [unarmed(300, 300)]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'wander', y: 300 });
    expect(s.zombies[0].x).toBeCloseTo(362.2, 9);
    expect(moods(advanceTo(field([zombie('a', 394, 300, { kind: 'runner' })], [unarmed(300, 300)]), 1))).toEqual(['wander']);
  });
  it('still runs with one other beside it: two are no pack', () => {
    expect(moods(advanceTo(field([zombie('a', 350, 300), zombie('b', 350, 320)], [unarmed(300, 300)]), 1))).toEqual(['flee', 'flee']);
  });
});

describe('zombies in a pack', () => {
  const three = (extra: Partial<ZombieState> = {}) => [zombie('a', 380, 300, extra), zombie('b', 380, 330, extra), zombie('c', 380, 270, extra)];

  it('go for the fighter they would have run from, anywhere in their notice range', () => {
    const s = advanceTo(field(three(), [unarmed(300, 300)]), 1);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    expect(s.zombies[0].x).toBeCloseTo(378.8, 9);
    // Beyond the 90 units a shambler notices at, he is nothing to them.
    expect(moods(advanceTo(field(three(), [unarmed(280, 300)]), 1))).toEqual(['wander', 'wander', 'wander']);
  });
  it('walk up to him and strike 20 ticks after getting there, then every 20 ticks, as a brute does', () => {
    // 28 units is a shambler's body and his.
    let s = field([zombie('a', 329, 300), zombie('b', 300, 329), zombie('c', 271, 300)], [unarmed(300, 300)]);
    s = advanceTo(s, 1);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    s = advanceTo(s, 2);
    expect(s.zombies.map((z) => [z.mood, z.strikesAt])).toEqual([['attack', 22], ['attack', 22], ['attack', 22]]);
    expect(advanceTo(s, 21).defenders[0].health).toBe(2);
    // Three blows land on the same tick, and an archer can take two.
    expect(advanceTo(s, 22).defenders).toEqual([]);
  });
  it('bring a sentry down between them, though he fights back: four blows', () => {
    const s = field([zombie('a', 328, 300, { health: 99 }), zombie('b', 300, 328, { health: 99 }), zombie('c', 272, 300, { health: 99 })], [defender('sentry', 300, 300)]);
    expect(advanceTo(s, 20).defenders[0].health).toBe(4);
    expect(advanceTo(s, 60).defenders).toEqual([]);
  });
  it('lose heart when their numbers fall: with one of three struck down, the two left run', () => {
    let s = advanceTo(field(three(), [unarmed(300, 300)]), 30);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    s = advanceTo({ ...s, zombies: s.zombies.slice(0, 2) }, 31);
    expect(moods(s)).toEqual(['flee', 'flee']);
  });
  it('go for a fighter before a headquarters, a general or a builder', () => {
    const s0 = battle();
    const s = advanceTo(field([zombie('a', 223, 640), zombie('b', 243, 640), zombie('c', 203, 640)], [unarmed(223, 590)], { hqs: s0.hqs, generals: s0.generals }), 1);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    expect(s.zombies[0].y).toBeCloseTo(638.8, 9);
  });
  it('do not go for a builder as a fighter, nor run from him', () => {
    const digger = defender('ditcher', 300, 300, { sx: 300, sy: 300, turned: 0, lap: 0, doing: 'walk' });
    expect(inPack(three()[0], three(), 0)).toBe(true);
    expect(advanceTo(field(three(), [digger]), 1).zombies.every((z) => z.mood === 'approach')).toBe(true);
  });
  it('do not go for a fighter a wall hides, and do not run from him either unless he is close', () => {
    const wall = { id: 'w1', seat: 'bottom-1' as const, kind: 'wall' as const, ax: 340, ay: 100, bx: 340, by: 500, startedAt: 0, doneAt: 0, health: 5 };
    expect(moods(advanceTo(field(three(), [unarmed(300, 300)], { works: [wall] }), 1))).toEqual(['wander', 'wander', 'wander']);
  });
  it('made of diggers, breakers or ladder zombies go for a fighter before the work they would undo', () => {
    const ditch = { id: 'w1', seat: 'bottom-1' as const, kind: 'ditch' as const, ax: 420, ay: 200, bx: 420, by: 400, startedAt: 0, doneAt: 0, health: 3 };
    const s = advanceTo(field(three({ kind: 'digger' }), [unarmed(300, 300)], { works: [ditch] }), 1);
    expect(s.zombies.every((z) => z.mood === 'approach' && z.x < 380)).toBe(true);
  });
});

describe('a pack that moves together', () => {
  /** Three in a line, 70 units apart: each end has only the middle one within 80. */
  const line = (extra: Partial<ZombieState> = {}) => [zombie('a', 380, 300, extra), zombie('b', 450, 300, extra), zombie('c', 520, 300, extra)];
  const second = (x: number, y: number) => unarmed(x, y, { id: 'd2' });

  it('is every zombie joined to the others through zombies within 80 units: a line is one pack', () => {
    expect(packsOf(line(), 0)).toEqual([0, 0, 0]);
    expect(packsOf([zombie('a', 380, 300), zombie('b', 450, 300), zombie('c', 531, 300)], 0)).toEqual([-1, -1, -1]);
    expect(packsOf([zombie('a', 380, 300), zombie('b', 450, 300)], 0)).toEqual([-1, -1]);
  });
  it('is named by the first of its zombies, and two packs out of reach of each other are two', () => {
    const far = [zombie('d', 660, 300), zombie('e', 670, 300), zombie('f', 680, 300)];
    expect(packsOf([zombie('x', 100, 100), ...line(), ...far], 0)).toEqual([-1, 1, 1, 1, 4, 4, 4]);
    // One between them, within 80 of each, makes them one.
    expect(packsOf([...line(), ...far, zombie('g', 590, 300)], 0)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });
  it('does not count a zombie caught in a net, nor is it joined through one', () => {
    const held = [zombie('a', 380, 300), zombie('b', 450, 300, { heldUntil: 50 }), zombie('c', 520, 300), zombie('d', 590, 300)];
    expect(packsOf(held, 49)).toEqual([-1, -1, -1, -1]);
    expect(packsOf(held, 50)).toEqual([0, 0, 0, 0]);
  });
  it('goes for the fighter one of its zombies notices, all of it: those that do not notice him too', () => {
    // Only the nearest is within a shambler's 90 units of him; the furthest is 220 off.
    const s = advanceTo(field(line(), [unarmed(300, 300)]), 1);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    expect(s.zombies.map((z) => z.x)).toEqual([378.8, 448.8, 518.8]);
  });
  it('comes on to him and strikes him, the last of it too', () => {
    let s = field(line({ health: 99 }), [defender('sentry', 300, 300, { strikesAt: 99999, quarry: 'nobody', px: 300, py: 300 })]);
    s = advanceTo(s, 400);
    expect(s.defenders).toEqual([]);
  });
  it('has no zombie that is afraid, not the one at the end of the line with a fighter at its side', () => {
    // 50 units from the first, well within the 60 it would run from him at by itself.
    expect(moods(advanceTo(field(line(), [unarmed(330, 300)]), 1))).toEqual(['approach', 'approach', 'approach']);
    expect(moods(advanceTo(field(line().slice(0, 2), [unarmed(330, 300)]), 1))).toEqual(['flee', 'wander']);
  });
  it('goes for one fighter: of two it notices, the one nearest to any of its zombies', () => {
    // The first is 80 from one fighter, the last 70 from the other: the whole pack goes for that one, the first walking away from the fighter it notices.
    const s = advanceTo(field(line(), [unarmed(300, 300), second(590, 300)]), 1);
    expect(moods(s)).toEqual(['approach', 'approach', 'approach']);
    expect(s.zombies.map((z) => z.x)).toEqual([381.2, 451.2, 521.2]);
  });
  it('takes a brute with it: he goes for the pack\'s fighter, not the one nearest to himself', () => {
    const pack = [zombie('a', 380, 300, { kind: 'brute', health: 10 }), zombie('b', 450, 300), zombie('c', 520, 300)];
    const s = advanceTo(field(pack, [unarmed(300, 300), second(590, 300)]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', x: 381.3 });
  });
  it('does not go for a fighter none of its zombies sees: a wall hides him from them all', () => {
    const wall = { id: 'w1', seat: 'bottom-1' as const, kind: 'wall' as const, ax: 340, ay: 100, bx: 340, by: 500, startedAt: 0, doneAt: 0, health: 5 };
    expect(moods(advanceTo(field(line(), [unarmed(300, 300)], { works: [wall] }), 1))).toEqual(['wander', 'wander', 'wander']);
  });
  it('loses the zombie that falls more than 80 units behind: it is by itself again', () => {
    const s = advanceTo(field([zombie('a', 380, 300), zombie('b', 450, 300), zombie('c', 531, 300)], [unarmed(330, 300)]), 1);
    expect(moods(s)).toEqual(['flee', 'wander', 'wander']);
  });
});

describe('a battle with loose packs', () => {
  const loose = (zombies: ZombieState[], defenders: DefenderState[]) => ({ ...battle(1234, ['bottom-1'], { packs: 'loose', archers: 'feared' }), nextEmergence: Infinity, generals: [], hqs: [], zombies, defenders });
  const line = () => [zombie('a', 380, 300), zombie('b', 450, 300), zombie('c', 520, 300)];

  it('is asked for when the game is created, and for nothing else', () => {
    expect(battle().loosePacks).toBe(false);
    expect(loose([], []).loosePacks).toBe(true);
    expect(reduce([created('ABCDE', undefined, { packs: 'tight' })]).diagnostics).toHaveLength(1);
  });
  it('has zombies that each count their own company and go for the fighter they notice themselves, as before packs moved together', () => {
    // The ends of the line have one zombie within 80 units each: no pack. The first lets a fighter 80 units off be, and runs from one at 50.
    expect(moods(advanceTo(loose(line(), [unarmed(300, 300)]), 1))).toEqual(['wander', 'wander', 'wander']);
    expect(moods(advanceTo(loose(line(), [unarmed(330, 300)]), 1))).toEqual(['flee', 'wander', 'wander']);
    // Three about one another are a pack, and those that notice him go for him.
    const three = [zombie('a', 380, 300), zombie('b', 380, 330), zombie('c', 380, 270)];
    expect(moods(advanceTo(loose(three, [unarmed(300, 300)]), 1))).toEqual(['approach', 'approach', 'approach']);
  });
});

describe('a battle without courage', () => {
  const timid = () => ({ ...battle(1234, ['bottom-1'], { courage: 'off', archers: 'feared' }), nextEmergence: Infinity, generals: [], hqs: [] });

  it('is asked for when the game is created, and for nothing else', () => {
    expect(battle().timid).toBe(false);
    expect(timid().timid).toBe(true);
    expect(reduce([created('ABCDE', undefined, { courage: 'on' })]).diagnostics).toHaveLength(1);
  });
  it('has zombies that run from every fighter in their notice range, in a pack or not', () => {
    const pack = [zombie('a', 380, 300), zombie('b', 380, 330), zombie('c', 380, 270)];
    expect(moods(advanceTo({ ...timid(), zombies: pack, defenders: [unarmed(300, 300)] }, 1))).toEqual(['flee', 'flee', 'flee']);
    expect(moods(advanceTo({ ...timid(), zombies: [zombie('a', 390, 300)], defenders: [unarmed(300, 300)] }, 1))).toEqual(['flee']);
  });
});
