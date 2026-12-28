import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { archerTarget, guardTarget, inFlame, nearestZombie, netTarget, quarryOf } from './sim';
import { COST, DEFENDER_KINDS, FLAMER, NETTER, SUPPLY, TROOPER } from './rules';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const sentry = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind: 'sentry', px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 4, supply: 99, ...extra
});
/** A battle with the hole silenced and the given units placed by hand, far from the bottom headquarters. */
const field = (zombies: ZombieState[], defenders: DefenderState[], seats = ['bottom-1']): GameState => ({
  ...battle(1234, seats),
  nextEmergence: Infinity,
  zombies,
  defenders
});

describe('guardTarget', () => {
  it('is the zombie nearest the sentry among those within 150 units of his post', () => {
    const d = sentry(300, 300, { x: 400, y: 300 });
    expect(guardTarget(d, [zombie('far', 451, 300), zombie('a', 200, 300), zombie('b', 440, 300)])?.id).toBe('b');
  });
  it('is nobody when the circle is clear', () => {
    expect(guardTarget(sentry(300, 300), [zombie('far', 451, 300)])).toBeNull();
  });
});

describe('quarryOf', () => {
  it('keeps the zombie he is after while it is within 220 units of his post, even when another is nearer', () => {
    const d = sentry(300, 300, { quarry: 'a' });
    expect(quarryOf(d, [zombie('a', 520, 300), zombie('b', 310, 300)])?.id).toBe('a');
  });
  it('gives it up beyond that and takes the nearest in his circle, if any', () => {
    const d = sentry(300, 300, { quarry: 'a' });
    expect(quarryOf(d, [zombie('a', 521, 300), zombie('b', 310, 300)])?.id).toBe('b');
    expect(quarryOf(d, [zombie('a', 521, 300)])).toBeNull();
  });
});

const trooper = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind: 'trooper', px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 2, supply: 8, ...extra
});

describe('a trooper', () => {
  it('is the cheapest defender: 3 coins', () => {
    expect(TROOPER.cost).toBe(3);
    expect(DEFENDER_KINDS.every((kind) => kind === 'trooper' || COST[kind] > COST.trooper)).toBe(true);
  });
  it('goes for the zombie nearest to him, however far off', () => {
    expect(nearestZombie({ x: 300, y: 300 }, [zombie('far', 1500, 800), zombie('near', 900, 300)])?.id).toBe('near');
    expect(nearestZombie({ x: 300, y: 300 }, [])).toBeNull();
  });
  it('marches 2.2 units a tick at a zombie right across the field, with no post to hold him', () => {
    const s = advanceTo(field([zombie('z', 1300, 300, { dx: 0, dy: 0 })], [trooper(300, 300)]), 10);
    expect(s.defenders[0]).toMatchObject({ y: 300, quarry: 'z' });
    expect(s.defenders[0].x).toBeCloseTo(322, 6);
  });
  it('stops 25 units short, strikes 5 ticks after getting there and again 5 later, and the zombie is gone', () => {
    // The zombie is pinned against the top edge so it cannot run.
    let s = field([zombie('z', 300, 12)], [trooper(300, 59)]);
    s = advanceTo(s, 10);
    expect(s.defenders[0].y).toBeCloseTo(37, 6);
    expect(s.zombies[0].health).toBe(2);
    s = advanceTo(s, 15);
    expect(s.zombies[0].health).toBe(1);
    s = advanceTo(s, 20);
    expect(s.zombies).toEqual([]);
    expect(s.defenders[0].supply).toBe(6);
    s = advanceTo(s, 21);
    expect(s.defenders[0]).toMatchObject({ supply: 6, quarry: null, strikesAt: 0 });
  });
  it('stays where the last zombie fell: he has no post to walk back to', () => {
    let s = field([zombie('z', 300, 12)], [trooper(300, 59)]);
    s = advanceTo(s, 60);
    expect(s.zombies).toEqual([]);
    expect(s.defenders[0].y).toBeCloseTo(37, 6);
  });
  it('turns to another zombie as soon as it is the nearer', () => {
    const s = advanceTo(field([zombie('a', 900, 300, { dx: 0, dy: 0 }), zombie('b', 300, 500, { dx: 0, dy: 0 })], [trooper(300, 300)]), 1);
    expect(s.defenders[0].quarry).toBe('b');
  });
  it('leaves the field with his eighth blow', () => {
    // Four shamblers pinned in the corner: two blows each.
    const pinned = ['a', 'b', 'c', 'd'].map((id) => zombie(id, 12, 12, { dx: 0, dy: 0 }));
    let s = field(pinned, [trooper(30, 30)]);
    s = advanceTo(s, 200);
    expect(s.zombies).toEqual([]);
    expect(s.defenders).toEqual([]);
    expect(s.defeated).toBe(4);
  });
});

describe('a sentry', () => {
  it('stands at his post while his circle is clear', () => {
    const s = advanceTo(field([zombie('z', 300, 100)], [sentry(300, 300)]), 30);
    expect(s.defenders[0]).toMatchObject({ x: 300, y: 300, quarry: null });
  });
  it('runs 2.5 units a tick at a zombie in his circle', () => {
    const s = advanceTo(field([zombie('z', 300, 180, { dx: 0, dy: 0 })], [sentry(300, 300)]), 1);
    expect(s.defenders[0]).toMatchObject({ x: 300, quarry: 'z' });
    expect(s.defenders[0].y).toBeCloseTo(297.5, 9);
  });
  it('stops 25 units short, strikes 5 ticks after getting there and again 5 later, and the zombie is gone', () => {
    // The zombie is pinned against the top edge so it cannot run.
    let s = field([zombie('z', 300, 12)], [sentry(300, 60)]);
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
    let s = advanceTo(field([zombie('z', 300, 12)], [sentry(300, 60)]), 20);
    expect(s.defenders[0].y).toBeLessThan(60);
    s = advanceTo(s, 40);
    expect(s.defenders[0]).toMatchObject({ x: 300, y: 60, quarry: null, strikesAt: 0 });
  });
});

describe('bounty', () => {
  it('shares the 2 coins for a shambler between the purses', () => {
    const s = advanceTo(field([zombie('z', 300, 12)], [sentry(300, 60)], ['bottom-1', 'right-1']), 20);
    expect(s.purses).toEqual({ 'bottom-1': 11, 'right-1': 11 });
  });
});

describe('a shambler that notices a sentry', () => {
  it('runs straight away from him at its own speed', () => {
    const s = advanceTo(field([zombie('z', 350, 300)], [sentry(300, 300)]), 1);
    expect(s.zombies[0].mood).toBe('flee');
    expect(s.zombies[0].x).toBeCloseTo(351.2, 9);
    expect(s.zombies[0].y).toBeCloseTo(300, 9);
  });
  it('does not notice one more than 90 units away', () => {
    const s = advanceTo(field([zombie('z', 300, 100, { dx: 0, dy: -1 })], [sentry(300, 300, { px: 900, py: 800 })]), 1);
    expect(s.zombies[0].mood).toBe('wander');
  });
  it('flees even when a headquarters is in sight', () => {
    const s = advanceTo(field([zombie('z', 223, 640)], [sentry(223, 600)]), 1);
    expect(s.zombies[0].mood).toBe('flee');
    expect(s.zombies[0].y).toBeGreaterThan(640);
  });
  it('goes back to wandering on a new heading once he is out of sight', () => {
    // The sentry's post is far away on the other side, so he walks off and the zombie is left alone.
    let s = field([zombie('z', 350, 300)], [sentry(300, 300, { px: 30, py: 300 })]);
    s = advanceTo(s, 1);
    expect(s.zombies[0].mood).toBe('flee');
    s = advanceTo(s, 60);
    expect(s.zombies[0].mood).toBe('wander');
    expect(s.zombies[0].legEnds).toBeLessThan(99999);
  });
});

describe('the seeded battle with one sentry in front of the headquarters', () => {
  it('wins a one-wave battle at tick 1173 without a scratch, where the undefended one had fallen at 961', () => {
    let s = battle(1234, ['bottom-1'], { waves: 1 });
    s = { ...s, defenders: [sentry(223, 660)], purses: { 'bottom-1': 5 } };
    s = advanceTo(s, 2250);
    expect(s).toMatchObject({ phase: 'won', defeated: 10, purses: { 'bottom-1': 25 } });
    expect(s.tick).toBe(1173);
    expect(s.hqs[0].health).toBe(20);
  });
});

describe('an archer', () => {
  const archer = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => sentry(x, y, { kind: 'archer', ...extra });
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
    const start = field([zombie('z', 350, 300)], [archer(300, 300)]);
    expect(advanceTo(start, 5).zombies[0].mood).toBe('flee');
    const s = advanceTo(start, 16);
    expect(s.zombies[0].health).toBe(1);
    expect(s.zombies[0].x).toBeGreaterThan(350);
  });
  it('does nothing while nothing is in range', () => {
    const s = advanceTo(field([still('z', 300, 100)], [archer(300, 300)]), 40);
    expect(s.zombies[0].health).toBe(2);
    expect(s.defenders[0]).toMatchObject({ quarry: null, strikesAt: 0 });
  });
});

describe('a net-thrower', () => {
  const netter = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => sentry(x, y, { kind: 'netter', ...extra });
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

describe('a flamethrower', () => {
  const flamer = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => sentry(x, y, { kind: 'flamer', ...extra });
  // Netted for the whole test, so that they stand in the flame and do not run.
  const pinned = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}) => zombie(id, x, y, { heldUntil: 9999, ...extra });

  it('costs 12, reaches 110 units, and burns every 8 ticks in a cone 30 degrees either side', () => {
    expect(FLAMER).toMatchObject({ cost: 12, range: 110, burnEvery: 8, spread: 0.866 });
  });
  it('has in his flame the zombies within 110 units and within 30 degrees of the line to his mark', () => {
    const d = flamer(300, 300);
    const mark = { x: 380, y: 300 };
    const all = [
      zombie('mark', 380, 300),
      // 100 units out: 29 degrees off the line, then 31.
      zombie('inside', 300 + 87.5, 300 + 48.5),
      zombie('outside', 300 + 85.7, 300 - 51.5),
      zombie('behind', 250, 300),
      zombie('beyond', 411, 300),
      zombie('on-post', 300, 300)
    ];
    expect(inFlame(d, mark, all).map((z) => z.id)).toEqual(['mark', 'inside', 'on-post']);
  });
  it('turns to the nearest zombie in range and keeps to it', () => {
    expect(archerTarget(flamer(300, 300), [zombie('far', 411, 300), zombie('a', 300, 400), zombie('b', 350, 300)], FLAMER.range)?.id).toBe('b');
    expect(archerTarget(flamer(300, 300, { quarry: 'a' }), [zombie('a', 300, 400), zombie('b', 350, 300)], FLAMER.range)?.id).toBe('a');
  });
  it('burns everything in the cone 8 ticks after turning to his mark and again 8 later, and never leaves his post', () => {
    // The mark and one beside it in the cone have 3 health; one behind him is not touched.
    const zs = [pinned('mark', 980, 300, { health: 3 }), pinned('beside', 990, 320, { health: 3 }), pinned('behind', 840, 300, { health: 3 })];
    let s = advanceTo(field(zs, [flamer(900, 300)]), 1);
    expect(s.defenders[0]).toMatchObject({ quarry: 'behind', strikesAt: 9 });
    // He turned to the nearest: the one behind. Start again with it out of range.
    zs[2] = pinned('behind', 780, 300, { health: 3 });
    s = advanceTo(field(zs, [flamer(900, 300)]), 8);
    expect(s.zombies.map((z) => z.health)).toEqual([3, 3, 3]);
    s = advanceTo(s, 9);
    expect(s.zombies.map((z) => z.health)).toEqual([2, 2, 3]);
    expect(s.defenders[0]).toMatchObject({ quarry: 'mark', strikesAt: 17, x: 900, y: 300 });
    s = advanceTo(s, 25);
    expect(s.zombies.map((z) => z.id)).toEqual(['behind']);
    expect(s.defeated).toBe(2);
    expect(s.purses['bottom-1']).toBe(14);
    expect(advanceTo(s, 26).defenders[0]).toMatchObject({ quarry: null, strikesAt: 0 });
  });
  it('catches a shambler that walks into his range before it has run out again', () => {
    // It notices him at 90 units and turns to run; by then it is 20 units inside his flame.
    const walker = zombie('z', 1012, 300, { dx: -1, dy: 0 });
    const s = advanceTo(field([walker], [flamer(900, 300)]), 40);
    expect(s.zombies).toEqual([]);
    expect(s.defeated).toBe(1);
  });
});

describe('supply', () => {
  const still = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}) => zombie(id, x, y, { dx: 0, dy: 0, ...extra });

  it('is 8 blows for a trooper, 24 for a sentry, 20 arrows for an archer, 8 nets for a net-thrower, 30 bursts for a flamethrower and 12 stretches for a ditch digger', () => {
    expect(SUPPLY).toEqual({ trooper: 8, sentry: 24, archer: 20, netter: 8, flamer: 30, ditcher: 12, waller: 12 });
  });
  it('goes down by one with every blow of a sentry, and not while he only runs', () => {
    // The zombie is pinned against the top edge so it cannot run: the blows land at ticks 15 and 20.
    let s = advanceTo(field([zombie('z', 300, 12)], [sentry(300, 60, { supply: 24 })]), 14);
    expect(s.defenders[0].supply).toBe(24);
    s = advanceTo(s, 15);
    expect(s.defenders[0].supply).toBe(23);
    expect(advanceTo(s, 20).defenders[0].supply).toBe(22);
  });
  it('sends a sentry from the field with his last blow, which still lands', () => {
    let s = advanceTo(field([zombie('z', 300, 12)], [sentry(300, 60, { supply: 1 })]), 14);
    expect(s.defenders).toHaveLength(1);
    s = advanceTo(s, 15);
    expect(s.defenders).toEqual([]);
    expect(s.zombies[0].health).toBe(1);
  });
  it('goes down by one with every arrow, and the archer leaves when the quiver is empty', () => {
    let s = advanceTo(field([still('z', 300, 150, { health: 9 })], [sentry(300, 300, { kind: 'archer', supply: 2 })]), 16);
    expect(s.defenders[0].supply).toBe(1);
    s = advanceTo(s, 31);
    expect(s.defenders).toEqual([]);
    expect(s.zombies[0].health).toBe(7);
  });
  it('goes down by one with every net thrown, and the last one still holds its zombie', () => {
    const s = advanceTo(field([still('z', 300, 420)], [sentry(300, 300, { kind: 'netter', supply: 1 })]), 31);
    expect(s.defenders).toEqual([]);
    expect(s.zombies[0].heldUntil).toBe(91);
  });
  it('goes down by one with every burst of a flamethrower, however many it burns', () => {
    const zs = [still('a', 980, 300, { health: 9 }), still('b', 990, 320, { health: 9 })];
    let s = advanceTo(field(zs, [sentry(900, 300, { kind: 'flamer', supply: 2 })]), 9);
    expect(s.defenders[0].supply).toBe(1);
    expect(s.zombies.map((z) => z.health)).toEqual([8, 8]);
    s = advanceTo(s, 17);
    expect(s.defenders).toEqual([]);
    expect(s.zombies.map((z) => z.health)).toEqual([7, 7]);
  });
});

describe('improvements the table has bought', () => {
  const still = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}) => zombie(id, x, y, { dx: 0, dy: 0, ...extra });
  const with_ = (research: string[], zombies: ZombieState[], defenders: DefenderState[]): GameState => ({ ...field(zombies, defenders), research });

  it('sharp blades: a sentry cuts a shambler down with one blow where it took two', () => {
    // Pinned against the top edge so it cannot run; the first blow lands at tick 15.
    expect(advanceTo(with_([], [zombie('z', 300, 12)], [sentry(300, 60)]), 15).zombies[0].health).toBe(1);
    const s = advanceTo(with_(['sentry-blades'], [zombie('z', 300, 12)], [sentry(300, 60)]), 15);
    expect(s.zombies).toEqual([]);
    expect(s.defenders[0].supply).toBe(98);
  });
  it('longbows: an archer aims at a zombie 240 units off, which he could not at 180', () => {
    const far = [still('z', 300, 70)];
    expect(advanceTo(with_([], far, [sentry(300, 300, { kind: 'archer' })]), 1).defenders[0].quarry).toBeNull();
    expect(advanceTo(with_(['archer-longbows'], far, [sentry(300, 300, { kind: 'archer' })]), 1).defenders[0]).toMatchObject({ quarry: 'z', strikesAt: 16 });
  });
  it('quick draw: an archer looses every 10 ticks where it was 15', () => {
    let s = advanceTo(with_(['archer-quickdraw'], [still('z', 300, 150, { health: 9 })], [sentry(300, 300, { kind: 'archer' })]), 1);
    expect(s.defenders[0].strikesAt).toBe(11);
    s = advanceTo(s, 21);
    expect(s.zombies[0].health).toBe(7);
  });
  it('heavy nets: a net holds for 100 ticks where it held for 60', () => {
    const s = advanceTo(with_(['netter-heavy'], [still('z', 300, 420)], [sentry(300, 300, { kind: 'netter' })]), 31);
    expect(s.zombies[0].heldUntil).toBe(131);
  });
  it('longer flame: a flamethrower burns a zombie 150 units off, which he could not at 110', () => {
    const far = [still('z', 1040, 300, { health: 3 })];
    expect(advanceTo(with_([], far, [sentry(900, 300, { kind: 'flamer' })]), 9).zombies[0].health).toBe(3);
    expect(advanceTo(with_(['flamer-reach'], far, [sentry(900, 300, { kind: 'flamer' })]), 9).zombies[0].health).toBe(2);
  });
  it('are the whole table\'s: every seat\'s archer shoots further', () => {
    const s = advanceTo({ ...field([still('z', 300, 70)], [sentry(300, 300, { kind: 'archer', seat: 'top-1' })]), research: ['archer-longbows'] }, 1);
    expect(s.defenders[0].quarry).toBe('z');
  });
});
