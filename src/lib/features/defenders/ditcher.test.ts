import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce, reduceOne } from '$lib/game/reduce';
import type { DefenderState, GameState, WorkState } from '$lib/game/state';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { corner } from '$features/works/rings';
import { COST, DEFENDER_KINDS, DITCHER, isBuilder, price, recruitBlocked } from './rules';

beforeEach(resetSequence);

/** A ditch digger standing at a corner of the rings with nothing dug yet, about to decide what to do there. */
const digger = (ring: number, sector: number, extra: Partial<DefenderState> = {}): DefenderState => {
  const at = corner(ring, sector);
  return { id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: at.x, py: at.y, x: at.x, y: at.y, strikesAt: 0, quarry: null, health: 2, supply: 12, ring, sector, ...extra };
};
/** A stretch of ditch already dug. */
const dug = (ring: number, sector: number, extra: Partial<WorkState> = {}): WorkState => {
  const a = corner(ring, sector);
  const b = corner(ring, sector + 1);
  return { id: `x${ring}-${sector}`, seat: 'top-1', kind: 'ditch', ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: 0, doneAt: 0, health: 3, ring, sector, ...extra };
};
/** A battle with the hole silenced and no zombies. */
const field = (defenders: DefenderState[], works: WorkState[] = [], extra: Partial<GameState> = {}): GameState => ({ ...battle(), nextEmergence: Infinity, defenders, works, ...extra });

describe('a ditch digger', () => {
  it('costs 5 coins, has health 2 and digs 12 stretches: he is a builder, and the builders are the last of the kinds on the rail', () => {
    expect(DITCHER).toMatchObject({ cost: 5, health: 2, supply: 12, speed: 2.5 });
    expect(COST.ditcher).toBe(5);
    expect(DEFENDER_KINDS.slice(-2)).toEqual(['ditcher', 'waller']);
    expect(DEFENDER_KINDS.filter(isBuilder)).toEqual(['ditcher', 'waller']);
  });

  it('is recruited where the general stands, bound for the nearest corner of the rings, and the next costs a coin more', () => {
    const started = [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
    const s = reduce([...started, event('defender/recruited', { seat: 'bottom-1', kind: 'ditcher', tick: 0 })]);
    expect(s.diagnostics).toEqual([]);
    expect(s.defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: null, health: 2, supply: 12, ring: 6, sector: 11 }]);
    expect(s.purses['bottom-1']).toBe(5);
    expect(price({ ...s, flatPrices: false }, 'bottom-1', 'ditcher')).toBe(6);
    // A fighter has no corner.
    expect(reduceOne(s, event('defender/recruited', { seat: 'bottom-1', kind: 'sentry', tick: 0 })).defenders[1]).not.toHaveProperty('ring');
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

  it('walks to his corner at 2.5 units a tick and starts on the stretch ahead the tick he gets there', () => {
    // From (223, 660) to corner 11 of ring 6 at (182, 616): 60.1 units, 25 ticks.
    const start = field([digger(6, 11, { x: 223, y: 660 })]);
    let s = advanceTo(start, 1);
    expect(Math.hypot(s.defenders[0].x - 223, s.defenders[0].y - 660)).toBeCloseTo(2.5, 6);
    s = advanceTo(s, 24);
    expect(s.works).toEqual([]);
    expect(s.defenders[0]).toMatchObject({ quarry: null, supply: 12 });
    s = advanceTo(s, 25);
    expect(s.defenders[0]).toMatchObject({ x: 182, y: 616, quarry: 'w1', supply: 12, ring: 6, sector: 11 });
    // The stretch runs to the next corner, 167.5 units off, dug at 2 units a tick.
    expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 182, ay: 616, bx: 160, by: 450, startedAt: 25, doneAt: 109, health: 3, ring: 6, sector: 11 }]);
    expect(s.worksStarted).toBe(1);
  });

  it('stands at the end of what is dug, and at the far corner goes on to the next stretch the same tick, one stretch the poorer', () => {
    let s = advanceTo(field([digger(0, 0)]), 1);
    expect(s.works[0]).toMatchObject({ id: 'w1', ax: 1020, ay: 450, bx: 1013, by: 507, startedAt: 1, doneAt: 30, ring: 0, sector: 0 });
    s = advanceTo(s, 15.5 + 0.5);
    const half = (16 - 1) / 29;
    expect(s.defenders[0].x).toBeCloseTo(1020 - 7 * half, 9);
    expect(s.defenders[0].y).toBeCloseTo(450 + 57 * half, 9);
    expect(s.defenders[0]).toMatchObject({ quarry: 'w1', supply: 12, sector: 0 });
    s = advanceTo(s, 29);
    expect(s.works).toHaveLength(1);
    s = advanceTo(s, 30);
    expect(s.defenders[0]).toMatchObject({ x: 1013, y: 507, quarry: 'w2', supply: 11, ring: 0, sector: 1 });
    expect(s.works[1]).toMatchObject({ id: 'w2', ax: 1013, ay: 507, startedAt: 30, ring: 0, sector: 1 });
  });

  it('digs 12 stretches, half the way round, and leaves with the last: the ditch stays', () => {
    let s = advanceTo(field([digger(0, 0)]), 400);
    expect(s.defenders).toEqual([]);
    expect(s.works.map((w) => w.sector)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(s.works.every((w) => w.ring === 0 && s.tick >= w.doneAt)).toBe(true);
    expect({ x: s.works[11].bx, y: s.works[11].by }).toEqual(corner(0, 12));
    // The tick before his last stretch is done he is still there, with one left in him.
    const last = s.works[11].doneAt;
    s = advanceTo(field([digger(0, 0)]), last - 1);
    expect(s.defenders[0]).toMatchObject({ supply: 1, quarry: 'w12' });
    expect(advanceTo(s, last).defenders).toEqual([]);
  });

  it('moves out to the next ring where the stretch ahead is dug or being dug, building nothing on the way and spending nothing', () => {
    let s = advanceTo(field([digger(0, 0)], [dug(0, 0, { doneAt: 9999 })]), 1);
    expect(s.defenders[0]).toMatchObject({ x: 1020, y: 450, ring: 1, sector: 0, quarry: null, supply: 12 });
    // 70 units out at 2.5 a tick: there on tick 29, and digging.
    s = advanceTo(s, 28);
    expect(s.defenders[0].x).toBeCloseTo(1020 + 27 * 2.5, 9);
    expect(s.works).toHaveLength(1);
    s = advanceTo(s, 29);
    expect(s.defenders[0]).toMatchObject({ x: 1090, y: 450, ring: 1, sector: 0, quarry: 'w1', supply: 12 });
    expect(s.works[1]).toMatchObject({ ring: 1, sector: 0, ax: 1090, ay: 450, startedAt: 29 });
  });

  it('never closes a ring: at the last open stretch he moves outward, leaving a way through', () => {
    const all = Array.from({ length: 23 }, (_, j) => dug(0, j));
    const s = advanceTo(field([digger(0, 23)], all), 1);
    expect(s.defenders[0]).toMatchObject({ ring: 1, sector: 23, quarry: null });
    expect(s.works).toHaveLength(23);
    // With two stretches open he digs one of them.
    expect(advanceTo(field([digger(0, 22)], all.slice(0, 22)), 1).defenders[0]).toMatchObject({ ring: 0, sector: 22, quarry: 'w1' });
  });

  it('of two at one corner on one tick, the first digs and the second moves outward', () => {
    const s = advanceTo(field([digger(0, 0), digger(0, 0, { id: 'd2' })]), 1);
    expect(s.defenders.map((d) => [d.id, d.ring, d.quarry])).toEqual([['d1', 0, 'w1'], ['d2', 1, null]]);
    expect(s.works).toHaveLength(1);
  });

  it('leaves for good where the field ends ahead of him, or outward of him', () => {
    // Ring 6 leaves the field after corner 14: three stretches from corner 11, and he is gone with supply to spare.
    const s = advanceTo(field([digger(6, 11)]), 300);
    expect(s.defenders).toEqual([]);
    expect(s.works.map((w) => w.sector)).toEqual([11, 12, 13]);
    // Corner 6 of ring 3 is the last before the bottom edge: with the stretch ahead dug there is no ring to move out to.
    const out = advanceTo(field([digger(3, 6)], [dug(3, 6)]), 1);
    expect(out.defenders).toEqual([]);
    expect(out.works).toHaveLength(1);
  });

  it('goes on from the far corner when his stretch is gone from under him', () => {
    let s = advanceTo(field([digger(0, 0)]), 10);
    s = advanceTo({ ...s, works: [] }, 11);
    expect(s.defenders[0]).toMatchObject({ x: 1013, y: 507, sector: 1, supply: 11, quarry: 'w2' });
  });

  it('leaves the other defenders and a field without him as they were', () => {
    const sentry: DefenderState = { id: 'd5', seat: 'bottom-1', kind: 'sentry', px: 300, py: 300, x: 300, y: 300, strikesAt: 0, quarry: null, health: 4, supply: 24 };
    const alone = advanceTo(field([sentry]), 50);
    const beside = advanceTo(field([sentry, digger(0, 0)]), 50);
    expect(beside.defenders[0]).toEqual(alone.defenders[0]);
    expect(alone.works).toEqual([]);
    expect(alone.worksStarted).toBe(0);
  });
});
