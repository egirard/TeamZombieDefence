import { beforeEach, describe, expect, it } from 'vitest';
import { reduce, reduceOne } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';
import { advanceTo } from '$lib/game/sim';
import type { GameState } from '$lib/game/state';
import { DEARER, price, recruitBlocked, tooNearHole } from './rules';

beforeEach(resetSequence);

const seated = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })];
const started = () => [...seated(), event('game/started', { seat: 'bottom-1', tick: 0 })];
const recruit = (tick: number, seat = 'bottom-1', kind = 'sentry') => event('defender/recruited', { seat, kind, tick });

describe('purse', () => {
  it('starts at 10 coins for each seat taken, and only those', () => {
    expect(reduce([...seated(), event('seat/taken', { seat: 'top-1', uid: 'b' })]).purses).toEqual({ 'bottom-1': 10, 'top-1': 10 });
  });
});

describe('tooNearHole', () => {
  it('is within 200 units of the hole', () => {
    expect(tooNearHole({ x: 800, y: 649 })).toBe(true);
    expect(tooNearHole({ x: 800, y: 650 })).toBe(false);
  });
});

describe('defender/recruited', () => {
  it('posts a sentry where the general stands and takes 5 coins', () => {
    const s = reduce([...started(), recruit(0)]);
    expect(s.defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'sentry', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: null, health: 4, supply: 24 }]);
    expect(s.purses['bottom-1']).toBe(5);
    expect(s.diagnostics).toEqual([]);
  });
  it('posts at the place the general has reached at that tick', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 500, y: 660, tick: 0 }), recruit(10)]);
    expect(s.defenders[0].px).toBeCloseTo(253, 9);
    expect(s.defenders[0].py).toBeCloseTo(660, 9);
  });
  it('is refused without enough coins and takes nothing', () => {
    // The second sentry costs 6, and 5 coins are left.
    const s = reduce([...started(), recruit(0), recruit(0)]);
    expect(s.defenders).toHaveLength(1);
    expect(s.purses['bottom-1']).toBe(5);
    expect(s.bought).toEqual({ 'bottom-1': { sentry: 1 } });
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['not enough coins']);
  });
  it('is refused while the general is within 200 units of the hole', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 800, y: 560, tick: 0 }), recruit(200)]);
    expect(s.defenders).toEqual([]);
    expect(s.purses['bottom-1']).toBe(10);
    expect(s.diagnostics[0].reason).toBe('too close to the hole');
  });
  it('spends only the recruiting seat\'s coins', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('seat/taken', { seat: 'top-1', uid: 'b' }), event('game/started', { seat: 'bottom-1', tick: 0 }), recruit(0, 'top-1')]);
    expect(s.purses).toEqual({ 'bottom-1': 10, 'top-1': 5 });
    expect(s.defenders[0]).toMatchObject({ seat: 'top-1', px: 1377, py: 240 });
  });
  it('is refused before the battle, for an empty seat, and for an unknown kind', () => {
    expect(reduce([...seated(), event('defender/recruited', { seat: 'bottom-1', kind: 'sentry' })]).diagnostics[0].reason).toBe('defenders are recruited only during the battle');
    const s = reduce([...started(), recruit(0, 'left-1'), recruit(0, 'bottom-1', 'dragon')]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['no general for seat left-1', 'no such defender dragon']);
    expect(s.defenders).toEqual([]);
  });
});

describe('recruiting an archer', () => {
  it('costs 8 coins and posts an archer where the general stands', () => {
    const s = reduce([...started(), recruit(0, 'bottom-1', 'archer')]);
    expect(s.defenders).toMatchObject([{ id: 'd1', kind: 'archer', px: 223, py: 660 }]);
    expect(s.purses['bottom-1']).toBe(2);
  });
  it('is refused with fewer than 8 coins, though a sentry can still be had', () => {
    const s = reduce([created('ABCDE', undefined, { prices: 'flat' }), ...started().slice(1), recruit(0), recruit(0, 'bottom-1', 'archer'), recruit(0)]);
    expect(s.defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry']);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['not enough coins']);
  });
});

describe('recruiting a net-thrower', () => {
  it('costs 6 coins and posts a net-thrower where the general stands', () => {
    const s = reduce([...started(), recruit(0, 'bottom-1', 'netter')]);
    expect(s.defenders).toMatchObject([{ id: 'd1', kind: 'netter', px: 223, py: 660 }]);
    expect(s.purses['bottom-1']).toBe(4);
  });
});

describe('recruiting a flamethrower', () => {
  it('costs 12 coins, more than a fresh purse holds', () => {
    const s = reduce([...started(), recruit(0, 'bottom-1', 'flamer')]);
    expect(s.defenders).toEqual([]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['not enough coins']);
  });
});

describe('the price of a defender', () => {
  const rich = (coins: number): GameState => ({ ...reduce(started()), purses: { 'bottom-1': coins } });
  const buy = (s: GameState, ...kinds: string[]): GameState => kinds.reduce((at, kind) => reduceOne(at, recruit(1, 'bottom-1', kind)), s);

  it('rises by a fifth of the first with every one of that kind the seat recruits: sentries 5, 6, 7, archers 8, 10, 12', () => {
    expect(DEARER).toEqual({ trooper: 1, sentry: 1, archer: 2, netter: 1, flamer: 2, ditcher: 1, waller: 2 });
    let s = rich(100);
    const paid: number[] = [];
    for (const kind of ['sentry', 'sentry', 'sentry', 'archer', 'archer', 'archer', 'netter', 'netter', 'flamer', 'flamer']) {
      const before = s.purses['bottom-1'];
      s = buy(s, kind);
      paid.push(before - s.purses['bottom-1']);
    }
    expect(paid).toEqual([5, 6, 7, 8, 10, 12, 6, 7, 12, 14]);
    expect(s.diagnostics).toEqual([]);
    expect(s.bought['bottom-1']).toEqual({ sentry: 3, archer: 3, netter: 2, flamer: 2 });
  });

  it('is each kind\'s own: three sentries leave the first archer at 8, so a mixed line is the cheaper one', () => {
    const s = buy(rich(100), 'sentry', 'sentry', 'sentry');
    expect(price(s, 'bottom-1', 'sentry')).toBe(8);
    expect(price(s, 'bottom-1', 'archer')).toBe(8);
    // Six sentries cost 45 and eight 68; four sentries and four net-throwers, the same eight posts, cost 56.
    expect(100 - buy(rich(100), ...Array(6).fill('sentry')).purses['bottom-1']).toBe(45);
    expect(100 - buy(rich(100), ...Array(8).fill('sentry')).purses['bottom-1']).toBe(68);
    expect(100 - buy(rich(100), 'sentry', 'sentry', 'sentry', 'sentry', 'netter', 'netter', 'netter', 'netter').purses['bottom-1']).toBe(56);
  });

  it('is each seat\'s own: one seat\'s recruits leave another\'s prices where they were', () => {
    const s = buy({ ...reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('seat/taken', { seat: 'top-1', uid: 'b' }), event('game/started', { seat: 'bottom-1', tick: 0 })]), purses: { 'bottom-1': 50, 'top-1': 50 } }, 'sentry', 'sentry');
    expect(price(s, 'bottom-1', 'sentry')).toBe(7);
    expect(price(s, 'top-1', 'sentry')).toBe(5);
  });

  it('decides whether the purse is short', () => {
    const s = buy(rich(11), 'sentry');
    expect(s.purses['bottom-1']).toBe(6);
    expect(recruitBlocked(s, 'bottom-1', 'sentry')).toBe(null);
    expect(recruitBlocked(buy(s, 'sentry'), 'bottom-1', 'sentry')).toBe('coins');
  });

  it('does not fall back when the next wave begins: it goes on from where it was', () => {
    const s = buy(rich(100), 'sentry', 'sentry', 'archer');
    expect(s.wave).toBe(1);
    // Wave 2 begins at tick 570.
    const before = advanceTo(s, 569);
    expect([before.wave, price(before, 'bottom-1', 'sentry'), price(before, 'bottom-1', 'archer')]).toEqual([1, 7, 10]);
    const after = advanceTo(s, 570);
    expect([after.wave, price(after, 'bottom-1', 'sentry'), price(after, 'bottom-1', 'archer')]).toEqual([2, 7, 10]);
    expect(after.bought).toEqual({ 'bottom-1': { sentry: 2, archer: 1 } });
    // And the next sentry, recruited in wave 2, is dearer again.
    expect(price(reduceOne(after, recruit(570, 'bottom-1', 'sentry')), 'bottom-1', 'sentry')).toBe(8);
  });

  it('falls back to the first price with each wave only in a battle created with such prices', () => {
    expect(rich(100).pricesFall).toBe(false);
    const s = buy({ ...rich(100), pricesFall: true }, 'sentry', 'sentry', 'archer');
    const before = advanceTo(s, 569);
    expect([before.wave, price(before, 'bottom-1', 'sentry'), price(before, 'bottom-1', 'archer')]).toEqual([1, 7, 10]);
    const after = advanceTo(s, 570);
    expect([after.wave, price(after, 'bottom-1', 'sentry'), price(after, 'bottom-1', 'archer')]).toEqual([2, 5, 8]);
    expect(after.bought).toEqual({});
    expect(reduce([created('ABCDE', undefined, { prices: 'waves' })])).toMatchObject({ pricesFall: true, flatPrices: false });
    expect(reduce([created('ABCDE', undefined, { prices: 'flat' })])).toMatchObject({ pricesFall: false, flatPrices: true });
  });

  it('stays the same in a battle created with flat prices, and nothing else is taken for prices', () => {
    const flat = reduce([created('ABCDE', undefined, { prices: 'flat' }), ...started().slice(1)]);
    expect(flat.flatPrices).toBe(true);
    const s = buy({ ...flat, purses: { 'bottom-1': 100 } }, 'sentry', 'sentry', 'sentry');
    expect(s.purses['bottom-1']).toBe(85);
    expect(price(s, 'bottom-1', 'sentry')).toBe(5);
    expect(reduce([created()]).flatPrices).toBe(false);
    expect(reduce([created('ABCDE', undefined, { prices: 'cheap' })]).diagnostics.map((d) => d.reason)).toEqual(['prices rise with each recruit unless they are flat, or fall back with the waves']);
  });
});
