import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { generalStart, insideField } from './sim';

beforeEach(resetSequence);

const started = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];

describe('generalStart', () => {
  it('is 90 units from the headquarters on the side facing the field', () => {
    expect(generalStart('bottom', { x: 800, y: 750 })).toEqual({ x: 800, y: 660 });
    expect(generalStart('top', { x: 800, y: 150 })).toEqual({ x: 800, y: 240 });
    expect(generalStart('left', { x: 150, y: 450 })).toEqual({ x: 240, y: 450 });
    expect(generalStart('right', { x: 1450, y: 450 })).toEqual({ x: 1360, y: 450 });
  });
});

describe('insideField', () => {
  it('leaves a point in the field alone and pulls one outside back to the edge', () => {
    expect(insideField({ x: 300, y: 400 })).toEqual({ x: 300, y: 400 });
    expect(insideField({ x: -50, y: 5000 })).toEqual({ x: 22, y: 878 });
  });
});

describe('a general', () => {
  it('appears beside the headquarters when the seat is taken, standing still', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })]);
    expect(s.generals).toEqual([{ seat: 'bottom-1', x: 800, y: 660, tx: 800, ty: 660 }]);
  });
  it('stays put without orders', () => {
    expect(advanceTo(battle(), 200).generals[0]).toMatchObject({ x: 800, y: 660 });
  });
  it('walks 3 units a tick straight to where it is ordered and stops exactly there', () => {
    const events = [...started(), event('general/ordered', { seat: 'bottom-1', x: 800, y: 600, tick: 0 })];
    expect(reduce(events).generals[0]).toMatchObject({ x: 800, y: 660, tx: 800, ty: 600 });
    expect(reduce([...events, event('time/advanced', { tick: 1 })]).generals[0].y).toBeCloseTo(657, 9);
    expect(reduce([...events, event('time/advanced', { tick: 10 })]).generals[0].y).toBeCloseTo(630, 9);
    expect(reduce([...events, event('time/advanced', { tick: 20 })]).generals[0]).toMatchObject({ x: 800, y: 600 });
    expect(reduce([...events, event('time/advanced', { tick: 90 })]).generals[0]).toMatchObject({ x: 800, y: 600 });
  });
  it('walks diagonally at the same speed', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 1100, y: 260, tick: 0 }), event('time/advanced', { tick: 10 })]);
    expect(Math.hypot(s.generals[0].x - 800, s.generals[0].y - 660)).toBeCloseTo(30, 9);
  });
  it('turns to a new order given on the way, from where it is at that tick', () => {
    const s = reduce([
      ...started(),
      event('general/ordered', { seat: 'bottom-1', x: 800, y: 360, tick: 0 }),
      event('general/ordered', { seat: 'bottom-1', x: 1000, y: 630, tick: 10 }),
      event('time/advanced', { tick: 20 })
    ]);
    expect(s.generals[0].y).toBeCloseTo(630, 9);
    expect(s.generals[0].x).toBeCloseTo(830, 9);
  });
  it('is sent to the edge of the field when ordered beyond it', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 9999, y: -3, tick: 0 })]);
    expect(s.generals[0]).toMatchObject({ tx: 1578, ty: 22 });
  });
});

describe('general/ordered is rejected', () => {
  it('before the battle starts', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('general/ordered', { seat: 'bottom-1', x: 1, y: 1 })]);
    expect(s.diagnostics[0].reason).toBe('generals take orders only during the battle');
  });
  it('for a seat nobody has taken', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'top-1', x: 1, y: 1, tick: 0 })]);
    expect(s.diagnostics[0].reason).toBe('no general for seat top-1');
  });
  it('without a point', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 'left', tick: 0 }), event('general/ordered', { seat: 'bottom-1', x: 1, y: NaN, tick: 0 })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['general/ordered needs a point on the field', 'general/ordered needs a point on the field']);
    expect(s.generals[0]).toMatchObject({ tx: 800, ty: 660 });
  });
  it('after the battle is lost', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 2000 }), event('general/ordered', { seat: 'bottom-1', x: 1, y: 1, tick: 2000 })]);
    expect(s.diagnostics[0].reason).toBe('generals take orders only during the battle');
  });
});
