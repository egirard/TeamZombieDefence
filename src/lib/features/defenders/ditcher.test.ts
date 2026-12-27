import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce, reduceOne } from '$lib/game/reduce';
import type { DefenderKind, DefenderState, GameState, WorkState } from '$lib/game/state';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { outward, turn } from '$features/works/rings';
import { COST, DEFENDER_KINDS, DITCHER, isBuilder, price, recruitBlocked } from './rules';

beforeEach(resetSequence);

/** Due right of the hole, 220 units out: the circle from here lies wholly on the field, and its stretches are 57.4 units long. */
const EAST = { x: 1020, y: 450 };
/** Stretch `k` of the circle from `start`, dug by another seat. */
const dug = (start: { x: number; y: number }, k: number, extra: Partial<WorkState> = {}): WorkState => {
  const a = turn(start, k);
  const b = turn(start, k + 1);
  return { id: `x${k}`, seat: 'top-1', kind: 'ditch', ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: 0, doneAt: 0, health: 3, ...extra };
};
const round = (start: { x: number; y: number }, open: number[] = []) => Array.from({ length: 24 }, (_, k) => k).filter((k) => !open.includes(k)).map((k) => dug(start, k));
/** A battle with the hole silenced, no zombies, and coins to spare. */
const field = (works: WorkState[] = [], extra: Partial<GameState> = {}): GameState => ({ ...battle(), nextEmergence: Infinity, purses: { 'bottom-1': 999 }, works, ...extra });
/** The seat's general recruits a builder at `p`, on the tick the battle is at. */
const recruit = (s: GameState, p: { x: number; y: number }, kind: DefenderKind = 'ditcher'): GameState =>
  reduceOne({ ...s, generals: [{ ...s.generals[0], x: p.x, y: p.y, tx: p.x, ty: p.y }] }, event('defender/recruited', { seat: 'bottom-1', kind, tick: s.tick }));

describe('a ditch digger', () => {
  it('costs 5 coins, has health 2 and digs 12 stretches: he is a builder, and the builders are the last of the kinds on the rail', () => {
    expect(DITCHER).toMatchObject({ cost: 5, health: 2, supply: 12, speed: 2.5 });
    expect(COST.ditcher).toBe(5);
    expect(DEFENDER_KINDS.slice(-2)).toEqual(['ditcher', 'waller']);
    expect(DEFENDER_KINDS.filter(isBuilder)).toEqual(['ditcher', 'waller']);
  });

  it('starts his first stretch on the tick he is recruited, where the general stands, on the circle round the hole through that spot', () => {
    const started = [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
    const s = reduce([...started, event('defender/recruited', { seat: 'bottom-1', kind: 'ditcher', tick: 0 })]);
    expect(s.diagnostics).toEqual([]);
    expect(s.defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 223, sy: 660, turned: 0, lap: 0, doing: 'stretch' }]);
    // The general is 614 units from the hole: the stretch runs a twenty-fourth of the way round at that radius, 160.3 units, dug at 2 a tick.
    expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 223, ay: 660, bx: 188.3, by: 503.5, startedAt: 0, doneAt: 81, health: 3 }]);
    expect(Math.hypot(188.3 - 800, 503.5 - 450)).toBeCloseTo(Math.hypot(223 - 800, 660 - 450), 0);
    expect(s.worksStarted).toBe(1);
    expect(s.purses['bottom-1']).toBe(5);
    expect(price({ ...s, flatPrices: false }, 'bottom-1', 'ditcher')).toBe(6);
    // A fighter has no circle.
    expect(reduceOne(s, event('defender/recruited', { seat: 'bottom-1', kind: 'sentry', tick: 0 })).defenders[1]).not.toHaveProperty('sx');
  });

  it('starts his circle on a tenth of a unit, wherever the general was in his stride', () => {
    const s = recruit(field(), { x: 639.5212095625864, y: 640.0229635701397 });
    expect(s.defenders[0]).toMatchObject({ sx: 639.5, sy: 640, x: 639.5, y: 640, quarry: 'w1' });
    expect(s.works[0]).toMatchObject({ ax: 639.5, ay: 640 });
    expect(s.works[0]).toMatchObject({ bx: turn({ x: 639.5, y: 640 }, 1).x, by: turn({ x: 639.5, y: 640 }, 1).y });
  });

  it('is not recruited without the coins, while the general is out of action, or inside the ring around the hole', () => {
    const s = battle();
    expect(recruitBlocked(s, 'bottom-1', 'ditcher')).toBeNull();
    expect(recruitBlocked({ ...s, purses: { 'bottom-1': 4 } }, 'bottom-1', 'ditcher')).toBe('coins');
    expect(recruitBlocked({ ...s, generals: [{ ...s.generals[0], outUntil: 50 }] }, 'bottom-1', 'ditcher')).toBe('out');
    const near = { ...s, generals: [{ ...s.generals[0], x: 800, y: 600, tx: 800, ty: 600 }] };
    expect(recruitBlocked(near, 'bottom-1', 'ditcher')).toBe('hole');
    expect(reduceOne(near, event('defender/recruited', { seat: 'bottom-1', kind: 'ditcher', tick: 0 })).diagnostics.map((d) => d.reason)).toEqual(['too close to the hole']);
  });

  it('is not recruited, and costs nothing, where his first stretch would end off the field', () => {
    const s = recruit(field(), { x: 1000, y: 880 });
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['no room to build from here']);
    expect(s.defenders).toEqual([]);
    expect(s.works).toEqual([]);
    expect(s.purses['bottom-1']).toBe(999);
    // A fighter is posted there all the same.
    expect(recruit(field(), { x: 1000, y: 880 }, 'sentry').defenders).toHaveLength(1);
  });

  it('stands at the end of what is dug, and at the far corner goes on to the next stretch the same tick, one stretch the poorer', () => {
    let s = recruit(field(), EAST);
    expect(s.works[0]).toMatchObject({ id: 'w1', ax: 1020, ay: 450, bx: 1012.5, by: 506.9, startedAt: 0, doneAt: 29 });
    s = advanceTo(s, 16);
    expect(s.defenders[0].x).toBeCloseTo(1020 - (7.5 * 16) / 29, 9);
    expect(s.defenders[0].y).toBeCloseTo(450 + (56.9 * 16) / 29, 9);
    expect(s.defenders[0]).toMatchObject({ quarry: 'w1', supply: 12, turned: 0 });
    s = advanceTo(s, 28);
    expect(s.works).toHaveLength(1);
    s = advanceTo(s, 29);
    expect(s.defenders[0]).toMatchObject({ x: 1012.5, y: 506.9, quarry: 'w2', supply: 11, turned: 1, doing: 'stretch' });
    expect(s.works[1]).toMatchObject({ id: 'w2', ax: 1012.5, ay: 506.9, bx: turn(EAST, 2).x, by: turn(EAST, 2).y, startedAt: 29 });
  });

  it('digs 12 stretches, half the way round, and leaves with the last: the ditch stays', () => {
    const start = recruit(field(), EAST);
    let s = advanceTo(start, 400);
    expect(s.defenders).toEqual([]);
    expect(s.works.map((w) => ({ x: w.ax, y: w.ay }))).toEqual(Array.from({ length: 12 }, (_, k) => turn(EAST, k)));
    expect(s.works.every((w) => s.tick >= w.doneAt)).toBe(true);
    expect({ x: s.works[11].bx, y: s.works[11].by }).toEqual({ x: 580, y: 450 });
    // The tick before his last stretch is done he is still there, with one left in him.
    const last = s.works[11].doneAt;
    s = advanceTo(start, last - 1);
    expect(s.defenders[0]).toMatchObject({ supply: 1, quarry: 'w12' });
    expect(advanceTo(s, last).defenders).toEqual([]);
  });

  it('walks ground already dug at the pace he digs at, digging nothing and spending nothing, and digs on where it ends', () => {
    let s = recruit(field([dug(EAST, 0), dug(EAST, 1), dug(EAST, 2)]), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk', quarry: null, supply: 12, turned: 0, lap: 0 });
    expect(s.works).toHaveLength(3);
    s = advanceTo(s, 10);
    expect(Math.hypot(s.defenders[0].x - 1020, s.defenders[0].y - 450)).toBeCloseTo(20, 9);
    s = advanceTo(s, 29);
    expect(s.defenders[0]).toMatchObject({ ...turn(EAST, 1), doing: 'walk', turned: 1, lap: 1, supply: 12 });
    s = advanceTo(s, 86);
    expect(s.works).toHaveLength(3);
    s = advanceTo(s, 87);
    expect(s.defenders[0]).toMatchObject({ ...turn(EAST, 3), doing: 'stretch', quarry: 'w1', turned: 3, lap: 0, supply: 12 });
    expect(s.works[3]).toMatchObject({ ax: turn(EAST, 3).x, ay: turn(EAST, 3).y, startedAt: 87 });
    // Only what he digs himself is counted: twelve stretches on from there he is spent.
    s = advanceTo(s, 87 + 12 * 29 - 1);
    expect(s.defenders[0]).toMatchObject({ supply: 1 });
    expect(advanceTo(s, 87 + 12 * 29).defenders).toEqual([]);
  });

  it('takes a ditch dug from another start, a little off his own circle, for dug ground too', () => {
    const other = { x: 1028.3, y: 478 };
    const s = recruit(field([dug(other, 23), dug(other, 0)]), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk', quarry: null });
  });

  it('of two recruited at one spot, the first digs and the second walks behind him for nothing, then digs on round the circle when the first is spent', () => {
    let s = recruit(recruit(field(), EAST), EAST);
    expect(s.defenders.map((d) => [d.id, d.doing, d.quarry])).toEqual([['d1', 'stretch', 'w1'], ['d2', 'walk', null]]);
    expect(s.works).toHaveLength(1);
    s = advanceTo(s, 12 * 29);
    expect(s.works).toHaveLength(13);
    expect(s.defenders.map((d) => [d.id, d.doing, d.quarry, d.supply, d.turned])).toEqual([['d2', 'stretch', 'w13', 12, 12]]);
  });

  it('never closes a circle: at the last open stretch he digs his way 70 units outward, for nothing, and starts a new circle there', () => {
    let s = recruit(field(round(EAST, [0])), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'out', quarry: 'w1', sx: 1090, sy: 450, turned: 0, lap: 0, supply: 12 });
    expect(s.works.at(-1)).toMatchObject({ id: 'w1', kind: 'ditch', ax: 1020, ay: 450, bx: 1090, by: 450, startedAt: 0, doneAt: 35 });
    s = advanceTo(s, 34);
    expect(s.defenders[0]).toMatchObject({ x: 1088, y: 450, doing: 'out' });
    s = advanceTo(s, 35);
    expect(s.defenders[0]).toMatchObject({ x: 1090, y: 450, doing: 'stretch', quarry: 'w2', supply: 12, turned: 0 });
    expect(s.works.at(-1)).toMatchObject({ ax: 1090, ay: 450, bx: turn({ x: 1090, y: 450 }, 1).x, startedAt: 35 });
    // With two stretches open he digs one of them.
    expect(recruit(field(round(EAST, [0, 1])), EAST).defenders[0]).toMatchObject({ doing: 'stretch', sx: 1020 });
    // And one who comes to the last open stretch on his way round does the same from its corner.
    const late = advanceTo(recruit(field(round(EAST, [0, 23])), turn(EAST, 23)), 29);
    expect(late.defenders[0]).toMatchObject({ doing: 'out', supply: 11, sx: 1090, sy: 450 });
  });

  it('moves outward too when he has walked a whole circle of dug ground', () => {
    let s = recruit(field(round(EAST)), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk' });
    s = advanceTo(s, 24 * 29 - 1);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk', turned: 23, lap: 23 });
    s = advanceTo(s, 24 * 29);
    expect(s.defenders[0]).toMatchObject({ x: 1020, y: 450, doing: 'out', quarry: 'w1', sx: 1090, sy: 450, turned: 0, lap: 0, supply: 12 });
  });

  it('leaves for good where his circle leaves the field, or there is no field outward of him', () => {
    // From the general's first post the circle is 614 units wide: its fifth corner is beyond the top edge.
    const home = { x: 223, y: 660 };
    expect(turn(home, 4).y).toBeGreaterThan(20);
    expect(turn(home, 5).y).toBeLessThan(20);
    const s = advanceTo(recruit(field(), home), 400);
    expect(s.defenders).toEqual([]);
    expect(s.works).toHaveLength(4);
    expect(s.works.every((w) => w.doneAt <= 400)).toBe(true);
    // A circle 420 units wide, dug all round but for one stretch at the bottom: there is no room 70 units below it.
    const low = { x: 800, y: 870 };
    expect(outward(low).y).toBeGreaterThan(880);
    let out = recruit(field(round(low, [0])), turn(low, 23));
    expect(out.defenders[0]).toMatchObject({ doing: 'walk' });
    out = advanceTo(out, 54);
    expect(out.defenders).toHaveLength(1);
    out = advanceTo(out, 55);
    expect(out.defenders).toEqual([]);
    expect(out.works).toHaveLength(23);
  });

  it('walks on to the corner when his stretch is filled in under him, and digs on from there none the poorer', () => {
    let s = advanceTo(recruit(field(), EAST), 10);
    s = advanceTo({ ...s, works: [] }, 11);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk', quarry: null, supply: 12, turned: 0 });
    s = advanceTo(s, 29);
    expect(s.defenders[0]).toMatchObject({ x: 1012.5, y: 506.9, doing: 'stretch', quarry: 'w2', supply: 12, turned: 1 });
  });

  it('leaves the other defenders and a field without him as they were', () => {
    const sentry: DefenderState = { id: 'd5', seat: 'bottom-1', kind: 'sentry', px: 300, py: 300, x: 300, y: 300, strikesAt: 0, quarry: null, health: 4, supply: 24 };
    const alone = advanceTo(field([], { defenders: [sentry] }), 50);
    const beside = advanceTo(recruit(field([], { defenders: [sentry] }), EAST), 50);
    expect(beside.defenders[0]).toEqual(alone.defenders[0]);
    expect(alone.works).toEqual([]);
    expect(alone.worksStarted).toBe(0);
  });
});
