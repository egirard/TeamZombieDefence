import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';

beforeEach(resetSequence);

// The bottom general starts at (223, 660).
const started = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'table:bottom-1' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
const dig = (payload: Record<string, unknown>) => event('work/started', { seat: 'bottom-1', kind: 'wall', x: 223, y: 560, tick: 0, ...payload });

describe('work/started', () => {
  it('starts a wall from the general to the point given, for 8 coins, raised at 1 unit a tick', () => {
    const s = reduce([...started(), dig({})]);
    expect(s.diagnostics).toEqual([]);
    expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 223, ay: 660, bx: 223, by: 560, startedAt: 0, doneAt: 100, health: 5 }]);
    expect(s.purses['bottom-1']).toBe(2);
  });
  it('stops a wall at 200 units, which takes 200 ticks', () => {
    const s = reduce([...started(), dig({ x: 923, y: 660 })]);
    expect(s.works[0]).toMatchObject({ bx: 423, by: 660, doneAt: 200 });
  });
  it('starts no ditch: a ditch is dug by a ditch digger, and an old order for one is refused', () => {
    const s = reduce([...started(), dig({ kind: 'ditch' })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['a ditch is dug by a ditch digger']);
    expect(s.works).toEqual([]);
    expect(s.purses['bottom-1']).toBe(10);
  });
  it('starts where the general is at that tick', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 523, y: 660, tick: 0 }), dig({ x: 523, y: 400, tick: 50 })]);
    expect(s.works[0]).toMatchObject({ ax: 373, ay: 660, startedAt: 50 });
  });
  it('is refused without the coins: the purse a seat starts with pays for one wall', () => {
    const s = reduce([...started(), dig({}), dig({ x: 323, y: 660 })]);
    expect(s.works).toHaveLength(1);
    expect(s.purses['bottom-1']).toBe(2);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['not enough coins']);
  });
  it('is refused for a point too near, off the field or missing, an unknown kind or seat, and outside the battle', () => {
    const reasons = (events: ReturnType<typeof started>) => reduce(events).diagnostics.map((d) => d.reason);
    expect(reasons([...started(), dig({ x: 223, y: 640 })])).toEqual(['a wall is at least 40 units long']);
    expect(reasons([...started(), dig({ x: 223, y: 901 })])).toEqual(['work/started needs a point on the field']);
    expect(reasons([...started(), dig({ x: undefined })])).toEqual(['work/started needs a point on the field']);
    expect(reasons([...started(), dig({ kind: 'moat' })])).toEqual(['no such work moat']);
    expect(reasons([...started(), dig({ seat: 'top-1' })])).toEqual(['no general for seat top-1']);
    expect(reasons([created(), event('seat/taken', { seat: 'bottom-1', uid: 'table:bottom-1' }), event('work/started', { seat: 'bottom-1', kind: 'wall', x: 223, y: 560 })])).toEqual(['works are started only during the battle']);
  });
  it('is refused while the general is out of action', () => {
    const base = reduce(started());
    const out = { ...base, generals: [{ ...base.generals[0], outUntil: 80 }] };
    // Applied through the feature's own step, since no event puts a general out directly.
    return import('./reducer').then(({ reduceWorks }) => {
      expect(reduceWorks(out, dig({}))).toBe('the general is out of action');
    });
  });
});
