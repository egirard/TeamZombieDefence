import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { archerTarget, guardTarget, netTarget, quarryOf } from './sim';
import { NETTER } from './rules';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, strikesAt: 0, heldUntil: 0, ...extra
});
const swordsman = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind: 'swordsman', px: x, py: y, x, y, strikesAt: 0, quarry: null, ...extra
});
/** A battle with the hole silenced and the given units placed by hand, far from the bottom headquarters. */
const field = (zombies: ZombieState[], defenders: DefenderState[], seats = ['bottom-1']): GameState => ({
  ...battle(1234, seats),
  nextEmergence: Infinity,
  zombies,
  defenders
});

describe('guardTarget', () => {
  it('is the zombie nearest the swordsman among those within 150 units of his post', () => {
    const d = swordsman(300, 300, { x: 400, y: 300 });
    expect(guardTarget(d, [zombie('far', 451, 300), zombie('a', 200, 300), zombie('b', 440, 300)])?.id).toBe('b');
  });
  it('is nobody when the circle is clear', () => {
    expect(guardTarget(swordsman(300, 300), [zombie('far', 451, 300)])).toBeNull();
  });
});

describe('quarryOf', () => {
  it('keeps the zombie he is after while it is within 220 units of his post, even when another is nearer', () => {
    const d = swordsman(300, 300, { quarry: 'a' });
    expect(quarryOf(d, [zombie('a', 520, 300), zombie('b', 310, 300)])?.id).toBe('a');
  });
  it('gives it up beyond that and takes the nearest in his circle, if any', () => {
    const d = swordsman(300, 300, { quarry: 'a' });
    expect(quarryOf(d, [zombie('a', 521, 300), zombie('b', 310, 300)])?.id).toBe('b');
    expect(quarryOf(d, [zombie('a', 521, 300)])).toBeNull();
  });
});

describe('a swordsman', () => {
  it('stands at his post while his circle is clear', () => {
    const s = advanceTo(field([zombie('z', 300, 100)], [swordsman(300, 300)]), 30);
    expect(s.defenders[0]).toMatchObject({ x: 300, y: 300, quarry: null });
  });
  it('runs 2.5 units a tick at a zombie in his circle', () => {
    const s = advanceTo(field([zombie('z', 300, 180, { dx: 0, dy: 0 })], [swordsman(300, 300)]), 1);
    expect(s.defenders[0]).toMatchObject({ x: 300, quarry: 'z' });
    expect(s.defenders[0].y).toBeCloseTo(297.5, 9);
  });
  it('stops 25 units short, strikes 5 ticks after getting there and again 5 later, and the zombie is gone', () => {
    // The zombie is pinned against the top edge so it cannot run.
    let s = field([zombie('z', 300, 12)], [swordsman(300, 60)]);
    s = advanceTo(s, 10);
    expect(s.defenders[0].y).toBeCloseTo(37, 6);
    expect(s.defenders[0].strikesAt).toBe(15);
    expect(advanceTo(s, 14).zombies[0].health).toBe(2);
    expect(advanceTo(s, 15).zombies[0].health).toBe(1);
    expect(advanceTo(s, 19).zombies).toHaveLength(1);
    s = advanceTo(s, 20);
    expect(s.zombies).toEqual([]);
    expect(s.defeated).toBe(1);
  });
  it('walks back to his post when there is nothing left to chase', () => {
    let s = advanceTo(field([zombie('z', 300, 12)], [swordsman(300, 60)]), 20);
    expect(s.defenders[0].y).toBeLessThan(60);
    s = advanceTo(s, 40);
    expect(s.defenders[0]).toMatchObject({ x: 300, y: 60, quarry: null, strikesAt: 0 });
  });
});

describe('bounty', () => {
  it('pays 2 coins for a shambler into every purse', () => {
    const s = advanceTo(field([zombie('z', 300, 12)], [swordsman(300, 60)], ['bottom-1', 'right-1']), 20);
    expect(s.purses).toEqual({ 'bottom-1': 12, 'right-1': 12 });
  });
});

describe('a shambler that notices a swordsman', () => {
  it('runs straight away from him at its own speed', () => {
    const s = advanceTo(field([zombie('z', 390, 300)], [swordsman(300, 300)]), 1);
    expect(s.zombies[0].mood).toBe('flee');
    expect(s.zombies[0].x).toBeCloseTo(391.2, 9);
    expect(s.zombies[0].y).toBeCloseTo(300, 9);
  });
  it('does not notice one more than 90 units away', () => {
    const s = advanceTo(field([zombie('z', 300, 100, { dx: 0, dy: -1 })], [swordsman(300, 300, { px: 900, py: 800 })]), 1);
    expect(s.zombies[0].mood).toBe('wander');
  });
  it('flees even when a headquarters is in sight', () => {
    const s = advanceTo(field([zombie('z', 223, 640)], [swordsman(223, 600)]), 1);
    expect(s.zombies[0].mood).toBe('flee');
    expect(s.zombies[0].y).toBeGreaterThan(640);
  });
  it('goes back to wandering on a new heading once he is out of sight', () => {
    // The swordsman's post is far away on the other side, so he walks off and the zombie is left alone.
    let s = field([zombie('z', 380, 300)], [swordsman(300, 300, { px: 30, py: 300 })]);
    s = advanceTo(s, 1);
    expect(s.zombies[0].mood).toBe('flee');
    s = advanceTo(s, 60);
    expect(s.zombies[0].mood).toBe('wander');
    expect(s.zombies[0].legEnds).toBeLessThan(99999);
  });
});

describe('the seeded battle with one swordsman in front of the headquarters', () => {
  it('still stands at tick 2250 of a one-wave battle, where the undefended one had fallen at 2239', () => {
    let s = battle(1234, ['bottom-1'], { waves: 1 });
    s = { ...s, defenders: [swordsman(223, 660)], purses: { 'bottom-1': 5 } };
    s = advanceTo(s, 2250);
    expect(s).toMatchObject({ phase: 'playing', defeated: 3, purses: { 'bottom-1': 11 } });
    expect(s.hqs[0].health).toBe(20);
  });
});

describe('an archer', () => {
  const archer = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => swordsman(x, y, { kind: 'archer', ...extra });
  const still = (id: string, x: number, y: number) => zombie(id, x, y, { dx: 0, dy: 0 });

  it('aims at the nearest zombie within 180 units of his post, and keeps to the one he is aiming at', () => {
    expect(archerTarget(archer(300, 300), [still('far', 481, 300), still('a', 300, 480), still('b', 400, 300)])?.id).toBe('b');
    expect(archerTarget(archer(300, 300, { quarry: 'a' }), [still('a', 300, 480), still('b', 400, 300)])?.id).toBe('a');
    expect(archerTarget(archer(300, 300, { quarry: 'far' }), [still('far', 481, 300)])).toBeNull();
  });
  it('looses his first arrow 15 ticks after a zombie comes into range and another 15 later, and never leaves his post', () => {
    let s = advanceTo(field([still('z', 300, 150)], [archer(300, 300)]), 1);
    expect(s.defenders[0]).toMatchObject({ quarry: 'z', strikesAt: 16, x: 300, y: 300 });
    expect(advanceTo(s, 15).zombies[0].health).toBe(2);
    expect(advanceTo(s, 16).zombies[0].health).toBe(1);
    s = advanceTo(s, 31);
    expect(s.zombies).toEqual([]);
    expect(s.defeated).toBe(1);
    expect(s.purses['bottom-1']).toBe(12);
    expect(advanceTo(s, 32).defenders[0]).toMatchObject({ x: 300, y: 300, quarry: null, strikesAt: 0 });
  });
  it('is run from like any defender, and shoots the zombie as it goes', () => {
    const start = field([zombie('z', 380, 300)], [archer(300, 300)]);
    expect(advanceTo(start, 5).zombies[0].mood).toBe('flee');
    const s = advanceTo(start, 16);
    expect(s.zombies[0].health).toBe(1);
    expect(s.zombies[0].x).toBeGreaterThan(380);
  });
  it('does nothing while nothing is in range', () => {
    const s = advanceTo(field([still('z', 300, 100)], [archer(300, 300)]), 40);
    expect(s.zombies[0].health).toBe(2);
    expect(s.defenders[0]).toMatchObject({ quarry: null, strikesAt: 0 });
  });
});

describe('a net-thrower', () => {
  const netter = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => swordsman(x, y, { kind: 'netter', ...extra });
  // Zombies that stand still, out of his sight (beyond 90 units) so that they do not run.
  const still = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}) => zombie(id, x, y, { dx: 0, dy: 0, ...extra });

  it('costs 6, throws 140 units, one net every 30 ticks, and a net holds for 60', () => {
    expect(NETTER).toMatchObject({ cost: 6, range: 140, throwEvery: 30, holdFor: 60 });
  });
  it('picks the nearest zombie within 140 units of his post that is not in a net, and keeps to it', () => {
    expect(netTarget(netter(300, 300), [still('far', 441, 300), still('a', 300, 430), still('b', 400, 300)], 10)?.id).toBe('b');
    expect(netTarget(netter(300, 300, { quarry: 'a' }), [still('a', 300, 430), still('b', 400, 300)], 10)?.id).toBe('a');
    expect(netTarget(netter(300, 300), [still('b', 400, 300, { heldUntil: 50 }), still('a', 300, 430)], 10)?.id).toBe('a');
    expect(netTarget(netter(300, 300), [still('b', 400, 300, { heldUntil: 50 })], 10)).toBeNull();
    expect(netTarget(netter(300, 300), [still('b', 400, 300, { heldUntil: 50 })], 50)?.id).toBe('b');
  });
  it('throws 30 ticks after picking his mark; the zombie is held where it is for 60 ticks and is not hurt', () => {
    const walker = zombie('z', 1000, 300, { dx: 0, dy: 1 });
    let s = advanceTo(field([walker], [netter(900, 300)]), 1);
    expect(s.defenders[0]).toMatchObject({ quarry: 'z', strikesAt: 31, x: 900, y: 300 });
    s = advanceTo(s, 30);
    expect(s.zombies[0].heldUntil).toBe(0);
    expect(s.zombies[0].y).toBeCloseTo(336, 9);
    s = advanceTo(s, 31);
    // Netted on tick 31, before it took that tick's step.
    expect(s.zombies[0]).toMatchObject({ heldUntil: 91, health: 2 });
    expect(s.zombies[0].y).toBeCloseTo(336, 9);
    expect(s.defenders[0]).toMatchObject({ quarry: null, strikesAt: 0 });
    s = advanceTo(s, 90);
    expect(s.zombies[0].y).toBeCloseTo(336, 9);
    s = advanceTo(s, 91);
    expect(s.zombies[0].heldUntil).toBe(0);
    expect(s.zombies[0].y).toBeCloseTo(337.2, 9);
  });
  it('nets a second zombie while the first is held', () => {
    let s = advanceTo(field([still('a', 1000, 300), still('b', 900, 420)], [netter(900, 300)]), 31);
    expect(s.zombies.map((z) => z.heldUntil)).toEqual([91, 0]);
    s = advanceTo(s, 62);
    expect(s.zombies.map((z) => z.heldUntil)).toEqual([91, 122]);
  });
  it('stops a netted zombie attacking: a headquarters is not hit while the net holds', () => {
    // Touching the bottom headquarters at (223, 750) and about to strike.
    const at = zombie('z', 223, 693, { mood: 'attack', strikesAt: 5, heldUntil: 40 });
    const s = advanceTo({ ...field([at], []), generals: [] }, 39);
    expect(s.hqs[0].health).toBe(20);
    expect(advanceTo(s, 70).hqs[0].health).toBe(19);
  });
});
