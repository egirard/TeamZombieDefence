import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { created, event, resetSequence } from '$lib/game/test-fixtures';
import { BattleClock } from './battle-clock';

beforeEach(resetSequence);

const started = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
const paused = () => [...started(), event('game/paused', { seat: 'bottom-1', tick: 60 })];

describe('game/paused', () => {
  it('stops the battle at its tick', () => {
    const s = reduce(paused());
    expect(s).toMatchObject({ phase: 'playing', paused: true, tick: 60 });
    expect(s.diagnostics).toEqual([]);
  });
  it('holds everything where it is, however far the clock is asked to run', () => {
    const s = reduce(paused());
    expect(advanceTo(s, 500)).toBe(s);
    const later = reduce([...paused(), event('time/advanced', { tick: 500 })]);
    expect(later.tick).toBe(60);
    expect(later.zombies).toEqual(s.zombies);
    expect(later.diagnostics).toEqual([]);
  });
  it('needs a battle that is running and a seated player, and cannot happen twice', () => {
    expect(reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/paused', { seat: 'bottom-1' })]).diagnostics[0].reason).toBe('there is no battle running');
    expect(reduce([...started(), event('game/paused', { seat: 'top-1', tick: 5 })]).diagnostics[0].reason).toBe('only a seated player can stop, restart or abandon the battle');
    expect(reduce([...paused(), event('game/paused', { seat: 'bottom-1', tick: 60 })]).diagnostics[0].reason).toBe('the battle is already paused');
  });
  it('refuses orders, recruits and works while it lasts', () => {
    const s = reduce([
      ...paused(),
      event('general/ordered', { seat: 'bottom-1', x: 500, y: 500, tick: 60 }),
      event('defender/recruited', { seat: 'bottom-1', kind: 'swordsman', tick: 60 }),
      event('work/started', { seat: 'bottom-1', kind: 'ditch', x: 400, y: 600, tick: 60 })
    ]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['the battle is paused', 'the battle is paused', 'the battle is paused']);
    expect(s).toMatchObject({ defenders: [], works: [], purses: { 'bottom-1': 10 } });
    expect(s.generals[0]).toMatchObject({ tx: 223, ty: 660 });
  });
  it('still lets a player sit down', () => {
    const s = reduce([...paused(), event('seat/taken', { seat: 'top-1', uid: 'b', tick: 60 })]);
    expect(s.hqs.map((h) => h.seat)).toEqual(['bottom-1', 'top-1']);
    expect(s.diagnostics).toEqual([]);
  });
});

describe('game/resumed', () => {
  it('lets the battle run again from the tick it stopped at, by any seated player', () => {
    const s = reduce([...paused(), event('seat/taken', { seat: 'top-1', uid: 'b', tick: 60 }), event('game/resumed', { seat: 'top-1', tick: 60 }), event('time/advanced', { tick: 100 })]);
    expect(s).toMatchObject({ phase: 'playing', paused: false, tick: 100 });
    expect(s.diagnostics).toEqual([]);
  });
  it('gives the same battle as one that was never stopped, apart from the seat that joined', () => {
    const through = reduce([...started(), event('time/advanced', { tick: 300 })]);
    resetSequence();
    const stopped = reduce([...paused(), event('time/advanced', { tick: 900 }), event('game/resumed', { seat: 'bottom-1', tick: 60 }), event('time/advanced', { tick: 300 })]);
    expect(stopped.zombies).toEqual(through.zombies);
    expect(stopped.tick).toBe(300);
  });
  it('is refused when the battle is not paused', () => {
    expect(reduce([...started(), event('game/resumed', { seat: 'bottom-1', tick: 10 })]).diagnostics[0].reason).toBe('the battle is not paused');
  });
});

describe('game/abandoned', () => {
  it('ends the battle where it stands, with nobody the winner', () => {
    const s = reduce([...paused(), event('game/abandoned', { seat: 'bottom-1', tick: 60 })]);
    expect(s).toMatchObject({ phase: 'abandoned', paused: false, tick: 60 });
    expect(s.diagnostics).toEqual([]);
  });
  it('is final: the battle does not move, restart, pause or take orders again', () => {
    const s = reduce([
      ...paused(),
      event('game/abandoned', { seat: 'bottom-1', tick: 60 }),
      event('time/advanced', { tick: 200 }),
      event('game/resumed', { seat: 'bottom-1', tick: 60 }),
      event('game/paused', { seat: 'bottom-1', tick: 60 }),
      event('general/ordered', { seat: 'bottom-1', x: 500, y: 500, tick: 60 })
    ]);
    expect(s).toMatchObject({ phase: 'abandoned', tick: 60 });
    expect(s.diagnostics).toHaveLength(3);
  });
  it('needs a seated player', () => {
    expect(reduce([...paused(), event('game/abandoned', { seat: 'left-1', tick: 60 })]).phase).toBe('playing');
  });
});

describe('BattleClock.hold', () => {
  it('starts again from the tick the battle was paused at, however short the pause', () => {
    const c = new BattleClock();
    c.read(0, 0);
    expect(c.read(600, 0)).toBe(6);
    c.hold(6);
    expect(c.read(900, 6)).toBe(6);
    expect(c.read(1100, 6)).toBe(8);
  });
});
