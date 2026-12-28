import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce } from '$lib/game/reduce';
import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { battle, created, resetSequence } from '$lib/game/test-fixtures';
import { HEALTH, isPrey } from '$features/defenders/rules';
import { noticedBuilder, noticedThreat } from './sim';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const defender = (kind: DefenderState['kind'], x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind, px: x, py: y, x, y, strikesAt: 0, quarry: null, health: HEALTH[kind], supply: 99, ...extra
});
/** A battle with the hole silenced and only the given units on the field. */
const field = (zombies: ZombieState[], defenders: DefenderState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  defenders,
  ...extra
});

describe('prey', () => {
  it('is the builders and the archer; where archers are feared, the builders alone', () => {
    expect((['trooper', 'sentry', 'archer', 'netter', 'flamer', 'ditcher', 'waller'] as const).filter((k) => isPrey(k))).toEqual(['archer', 'ditcher', 'waller']);
    expect((['trooper', 'sentry', 'archer', 'netter', 'flamer', 'ditcher', 'waller'] as const).filter((k) => isPrey(k, true))).toEqual(['ditcher', 'waller']);
  });
  it('is no threat to a zombie, and is what it goes for', () => {
    const archer = defender('archer', 300, 300);
    expect(noticedThreat({ x: 350, y: 300 }, [archer])).toBeNull();
    expect(noticedBuilder({ x: 350, y: 300 }, [archer])?.id).toBe('d1');
    expect(noticedBuilder({ x: 391, y: 300 }, [archer])).toBeNull();
    // Where archers are feared it is the other way about.
    expect(noticedThreat({ x: 350, y: 300 }, [archer], 90, true)?.id).toBe('d1');
    expect(noticedBuilder({ x: 350, y: 300 }, [archer], 90, true)).toBeNull();
  });
});

describe('an archer', () => {
  it('is not run from: a lone shambler that notices him walks up to him', () => {
    // 50 units off, well inside the 60 it would run from a fighter at.
    const s = advanceTo(field([zombie('z', 350, 300)], [defender('archer', 300, 300)]), 5);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(344, 9);
  });
  it('is struck from 28 units, 20 ticks after the zombie gets there and every 20 after, and falls to the second blow', () => {
    // He is given no time to shoot: his next arrow is far off.
    const start = field([zombie('z', 330, 300, { health: 9 })], [defender('archer', 300, 300, { strikesAt: 99999, quarry: 'z' })]);
    let s = advanceTo(start, 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', x: 328.8 });
    // It gets there on tick 2 and winds up at once.
    s = advanceTo(s, 2);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', x: 328, strikesAt: 22 });
    expect(advanceTo(s, 21).defenders[0].health).toBe(2);
    s = advanceTo(s, 22);
    expect(s.defenders[0].health).toBe(1);
    s = advanceTo(s, 42);
    expect(s.defenders).toEqual([]);
  });
  it('shoots a lone shambler down before it reaches him, but not two runners', () => {
    // A shambler noticing him from 90 units has 62 to walk, 52 ticks at 1.2: his first arrow flies at tick 46 and it strikes him once, at tick 72, before the second at 91.
    let s = advanceTo(field([zombie('z', 390, 300)], [defender('archer', 300, 300)]), 91);
    expect(s.zombies).toEqual([]);
    expect(s.defenders[0].health).toBe(1);
    // Two runners from 130 units reach him in 68 ticks and strike together at tick 89 and 109: he has shot one of them once.
    const runners = [zombie('a', 430, 300, { kind: 'runner' }), zombie('b', 300, 430, { kind: 'runner' })];
    s = advanceTo(field(runners, [defender('archer', 300, 300)]), 89);
    expect(s.defenders).toEqual([]);
    expect(s.zombies.map((z) => z.health).sort()).toEqual([1, 2]);
  });
  it('is gone for whichever of him, a general and a headquarters is nearest', () => {
    const s0 = battle();
    // The bottom headquarters is at (223, 750), its walls 45 units out. A shambler 60 units above its walls with an archer 50 units to its side goes for the archer...
    const near = advanceTo(field([zombie('z', 223, 645)], [defender('archer', 273, 645)], { hqs: s0.hqs }), 3);
    expect(near.zombies[0].x).toBeGreaterThan(223);
    expect(near.zombies[0].y).toBeCloseTo(645, 9);
    // ...and with him 80 units off, further than the walls, for the headquarters.
    const far = advanceTo(field([zombie('z', 223, 645)], [defender('archer', 303, 645)], { hqs: s0.hqs }), 3);
    expect(far.zombies[0].x).toBeCloseTo(223, 9);
    expect(far.zombies[0].y).toBeGreaterThan(645);
  });
  it('does not keep a zombie from running: with a sentry beside him it runs from the sentry', () => {
    const guard = defender('sentry', 300, 330, { id: 'd2', strikesAt: 0 });
    const s = advanceTo(field([zombie('z', 350, 300)], [defender('archer', 300, 300), guard]), 1);
    expect(s.zombies[0].mood).toBe('flee');
  });
  it('is no fighter to a pack or to a brute: both go for a sentry first, and for him when there is none', () => {
    const pack = [zombie('a', 400, 300), zombie('b', 400, 320), zombie('c', 400, 340)];
    // The archer is the nearer; the sentry, pinned to his post by an empty supply of time, is the one they go for.
    const sentry = defender('sentry', 400, 380, { id: 'd2', px: 400, py: 380, strikesAt: 99999, quarry: 'nobody' });
    const s = advanceTo(field(pack, [defender('archer', 350, 300, { strikesAt: 99999, quarry: 'a' }), sentry], { fearedArchers: false }), 1);
    expect(s.zombies.every((z) => z.mood === 'approach' || z.mood === 'attack')).toBe(true);
    expect(s.zombies[0].y).toBeGreaterThan(300);
    const brute = zombie('z', 400, 300, { kind: 'brute', health: 10 });
    expect(advanceTo(field([brute], [defender('archer', 350, 300, { strikesAt: 99999, quarry: 'z' })]), 1).zombies[0]).toMatchObject({ mood: 'approach', x: 398.7 });
  });
  it('is not gone for behind a standing wall', () => {
    const wall = { id: 'w1', seat: 'bottom-1' as const, kind: 'wall' as const, ax: 325, ay: 200, bx: 325, by: 400, startedAt: 0, doneAt: 0, health: 5 };
    const s = advanceTo(field([zombie('z', 350, 300, { dx: 0, dy: 1 })], [defender('archer', 300, 300, { strikesAt: 99999, quarry: 'z' })], { works: [wall] }), 3);
    expect(s.zombies[0].mood).toBe('wander');
  });
});

describe('a battle with feared archers', () => {
  it('is asked for when the game is created, and for nothing else', () => {
    expect(battle().fearedArchers).toBe(false);
    expect(battle(1234, ['bottom-1'], { archers: 'feared' }).fearedArchers).toBe(true);
    expect(reduce([created('ABCDE', undefined, { archers: 'prey' })]).diagnostics.map((d) => d.reason)).toEqual(['zombies go for archers unless archers are feared']);
  });
  it('has zombies that run from an archer as from any fighter', () => {
    const s = advanceTo(field([zombie('z', 350, 300)], [defender('archer', 300, 300)], { fearedArchers: true }), 5);
    expect(s.zombies[0].mood).toBe('flee');
    expect(s.zombies[0].x).toBeGreaterThan(350);
  });
});
