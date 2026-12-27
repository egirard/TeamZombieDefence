import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce, reduceOne } from '$lib/game/reduce';
import type { GameState, WorkState } from '$lib/game/state';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { turn } from '$features/works/rings';
import { COST, DEARER, HEALTH, isBuilder, price, recruitBlocked, SUPPLY, WALLER } from './rules';

beforeEach(resetSequence);

/** Due right of the hole, 220 units out: the circle from here lies wholly on the field, and its stretches are 57.4 units long. */
const EAST = { x: 1020, y: 450 };
/** Stretch `k` of the circle from `start`, standing (or, with `kind`, dug). */
const built = (start: { x: number; y: number }, k: number, extra: Partial<WorkState> = {}): WorkState => {
  const a = turn(start, k);
  const b = turn(start, k + 1);
  return { id: `x${k}`, seat: 'top-1', kind: 'wall', ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: 0, doneAt: 0, health: 5, ...extra };
};
/** A battle with the hole silenced, no zombies, and coins to spare. */
const field = (works: WorkState[] = [], extra: Partial<GameState> = {}): GameState => ({ ...battle(), nextEmergence: Infinity, purses: { 'bottom-1': 999 }, works, ...extra });
/** The seat's general recruits a wall builder at `p`, on the tick the battle is at. */
const recruit = (s: GameState, p: { x: number; y: number }): GameState =>
  reduceOne({ ...s, generals: [{ ...s.generals[0], x: p.x, y: p.y, tx: p.x, ty: p.y }] }, event('defender/recruited', { seat: 'bottom-1', kind: 'waller', tick: s.tick }));

describe('a wall builder', () => {
  it('costs 8 coins and 2 more each time, has health 2 and raises 12 stretches: a builder', () => {
    expect(WALLER).toMatchObject({ cost: 8, health: 2, supply: 12, speed: 2.5 });
    expect([COST.waller, DEARER.waller, HEALTH.waller, SUPPLY.waller]).toEqual([8, 2, 2, 12]);
    expect(isBuilder('waller')).toBe(true);
  });

  it('starts his first stretch on the tick he is recruited, where the general stands, on the circle round the hole through that spot', () => {
    const started = [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
    const s = reduce([...started, event('defender/recruited', { seat: 'bottom-1', kind: 'waller', tick: 0 })]);
    expect(s.diagnostics).toEqual([]);
    expect(s.defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'waller', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 223, sy: 660, turned: 0, lap: 0, doing: 'stretch' }]);
    // 160.3 units at 1 a tick: half the pace of a ditch.
    expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 223, ay: 660, bx: 188.3, by: 503.5, startedAt: 0, doneAt: 161, health: 5 }]);
    expect(s.purses['bottom-1']).toBe(2);
    expect(price({ ...s, flatPrices: false }, 'bottom-1', 'waller')).toBe(10);
    expect(recruitBlocked(s, 'bottom-1', 'waller')).toBe('coins');
  });

  it('raises the stretch ahead at 1 unit a tick, standing at the end of what is built, and goes on from its far corner one stretch the poorer', () => {
    let s = recruit(field(), EAST);
    expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 1020, ay: 450, bx: 1012.5, by: 506.9, startedAt: 0, doneAt: 58, health: 5 }]);
    s = advanceTo(s, 29);
    expect(s.defenders[0].x).toBeCloseTo(1020 - 7.5 * 0.5, 9);
    expect(s.defenders[0].y).toBeCloseTo(450 + 56.9 * 0.5, 9);
    s = advanceTo(s, 58);
    expect(s.defenders[0]).toMatchObject({ x: 1012.5, y: 506.9, quarry: 'w2', supply: 11, turned: 1 });
    expect(s.works[1]).toMatchObject({ kind: 'wall', ax: 1012.5, ay: 506.9, startedAt: 58 });
  });

  it('raises 12 stretches, half the way round, and leaves with the last: the wall stands', () => {
    const s = advanceTo(recruit(field(), EAST), 800);
    expect(s.defenders).toEqual([]);
    expect(s.works.map((w) => [w.kind, w.ax, w.ay])).toEqual(Array.from({ length: 12 }, (_, k) => ['wall', turn(EAST, k).x, turn(EAST, k).y]));
    expect(s.rubble).toEqual([]);
  });

  it('walks a stretch where a wall stands or is going up, at the pace he builds at and for nothing, and takes no notice of a ditch there', () => {
    let s = recruit(field([built(EAST, 0, { doneAt: 9999 })]), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'walk', quarry: null, supply: 12 });
    s = advanceTo(s, 20);
    expect(Math.hypot(s.defenders[0].x - 1020, s.defenders[0].y - 450)).toBeCloseTo(20, 9);
    expect(s.works).toHaveLength(1);
    s = advanceTo(s, 58);
    expect(s.defenders[0]).toMatchObject({ x: 1012.5, y: 506.9, doing: 'stretch', quarry: 'w1', supply: 12, turned: 1 });
    const over = recruit(field([built(EAST, 0, { kind: 'ditch' })]), EAST);
    expect(over.defenders[0]).toMatchObject({ doing: 'stretch', quarry: 'w1' });
    expect(over.works.map((w) => w.kind)).toEqual(['ditch', 'wall']);
  });

  it('never closes a circle: at the last open stretch he walks 70 units outward, building nothing, and starts a new circle there', () => {
    const all = Array.from({ length: 23 }, (_, k) => built(EAST, k + 1));
    let s = recruit(field(all), EAST);
    expect(s.defenders[0]).toMatchObject({ doing: 'out', quarry: null, sx: 1090, sy: 450, turned: 0, supply: 12 });
    expect(s.works).toHaveLength(23);
    // 70 units at 2.5 a tick: there on tick 28, and building.
    s = advanceTo(s, 27);
    expect(s.defenders[0].x).toBeCloseTo(1020 + 27 * 2.5, 9);
    expect(s.works).toHaveLength(23);
    s = advanceTo(s, 28);
    expect(s.defenders[0]).toMatchObject({ x: 1090, y: 450, doing: 'stretch', quarry: 'w1', supply: 12 });
    expect(s.works.at(-1)).toMatchObject({ kind: 'wall', ax: 1090, ay: 450, startedAt: 28 });
  });

  it('moves outward too when he has walked a whole circle of wall', () => {
    const all = Array.from({ length: 24 }, (_, k) => built(EAST, k));
    const s = advanceTo(recruit(field(all, { hqs: [] }), EAST), 24 * 58);
    expect(s.defenders[0]).toMatchObject({ x: 1020, y: 450, doing: 'out', quarry: null, sx: 1090, sy: 450, supply: 12 });
    expect(s.works).toHaveLength(24);
  });

  it('is a stretch the poorer for one that crumbled as he finished it, and goes on from its far corner', () => {
    // A box round the bottom headquarters at (223, 750), open only where his first stretch runs: it would shut it.
    const b = { x: 182, y: 616 };
    const c = turn(b, 1);
    expect(c).toEqual({ x: 160.1, y: 450.4 });
    const side = (id: string, ax: number, ay: number, bx: number, by: number): WorkState => ({ id, seat: 'top-1', kind: 'wall', ax, ay, bx, by, startedAt: 0, doneAt: 0, health: 5 });
    const box = [side('a', 0, c.y, c.x, c.y), side('b', b.x, b.y, 420, b.y), side('c', 420, b.y, 420, 900)];
    let s = recruit(field(box), b);
    const done = s.works.at(-1)!.doneAt;
    s = advanceTo(s, done);
    expect(s.rubble.map((r) => r.id)).toEqual(['w1']);
    expect(s.works.filter((w) => w.id === 'w1')).toEqual([]);
    expect(s.defenders[0]).toMatchObject({ x: 160.1, y: 450.4, supply: 11, turned: 1, quarry: 'w2' });
  });
});
