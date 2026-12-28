import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, WorkState } from '$lib/game/state';
import type { DefenderState } from '$lib/game/state';
import { builtFraction, builtPart, distanceToSegment, DITCH, isDone, noticedWork, paceAt, slideAlong, standingWalls, WALL, wallStopping, withoutBuilders } from './rules';

beforeEach(resetSequence);

const ditch = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 100, health: 3, ...extra });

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
  it('slows a zombie within 14 units of its line to 0.4 of its speed', () => {
    expect(paceAt({ x: 614, y: 400 }, [ditch()], 100)).toBe(DITCH.slow);
    expect(paceAt({ x: 615, y: 400 }, [ditch()], 100)).toBe(1);
    expect(paceAt({ x: 600, y: 400 }, [], 100)).toBe(1);
  });
  it('is a ditch as far as it is dug, from the tick it is dug: a part-dug stretch slows a zombie in the dug part and not beyond', () => {
    // 200 units in 100 ticks: at tick 40 it is dug from 300 down to 380.
    expect(builtPart(ditch(), 40)).toEqual({ a: { x: 600, y: 300 }, b: { x: 600, y: 380 } });
    expect(builtPart(ditch(), 0)).toBeNull();
    expect(builtPart(ditch(), 100)).toEqual({ a: { x: 600, y: 300 }, b: { x: 600, y: 500 } });
    expect(paceAt({ x: 610, y: 350 }, [ditch()], 40)).toBe(DITCH.slow);
    expect(paceAt({ x: 600, y: 394 }, [ditch()], 40)).toBe(DITCH.slow);
    expect(paceAt({ x: 600, y: 395 }, [ditch()], 40)).toBe(1);
    expect(paceAt({ x: 600, y: 300 }, [ditch()], 0)).toBe(1);
    expect(paceAt({ x: 600, y: 300 }, [ditch()], 1)).toBe(DITCH.slow);
    // And a digger zombie notices the dug part, not the part still to dig.
    expect(noticedWork({ x: 650, y: 380 }, [ditch()], 'ditch', 40, 60)?.id).toBe('w1');
    expect(noticedWork({ x: 650, y: 480 }, [ditch()], 'ditch', 40, 60)).toBeNull();
    expect(noticedWork({ x: 650, y: 480 }, [ditch()], 'ditch', 100, 60)?.id).toBe('w1');
  });
  it('a wall is nothing until the whole stretch stands', () => {
    const wall = ditch({ kind: 'wall' });
    expect(builtPart(wall, 99)).toBeNull();
    expect(builtPart(wall, 100)).toEqual({ a: { x: 600, y: 300 }, b: { x: 600, y: 500 } });
    expect(noticedWork({ x: 650, y: 350 }, [wall], 'wall', 99, 60)).toBeNull();
    expect(noticedWork({ x: 650, y: 350 }, [wall], 'wall', 100, 60)?.id).toBe('w1');
  });
  it('makes a shambler crossing it take 0.48 units a tick where it took 1.2 (a shallow ditch, which it walks across)', () => {
    const start: GameState = {
      ...battle(),
      shallow: true,
      nextEmergence: Infinity,
      generals: [],
      hqs: [],
      works: [ditch()],
      zombies: [{ id: 'z1', kind: 'shambler', x: 574, y: 400, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0 }]
    };
    // Not yet dug as far as where it crosses, it is walked across at full speed.
    expect(advanceTo(start, 10).zombies[0].x).toBeCloseTo(586, 9);
    expect(advanceTo(start, 30).zombies[0].x).toBeCloseTo(610, 9);
    // Finished: ten ticks at full speed to its edge (586), then 0.48 a tick.
    const done = { ...start, works: [ditch({ doneAt: 0 })] };
    expect(advanceTo(done, 10).zombies[0].x).toBeCloseTo(586, 9);
    expect(advanceTo(done, 20).zombies[0].x).toBeCloseTo(590.8, 9);
  });
});

describe('withoutBuilders', () => {
  const builder = (kind: DefenderState['kind'], quarry: string): DefenderState => ({ id: 'd1', seat: 'bottom-1', kind, px: 0, py: 0, x: 0, y: 0, strikesAt: 0, quarry, health: 2, supply: 12 });
  it('cuts an unfinished ditch with no digger at it back to what was dug, and it is finished there and then', () => {
    expect(withoutBuilders([ditch()], [], 40)).toEqual([ditch({ by: 380, doneAt: 40 })]);
    expect(withoutBuilders([ditch({ ay: 300.4, by: 470.7, doneAt: 30 })], [], 7)).toEqual([ditch({ ay: 300.4, by: 340.1, doneAt: 7 })]);
    // With nothing dug of it yet there is nothing to leave.
    expect(withoutBuilders([ditch()], [], 0)).toEqual([]);
  });
  it('removes an unfinished wall with no builder at it', () => {
    expect(withoutBuilders([ditch({ kind: 'wall' })], [], 99)).toEqual([]);
  });
  it('leaves finished works, and works a builder is still at, as they were', () => {
    const works = [ditch({ doneAt: 40 }), ditch({ id: 'w2' }), ditch({ id: 'w3', kind: 'wall' })];
    const left = withoutBuilders(works, [builder('ditcher', 'w2'), { ...builder('waller', 'w3'), id: 'd2' }], 40);
    expect(left).toEqual(works);
    expect(left[1]).toBe(works[1]);
    // A fighter after a zombie that happens to be numbered like the work is not building it.
    expect(withoutBuilders([ditch({ kind: 'wall' })], [builder('sentry', 'w1')], 40)).toEqual([]);
  });
});

describe('a wall', () => {
  const wall = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 0, health: 5, ...extra });
  const lone = (x: number, y: number, extra: Partial<GameState> = {}): GameState => ({
    ...battle(),
    nextEmergence: Infinity,
    generals: [],
    hqs: [],
    works: [wall()],
    zombies: [{ id: 'z1', kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0 }],
    ...extra
  });

  it('is raised at 1 unit a tick, keeps a zombie 19 units off its line, and is broken down with 5 blows', () => {
    expect(WALL).toEqual({ rate: 1, width: 14, clearance: 19, health: 5 });
  });
  it('stands only once it is finished', () => {
    const works = [wall({ doneAt: 50 }), ditch({ doneAt: 0 })];
    expect(standingWalls(works, 49)).toEqual([]);
    expect(standingWalls(works, 50)).toEqual([works[0]]);
  });
  it('stops a step that would bring a zombie within 19 units of its line', () => {
    const w = [wall()];
    expect(wallStopping({ x: 579.5, y: 400 }, { x: 580.7, y: 400 }, w)).toBeNull();
    expect(wallStopping({ x: 580.5, y: 400 }, { x: 581.7, y: 400 }, w)).toBe(w[0]);
    // Past its end the wall is not in the way.
    expect(wallStopping({ x: 580.5, y: 530 }, { x: 581.7, y: 530 }, w)).toBeNull();
  });
  it('lets a zombie that is already against it move along it or away', () => {
    const w = [wall()];
    expect(wallStopping({ x: 590, y: 400 }, { x: 590, y: 401.2 }, w)).toBeNull();
    expect(wallStopping({ x: 590, y: 400 }, { x: 588.8, y: 400 }, w)).toBeNull();
    expect(wallStopping({ x: 590, y: 400 }, { x: 591.2, y: 400 }, w)).toBe(w[0]);
  });
  it('sends a stopped zombie along it towards the end that is the shorter way round', () => {
    const w = wall();
    expect(slideAlong({ x: 581, y: 450 }, w, 1.2, { x: 700, y: 450 }, [w])).toEqual({ x: 581, y: 451.2 });
    expect(slideAlong({ x: 581, y: 350 }, w, 1.2, { x: 700, y: 350 }, [w])).toEqual({ x: 581, y: 348.8 });
  });
  it('leaves a zombie where it is when a second wall closes that way', () => {
    const w = wall();
    const across = wall({ id: 'w2', ax: 500, ay: 470, bx: 600, by: 470 });
    expect(slideAlong({ x: 581, y: 450 }, w, 1.2, { x: 700, y: 450 }, [w, across])).toEqual({ x: 581, y: 450 });
  });
  it('turns a wandering zombie back: it stops at the wall and takes a new heading', () => {
    // Walking right at 1.2 a tick from 570: stopped once the next step would pass 581.
    const s = advanceTo(lone(570, 400), 10);
    expect(s.zombies[0].x).toBeCloseTo(580.8, 9);
    expect(s.zombies[0].legEnds).toBe(10);
    const later = advanceTo(s, 200);
    expect(later.zombies[0].x).toBeLessThanOrEqual(581);
  });
  it('does not stop anything while it is still going up', () => {
    const s = advanceTo(lone(570, 400, { works: [wall({ doneAt: 999 })] }), 30);
    expect(s.zombies[0].x).toBeCloseTo(606, 9);
  });
  it('makes a zombie that has noticed a headquarters behind it go round the end', () => {
    // The bottom headquarters is at (223, 750). A wall lies across the straight way down to it.
    const b = battle();
    const start = lone(223, 620, { hqs: b.hqs, works: [wall({ ax: 163, ay: 650, bx: 263, by: 650 })] });
    let s = advanceTo(start, 1);
    expect(s.zombies[0].mood).toBe('approach');
    s = advanceTo(s, 40);
    // Against the wall, it has gone sideways along it and not through.
    expect(s.zombies[0].y).toBeLessThanOrEqual(631);
    expect(s.zombies[0].x).toBeGreaterThan(223);
    s = advanceTo(s, 200);
    expect(s.zombies[0].mood).toBe('attack');
    expect(s.zombies[0].y).toBeGreaterThan(650);
  });
});
