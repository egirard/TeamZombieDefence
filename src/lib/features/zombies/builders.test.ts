import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { paceAt } from '$features/works/rules';
import { noticedBuilder, noticedThreat } from './sim';

beforeEach(resetSequence);

const zombie = (x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
/** A stretch from (600, 300) to (700, 300) that takes so long that its digger all but stands at (600, 300). */
const slow: WorkState = { id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 600, ay: 300, bx: 700, by: 300, startedAt: 0, doneAt: 100000, health: 3 };
const digger = (extra: Partial<DefenderState> = {}): DefenderState => ({ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 600, py: 300, x: 600, y: 300, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 600, sy: 300, turned: 0, lap: 0, doing: 'stretch', ...extra });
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

  it('leave what he had dug of his stretch when they kill him: a finished ditch ending where he stood, that slows them', () => {
    // He digs towards a shambler at 1 unit a tick: it meets him at tick 24, and strikes at 44 and 64 as he digs on past it. Another digs on far off.
    const moving: WorkState = { ...slow, bx: 800, doneAt: 200 };
    const finished: WorkState = { ...slow, id: 'w2', ax: 500, bx: 600, doneAt: 50 };
    const other: WorkState = { ...slow, id: 'w4', ax: 1200, ay: 700, bx: 1300, by: 700 };
    const far = digger({ id: 'd9', x: 1200, y: 700, quarry: 'w4' });
    // The ditches are shallow, so that the shambler is not caught in his trench before it can strike him.
    let s = advanceTo(field([zombie(680, 300)], [digger(), far], [finished, moving, other], { shallow: true }), 63);
    expect(s.works).toEqual([finished, moving, other]);
    expect(s.defenders[0]).toMatchObject({ id: 'd1', x: 663, health: 1 });
    s = advanceTo(s, 64);
    expect(s.defenders.map((d) => d.id)).toEqual(['d9']);
    expect(s.works).toEqual([finished, { ...moving, bx: 664, doneAt: 64 }, other]);
    expect(paceAt({ x: 650, y: 300 }, s.works, 65)).toBe(0.4);
    expect(paceAt({ x: 700, y: 300 }, s.works, 65)).toBe(1);
    // The shambler that killed him stands in it, and wanders off at 0.4 of its 1.2 units a tick.
    const before = s.zombies[0];
    expect(before.x).toBeCloseTo(652, 6);
    const after = advanceTo(s, 65).zombies[0];
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeCloseTo(0.48, 6);
  });

  it('take the unfinished stretch of a wall builder with him: a wall stops nothing until it stands', () => {
    const rising: WorkState = { ...slow, kind: 'wall', bx: 800, doneAt: 200, health: 5 };
    const standing: WorkState = { ...rising, id: 'w2', ax: 500, bx: 600, doneAt: 50 };
    const mason = digger({ kind: 'waller' });
    let s = advanceTo(field([zombie(560, 300, { kind: 'runner' })], [mason], [standing, rising]), 63);
    expect(s.works.map((w) => w.id)).toEqual(['w2', 'w1']);
    s = advanceTo(s, 64);
    expect(s.defenders).toEqual([]);
    expect(s.works).toEqual([standing]);
    expect(s.rubble).toEqual([]);
  });

  it('keep up with one who walks as he builds: stepping and striking on the same tick, the wind-up kept while he stays in reach', () => {
    // A wall builder builds away from a runner at 1 unit a tick; the runner makes 1.5.
    const moving: WorkState = { ...slow, kind: 'wall', bx: 800, doneAt: 200 };
    let s = advanceTo(field([zombie(560, 300, { kind: 'runner' })], [digger({ kind: 'waller' })], [moving]), 24);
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

  it('are caught behind a digger they come up behind: his ditch is a pit as he digs it, and they are in it', () => {
    // The same chase after a ditch digger: 14 units short of where he began the runner is in his trench, and is caught there.
    const moving: WorkState = { ...slow, bx: 800, doneAt: 200 };
    let s = advanceTo(field([zombie(560, 300, { kind: 'runner' })], [digger()], [moving]), 18);
    expect(s.zombies[0].x).toBeCloseTo(587, 6);
    expect(s.zombies[0].mood).toBe('approach');
    s = advanceTo(s, 28);
    expect(s.zombies[0]).toMatchObject({ mood: 'trapped', strikesAt: 0, fell: 19 });
    s = advanceTo(s, 150);
    expect(s.zombies[0].mood).toBe('trapped');
    expect(s.defenders[0].health).toBe(2);
    expect(s.defenders[0].x - s.zombies[0].x).toBeGreaterThan(80);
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
    // What little he had dug stays: a tenth of a unit of ditch.
    expect(s.works).toEqual([{ ...slow, bx: 600.1, doneAt: 93 }]);
    const both = advanceTo(field([zombie(700, 300, { kind: 'brute', health: 10 })], [digger(), { ...sentry(700, 400), supply: 0.5 }]), 1);
    expect(both.zombies[0].y).toBeGreaterThan(300);
  });

  it('a digger zombie makes for the dug part of a stretch that is still being dug, as for any ditch', () => {
    const done: WorkState = { ...slow, doneAt: 0 };
    expect(advanceTo(field([zombie(650, 350, { kind: 'digger' })], [], [done]), 1).zombies[0].mood).toBe('approach');
    // Half dug, from 600 to 650: noticed from beside the dug half, and walked to at its nearest dug point, not from 141 units off its dug end.
    const half: WorkState = { ...slow, doneAt: 100 };
    const beside = advanceTo({ ...field([zombie(640, 350, { kind: 'digger' })], [], [half]), tick: 49 }, 50).zombies[0];
    expect(beside).toMatchObject({ mood: 'approach', x: 640 });
    expect(advanceTo({ ...field([zombie(791, 300, { kind: 'digger' })], [], [half]), tick: 49 }, 50).zombies[0].mood).toBe('wander');
    expect(advanceTo({ ...field([zombie(789, 300, { kind: 'digger' })], [], [half]), tick: 49 }, 50).zombies[0]).toMatchObject({ mood: 'approach', y: 300 });
  });
});
