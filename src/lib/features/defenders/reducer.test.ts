import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';
import { tooNearHole } from './rules';

beforeEach(resetSequence);

const seated = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })];
const started = () => [...seated(), event('game/started', { seat: 'bottom-1', tick: 0 })];
const recruit = (tick: number, seat = 'bottom-1', kind = 'swordsman') => event('defender/recruited', { seat, kind, tick });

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
  it('posts a swordsman where the general stands and takes 5 coins', () => {
    const s = reduce([...started(), recruit(0)]);
    expect(s.defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'swordsman', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: null, health: 4, supply: 24 }]);
    expect(s.purses['bottom-1']).toBe(5);
    expect(s.diagnostics).toEqual([]);
  });
  it('posts at the place the general has reached at that tick', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 500, y: 660, tick: 0 }), recruit(10)]);
    expect(s.defenders[0].px).toBeCloseTo(253, 9);
    expect(s.defenders[0].py).toBeCloseTo(660, 9);
  });
  it('is refused without enough coins and takes nothing', () => {
    const s = reduce([...started(), recruit(0), recruit(0), recruit(0)]);
    expect(s.defenders).toHaveLength(2);
    expect(s.purses['bottom-1']).toBe(0);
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
    expect(reduce([...seated(), event('defender/recruited', { seat: 'bottom-1', kind: 'swordsman' })]).diagnostics[0].reason).toBe('defenders are recruited only during the battle');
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
  it('is refused with fewer than 8 coins, though a swordsman can still be had', () => {
    const s = reduce([...started(), recruit(0), recruit(0, 'bottom-1', 'archer'), recruit(0)]);
    expect(s.defenders.map((d) => d.kind)).toEqual(['swordsman', 'swordsman']);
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
