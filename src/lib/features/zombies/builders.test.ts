import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { withoutOrphans } from '$features/works/rules';
import { noticedBuilder, noticedThreat } from './sim';

beforeEach(resetSequence);

const zombie = (x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
/** A stretch from (600, 300) to (700, 300) that takes so long that its digger all but stands at (600, 300). */
const slow: WorkState = { id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 600, ay: 300, bx: 700, by: 300, startedAt: 0, doneAt: 100000, health: 3, ring: 0, sector: 0 };
const digger = (extra: Partial<DefenderState> = {}): DefenderState => ({ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 600, py: 300, x: 600, y: 300, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, ring: 0, sector: 0, ...extra });
const sentry = (x: number, y: number): DefenderState => ({ id: 'd2', seat: 'bottom-1', kind: 'sentry', px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 4, supply: 99 });
/** A battle with the hole silenced and only the given units and works on the field. */
const field = (zombies: ZombieState[], defenders: DefenderState[], works: WorkState[] = [slow], extra: Partial<GameState> = {}): GameState => ({
  ...battle(), nextEmergence: Infinity, generals: [], hqs: [], zombies, defenders, works, ...extra
});

describe('noticedThreat and noticedBuilder', () => {
  it('a builder is no threat, and a fighter is no builder: each is the nearest of its sort within notice range', () => {
    const defenders = [digger({ x: 640 }), sentry(600, 380), digger({ id: 'd3', x: 660 })];
    expect(noticedThreat({ x: 680, y: 300 }, [digger()])).toBeNull();
    expect(noticedThreat({ x: 680, y: 300 }, defenders, 140)?.id).toBe('d2');
    expect(noticedBuilder({ x: 680, y: 300 }, defenders)?.id).toBe('d3');
    expect(noticedBuilder({ x: 680, y: 300 }, [sentry(650, 300)])).toBeNull();
    expect(noticedBuilder({ x: 691, y: 300 }, [digger()])).toBeNull();
    expect(noticedBuilder({ x: 690, y: 300 }, [digger()])?.id).toBe('d1');
  });
});

describe('zombies and a ditch digger', () => {
  it('do not run from him: one that notices him walks up to him', () => {
    const s = advanceTo(field([zombie(680, 300)], [digger()]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', y: 300 });
    expect(s.zombies[0].x).toBeCloseTo(678.8, 6);
    // Out of notice it wanders on.
    expect(advanceTo(field([zombie(691, 300)], [digger()]), 1).zombies[0].mood).toBe('wander');
  });

  it('strike him from their radius plus his, 20 ticks after getting there and every 20 after, and the second blow kills him', () => {
    let s = advanceTo(field([zombie(680, 300)], [digger()]), 43);
    expect(s.zombies[0].mood).toBe('approach');
    s = advanceTo(s, 44);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 64 });
    expect(s.defenders[0].x - 600).toBeLessThan(0.1);
    expect(s.zombies[0].x - s.defenders[0].x).toBeCloseTo(28, 6);
    s = advanceTo(s, 63);
    expect(s.defenders[0].health).toBe(2);
    s = advanceTo(s, 64);
    expect(s.defenders[0].health).toBe(1);
    expect(s.zombies[0].strikesAt).toBe(84);
    s = advanceTo(s, 84);
    expect(s.defenders).toEqual([]);
    expect(advanceTo(s, 85).zombies[0].mood).toBe('wander');
  });

  it('take his unfinished stretch with him, and nothing else', () => {
    const finished: WorkState = { ...slow, id: 'w2', ax: 500, bx: 600, doneAt: 50, sector: 23 };
    const tapped: WorkState = { id: 'w3', seat: 'bottom-1', kind: 'wall', ax: 100, ay: 100, bx: 300, by: 100, startedAt: 0, doneAt: 100000, health: 5 };
    const other: WorkState = { ...slow, id: 'w4', ax: 1200, ay: 700, bx: 1300, by: 700 };
    const far = digger({ id: 'd9', x: 1200, y: 700, quarry: 'w4' });
    let s = advanceTo(field([zombie(680, 300)], [digger(), far], [finished, slow, tapped, other]), 83);
    expect(s.works.map((w) => w.id)).toEqual(['w2', 'w1', 'w3', 'w4']);
    s = advanceTo(s, 84);
    expect(s.defenders.map((d) => d.id)).toEqual(['d9']);
    expect(s.works.map((w) => w.id)).toEqual(['w2', 'w3', 'w4']);
    expect(s.rubble).toEqual([]);
  });

  it('withoutOrphans keeps finished stretches, stretches with a builder at them, and works that are on no ring', () => {
    const tapped: WorkState = { id: 'w3', seat: 'bottom-1', kind: 'wall', ax: 100, ay: 100, bx: 300, by: 100, startedAt: 0, doneAt: 100, health: 5 };
    expect(withoutOrphans([slow, tapped], [], 10)).toEqual([tapped]);
    expect(withoutOrphans([slow, tapped], [digger()], 10)).toEqual([slow, tapped]);
    expect(withoutOrphans([slow], [digger({ quarry: 'w2' })], 10)).toEqual([]);
    expect(withoutOrphans([{ ...slow, doneAt: 10 }], [], 10)).toHaveLength(1);
    // A fighter after a zombie that happens to be numbered like the work is not building it.
    expect(withoutOrphans([slow], [{ ...sentry(0, 0), quarry: 'w1' }], 10)).toEqual([]);
  });

  it('keep up with one who walks as he digs: stepping and striking on the same tick, the wind-up kept while he stays in reach', () => {
    // He digs away from a runner at 1 unit a tick; the runner makes 1.5.
    const moving: WorkState = { ...slow, bx: 800, doneAt: 200 };
    let s = advanceTo(field([zombie(560, 300, { kind: 'runner' })], [digger()], [moving]), 24);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 44 });
    const at = s.zombies[0].x;
    s = advanceTo(s, 43);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 44 });
    expect(s.zombies[0].x).toBeCloseTo(at + 19, 6);
    expect(s.defenders[0].x - s.zombies[0].x).toBeCloseTo(28, 6);
    s = advanceTo(s, 44);
    expect(s.defenders[0].health).toBe(1);
    expect(s.zombies[0].x).toBeCloseTo(at + 20, 6);
    expect(advanceTo(s, 64).defenders).toEqual([]);
  });

  it('must wind up again for one who got out of reach', () => {
    const s = advanceTo(field([zombie(640, 300, { mood: 'attack', strikesAt: 1 })], [digger()]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', strikesAt: 0 });
    expect(s.defenders[0].health).toBe(2);
  });

  it('go for the nearest of a digger, a general and a headquarters', () => {
    const base = battle();
    const general = (x: number) => [{ ...base.generals[0], x, y: 300, tx: x, ty: 300 }];
    // The digger at 40 units, the general at 50 on the other side: the digger.
    expect(advanceTo(field([zombie(640, 300)], [digger()], [slow], { generals: general(690) }), 1).zombies[0].x).toBeLessThan(640);
    // The general at 30: the general.
    expect(advanceTo(field([zombie(640, 300)], [digger()], [slow], { generals: general(670) }), 1).zombies[0].x).toBeGreaterThan(640);
    // A headquarters is measured to its walls: one whose wall is nearer than the digger is gone for first.
    const hq = base.hqs[0];
    const beside = (gap: number) => field([zombie(hq.x + gap, hq.y)], [digger()], [{ ...slow, ax: hq.x + gap + 40, ay: hq.y, bx: hq.x + gap + 140, by: hq.y }], { hqs: [hq] });
    expect(advanceTo(beside(70), 1).zombies[0].x).toBeLessThan(hq.x + 70);
    expect(advanceTo(beside(100), 1).zombies[0].x).toBeGreaterThan(hq.x + 100);
  });

  it('run from a fighter in sight all the same, digger or no digger', () => {
    const s = advanceTo(field([zombie(640, 300)], [digger(), sentry(700, 300)]), 1);
    expect(s.zombies[0].mood).toBe('flee');
  });

  it('a brute treats him as prey like the rest, striking from 32 units, but goes for a fighter first', () => {
    let s = advanceTo(field([zombie(700, 300, { kind: 'brute', health: 10 })], [digger()]), 53);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 73 });
    expect(s.zombies[0].x - s.defenders[0].x).toBeCloseTo(32, 6);
    s = advanceTo(s, 93);
    expect(s.defenders).toEqual([]);
    expect(s.works).toEqual([]);
    const both = advanceTo(field([zombie(700, 300, { kind: 'brute', health: 10 })], [digger(), { ...sentry(700, 400), supply: 0.5 }]), 1);
    expect(both.zombies[0].y).toBeGreaterThan(300);
  });

  it('a digger zombie fills a finished stretch like any ditch, and takes no notice of one being dug', () => {
    const done: WorkState = { ...slow, doneAt: 0 };
    expect(advanceTo(field([zombie(650, 350, { kind: 'digger' })], [], [done]), 1).zombies[0].mood).toBe('approach');
    expect(advanceTo(field([zombie(650, 350, { kind: 'digger' })], [], [slow]), 1).zombies[0].mood).toBe('wander');
  });
});
