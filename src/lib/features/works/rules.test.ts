import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, WorkState } from '$lib/game/state';
import { builtFraction, distanceToSegment, DITCH, isDone, paceAt, workBlocked, workEnd } from './rules';

beforeEach(resetSequence);

const ditch = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 100, ...extra });

describe('where a work ends', () => {
  it('is the point tapped when that is within its greatest length', () => {
    expect(workEnd('ditch', { x: 100, y: 100 }, { x: 100, y: 300 })).toEqual({ x: 100, y: 300 });
  });
  it('is 260 units towards a point further off', () => {
    expect(workEnd('ditch', { x: 100, y: 100 }, { x: 700, y: 100 })).toEqual({ x: 360, y: 100 });
  });
  it('is nowhere for a point nearer than 40 units', () => {
    expect(workEnd('ditch', { x: 100, y: 100 }, { x: 139, y: 100 })).toBeNull();
    expect(workEnd('ditch', { x: 100, y: 100 }, { x: 140, y: 100 })).toEqual({ x: 140, y: 100 });
  });
});

describe('building', () => {
  it('goes from nothing at the start to all of it at the tick it is done', () => {
    const w = ditch({ startedAt: 100, doneAt: 200 });
    expect([100, 150, 199, 200, 900].map((t) => builtFraction(w, t))).toEqual([0, 0.5, 0.99, 1, 1]);
    expect(isDone(w, 199)).toBe(false);
    expect(isDone(w, 200)).toBe(true);
  });
});

describe('distanceToSegment', () => {
  it('is measured to the nearest point of the segment, its ends included', () => {
    const a = { x: 0, y: 0 };
    const b = { x: 100, y: 0 };
    expect(distanceToSegment({ x: 50, y: 30 }, a, b)).toBe(30);
    expect(distanceToSegment({ x: -30, y: 40 }, a, b)).toBe(50);
    expect(distanceToSegment({ x: 130, y: 40 }, a, b)).toBe(50);
    expect(distanceToSegment({ x: 5, y: 5 }, a, a)).toBeCloseTo(Math.hypot(5, 5), 12);
  });
});

describe('a ditch', () => {
  it('slows a zombie within 14 units of its line to 0.4 of its speed, once it is finished', () => {
    expect(paceAt({ x: 614, y: 400 }, [ditch()], 100)).toBe(DITCH.slow);
    expect(paceAt({ x: 615, y: 400 }, [ditch()], 100)).toBe(1);
    expect(paceAt({ x: 600, y: 400 }, [ditch()], 99)).toBe(1);
    expect(paceAt({ x: 600, y: 400 }, [], 100)).toBe(1);
  });
  it('makes a shambler crossing it take 0.48 units a tick where it took 1.2', () => {
    const start: GameState = {
      ...battle(),
      nextEmergence: Infinity,
      generals: [],
      hqs: [],
      works: [ditch()],
      zombies: [{ id: 'z1', kind: 'shambler', x: 574, y: 400, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, strikesAt: 0 }]
    };
    // Unfinished, it is walked across at full speed.
    expect(advanceTo(start, 10).zombies[0].x).toBeCloseTo(586, 9);
    // Finished: ten ticks at full speed to its edge (586), then 0.48 a tick.
    const done = { ...start, works: [ditch({ doneAt: 0 })] };
    expect(advanceTo(done, 10).zombies[0].x).toBeCloseTo(586, 9);
    expect(advanceTo(done, 20).zombies[0].x).toBeCloseTo(590.8, 9);
  });
});

describe('workBlocked', () => {
  it('is coins when the purse is short, out when the general is, and otherwise nothing', () => {
    const s = battle();
    expect(workBlocked(s, 'bottom-1', 'ditch')).toBeNull();
    expect(workBlocked({ ...s, purses: { 'bottom-1': 4 } }, 'bottom-1', 'ditch')).toBe('coins');
    expect(workBlocked({ ...s, generals: [{ ...s.generals[0], outUntil: 50 }] }, 'bottom-1', 'ditch')).toBe('out');
  });
});
