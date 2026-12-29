import { beforeEach, describe, expect, it } from 'vitest';
import { createReducer, reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';

beforeEach(resetSequence);

const seated = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })];
const started = () => [...seated(), event('game/started', { seat: 'bottom-1', tick: 0 })];

describe('game/started', () => {
  it('begins the battle at tick 0 with the first zombie due at tick 10', () => {
    const s = reduce(started());
    expect(s).toMatchObject({ phase: 'playing', tick: 0, zombies: [], nextEmergence: 10 });
    expect(s.diagnostics).toEqual([]);
  });
  it('is in the lobby until then', () => {
    expect(reduce(seated())).toMatchObject({ phase: 'lobby', tick: 0 });
  });
  it('needs a seated player', () => {
    expect(reduce([created(), event('game/started', { seat: 'bottom-1', tick: 0 })]).diagnostics[0].reason).toBe('only a seated player can start the battle');
    expect(reduce([...seated(), event('game/started', { seat: 'top-1', tick: 0 })]).phase).toBe('lobby');
  });
  it('cannot happen twice', () => {
    const s = reduce([...started(), event('game/started', { seat: 'bottom-1', tick: 0 })]);
    expect(s.diagnostics[0].reason).toBe('the battle has already started');
  });
  it('starts at tick 0 only', () => {
    expect(reduce([...seated(), event('game/started', { seat: 'bottom-1', tick: 5 })]).diagnostics[0].reason).toBe('the battle starts at tick 0');
  });
});

describe('time/advanced', () => {
  it('runs the battle to its tick', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 120 })]);
    expect(s.tick).toBe(120);
    expect(s.zombies).toHaveLength(3);
  });
  it('is rejected before the battle starts', () => {
    const s = reduce([...seated(), event('time/advanced', { tick: 5 })]);
    expect(s.tick).toBe(0);
    expect(s.diagnostics[0].reason).toBe('the battle is not running');
  });
});

describe('tick stamps', () => {
  it('pass over the record of a clock that is behind: the battle stays where it is and nothing is refused', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 100 }), event('time/advanced', { tick: 40 }, 'other-table')]);
    expect(s.tick).toBe(100);
    expect(s.diagnostics).toEqual([]);
    // The battle it leaves is the one without it.
    expect(s).toEqual(reduce([...started(), event('time/advanced', { tick: 100 })]));
  });
  it('take an order stamped with a tick the battle has passed as given now', () => {
    const late = reduce([...started(), event('time/advanced', { tick: 100 }), event('general/ordered', { seat: 'bottom-1', x: 700, y: 500, tick: 40 }, 'other-table')]);
    expect(late.tick).toBe(100);
    expect(late.diagnostics).toEqual([]);
    expect(late.generals[0]).toMatchObject({ tx: 700, ty: 500 });
    // It is the battle of the same order stamped with the tick it arrived at.
    const now = reduce([...started(), event('time/advanced', { tick: 100 }), event('general/ordered', { seat: 'bottom-1', x: 700, y: 500, tick: 100 })]);
    expect(late.generals).toEqual(now.generals);
    expect(late.zombies).toEqual(now.zombies);
  });
  it('still refuse a late order the rules refuse: one given to a paused battle', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 100 }), event('game/paused', { seat: 'bottom-1', tick: 100 }), event('general/ordered', { seat: 'bottom-1', x: 700, y: 500, tick: 40 })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['the battle is paused']);
  });
  it('reject a tick that is not a whole number', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 1.5 }), event('time/advanced', { tick: 'soon' })]);
    expect(s.tick).toBe(0);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['tick must be a whole number', 'tick must be a whole number']);
  });
  it('do not move the battle when the stamped event is itself rejected', () => {
    const s = reduce([...started(), event('seat/taken', { seat: 'nowhere', tick: 80 })]);
    expect(s.tick).toBe(0);
    expect(s.diagnostics).toHaveLength(1);
  });
  it('carry a seat taken during the battle to its moment', () => {
    const s = reduce([...started(), event('seat/taken', { seat: 'top-1', uid: 'b', tick: 60 })]);
    expect(s.tick).toBe(60);
    expect(s.hqs.map((h) => h.seat)).toEqual(['bottom-1', 'top-1']);
  });
});

describe('createReducer', () => {
  it('gives the same state event by event as all at once', () => {
    const events = [...started(), event('time/advanced', { tick: 100 }), event('time/advanced', { tick: 333 })];
    const incremental = createReducer();
    let s = incremental([]);
    for (let n = 1; n <= events.length; n++) s = incremental(events.slice(0, n));
    expect(s).toEqual(reduce(events));
  });
  it('starts again when given a different stream', () => {
    const incremental = createReducer();
    incremental([...started(), event('time/advanced', { tick: 100 })]);
    resetSequence();
    const other = seated();
    expect(incremental(other)).toEqual(reduce(other));
  });
  it('flags a duplicate id once and keeps going', () => {
    const events = started();
    const s = createReducer()([...events, events[2]]);
    expect(s.diagnostics).toEqual([{ eventId: events[2].id, reason: 'duplicate event id' }]);
  });
});

describe('a lost battle', () => {
  const lost = () => [...started(), event('time/advanced', { tick: 2500 })];
  it('is recorded by the clock event that runs into it, at the tick it was lost', () => {
    const s = reduce(lost());
    expect(s).toMatchObject({ phase: 'lost', tick: 961 });
    expect(s.diagnostics).toEqual([]);
  });
  it('does not move again', () => {
    const s = reduce([...lost(), event('time/advanced', { tick: 3000 })]);
    expect(s).toMatchObject({ phase: 'lost', tick: 961 });
  });
  it('cannot be restarted', () => {
    const s = reduce([...lost(), event('game/started', { seat: 'bottom-1', tick: 0 })]);
    expect(s.phase).toBe('lost');
    expect(s.diagnostics).toHaveLength(1);
  });
});
