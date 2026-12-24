import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, WorkState } from '$lib/game/state';
import { cutOff, RUBBLE_TICKS, stepWorks } from './paths';

beforeEach(resetSequence);

const wall = (id: string, ax: number, ay: number, bx: number, by: number, doneAt = 0): WorkState => ({ id, seat: 'bottom-1', kind: 'wall', ax, ay, bx, by, startedAt: 0, doneAt, health: 5 });
// A triangle round the hole at (800, 450), each side 190 units.
const ring = (doneAt = 0) => [wall('w1', 705, 505, 895, 505, doneAt), wall('w2', 800, 340, 705, 505, doneAt), wall('w3', 895, 505, 800, 340, doneAt)];
const quiet = (extra: Partial<GameState>): GameState => ({ ...battle(1234, ['bottom-1', 'left-1']), nextEmergence: Infinity, ...extra });

describe('cutOff', () => {
  const hqs = battle(1234, ['bottom-1', 'left-1']).hqs;
  it('is nobody on an open field or behind a single wall', () => {
    expect(cutOff([], hqs)).toEqual([]);
    expect(cutOff([wall('w1', 700, 500, 900, 500)], hqs)).toEqual([]);
  });
  it('is every headquarters when the hole is walled in', () => {
    expect(cutOff(ring(), hqs).map((h) => h.seat)).toEqual(['bottom-1', 'left-1']);
  });
  it('is nobody while one side of the ring is missing, or has a gap a zombie can pass', () => {
    expect(cutOff(ring().slice(0, 2), hqs)).toEqual([]);
    // The third side stops 60 units short of the corner: a gap wider than twice the clearance.
    expect(cutOff([...ring().slice(0, 2), wall('w3', 895, 505, 830, 392)], hqs)).toEqual([]);
  });
  it('counts a gap narrower than a zombie as closed', () => {
    // The third side stops 20 units short of the corner.
    expect(cutOff([...ring().slice(0, 2), wall('w3', 895, 505, 810, 357)], hqs)).toHaveLength(2);
  });
  it('is the one headquarters fenced in against the edge of the field, and not the other', () => {
    // The left headquarters is at (150, 450): a box round it from the edge and back.
    const box = [wall('a', 0, 330, 190, 330), wall('b', 190, 330, 290, 450), wall('c', 290, 450, 190, 570), wall('d', 190, 570, 0, 570)];
    expect(cutOff(box, hqs).map((h) => h.seat)).toEqual(['left-1']);
    expect(cutOff(box.slice(0, 3), hqs)).toEqual([]);
  });
  it('ignores a fallen headquarters', () => {
    expect(cutOff(ring(), hqs.map((h) => ({ ...h, health: 0 })))).toEqual([]);
  });
});

describe('a wall that seals the zombies off', () => {
  it('crumbles on the tick it is finished and leaves rubble; the walls before it stand', () => {
    const start = quiet({ works: [...ring().slice(0, 2), wall('w3', 895, 505, 800, 340, 50)] });
    expect(advanceTo(start, 49).works).toHaveLength(3);
    const s = advanceTo(start, 50);
    expect(s.works.map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(s.rubble).toEqual([{ id: 'w3', seat: 'bottom-1', ax: 895, ay: 505, bx: 800, by: 340, at: 50 }]);
  });
  it('is the earlier-started one when two finish the ring on the same tick', () => {
    const s = advanceTo(quiet({ works: ring(30).map((w, i) => (i === 0 ? { ...w, doneAt: 0 } : w)) }), 30);
    expect(s.works.map((w) => w.id)).toEqual(['w1', 'w3']);
    expect(s.rubble.map((r) => r.id)).toEqual(['w2']);
  });
  it('stands when it seals nothing', () => {
    const s = advanceTo(quiet({ works: [wall('w1', 705, 505, 895, 505, 20)] }), 20);
    expect(s.works).toHaveLength(1);
    expect(s.rubble).toEqual([]);
  });
  it('has its rubble cleared away after 100 ticks', () => {
    const start = quiet({ tick: 0, rubble: [{ id: 'w3', seat: 'bottom-1', ax: 895, ay: 505, bx: 800, by: 340, at: 50 }] });
    expect(advanceTo(start, 50 + RUBBLE_TICKS - 1).rubble).toHaveLength(1);
    expect(advanceTo(start, 50 + RUBBLE_TICKS).rubble).toEqual([]);
  });
  it('changes nothing on a tick when no wall is finished', () => {
    const s = { ...quiet({ works: ring().slice(0, 2) }), tick: 7 };
    expect(stepWorks(s)).toBe(s);
  });
});
