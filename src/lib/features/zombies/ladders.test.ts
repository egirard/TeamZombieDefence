import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { GameState, HqState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { WALL } from '$features/works/rules';
import { atLadder, climb, crosses, ladderOver, LADDER_REACH, laddersUp } from './ladders';
import { kindOf, LADDER, SHAMBLER, TIER_WAVES } from './sim';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 0, dy: 1, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const ladder = (x: number, y: number, extra: Partial<ZombieState> = {}) => zombie('z1', x, y, { kind: 'ladder', ...extra });
/** A wall from (600, 300) down to (600, 500), standing from tick 0 unless told otherwise. */
const wall = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 0, health: 5, ...extra });
/** A headquarters to the left of the wall, for zombies on its right to make for. */
const hq: HqState = { seat: 'bottom-1', x: 520, y: 400, health: 20 };
const field = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  works,
  ...extra
});
const up = { id: 'z1', wall: 'w1', x: 600, y: 400, zx: 620, zy: 400 };

describe('ladder zombies', () => {
  it('are a shambler that is a little quicker, notices at 140 units, is worth 4 coins, and bridges walls', () => {
    expect(LADDER).toEqual({ ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, bridges: true });
    expect(LADDER_REACH).toBe(30);
  });
  it('come with the seventh wave only, the first zombie of it and every fifth after', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => kindOf(TIER_WAVES[7 - 1], i))).toEqual(['ladder', 'stalker', 'brute', 'digger', 'breaker', 'ladder']);
    for (let wave = 1; wave <= 6; wave++) expect(TIER_WAVES[wave - 1].mix).not.toContain('ladder');
  });
  it('walk straight to the nearest point of a standing wall within 140 units, stop 20 units from its line and stay', () => {
    let s = advanceTo(field([ladder(730, 400)], [wall()]), 10);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', y: 400 });
    s = advanceTo(s, 100);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', x: 620, y: 400, strikesAt: 0 });
    s = advanceTo(s, 400);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', x: 620, y: 400 });
    expect(s.works[0].health).toBe(5);
  });
  it('take no notice of a wall being built, or of a ditch', () => {
    expect(advanceTo(field([ladder(700, 400)], [wall({ doneAt: 99 })]), 1).zombies[0].mood).toBe('wander');
    expect(advanceTo(field([ladder(700, 400)], [wall({ kind: 'ditch', health: 3 })]), 1).zombies[0].mood).toBe('wander');
  });
});

describe('laddersUp', () => {
  it('is a ladder for each ladder zombie in place at a standing wall, crossing at the nearest point of its line', () => {
    expect(laddersUp([ladder(620, 400, { mood: 'attack' })], [wall()])).toEqual([up]);
  });
  it('has none for one still walking up, one in a net, one away from any wall, or a zombie of another kind', () => {
    expect(laddersUp([ladder(640, 400, { mood: 'approach' })], [wall()])).toEqual([]);
    expect(laddersUp([ladder(620, 400, { mood: 'attack', heldUntil: 50 })], [wall()])).toEqual([]);
    expect(laddersUp([ladder(700, 400, { mood: 'attack' })], [wall()])).toEqual([]);
    expect(laddersUp([ladder(620, 400, { mood: 'attack', kind: 'breaker' })], [wall()])).toEqual([]);
    expect(laddersUp([ladder(620, 400, { mood: 'attack' })], [])).toEqual([]);
  });
});

describe('crosses', () => {
  const a = { x: 600, y: 300 };
  const b = { x: 600, y: 500 };
  it('is true when the way goes through the segment', () => {
    expect(crosses({ x: 700, y: 400 }, { x: 500, y: 400 }, a, b)).toBe(true);
  });
  it('is false when it stays on one side or passes beyond an end', () => {
    expect(crosses({ x: 700, y: 400 }, { x: 650, y: 300 }, a, b)).toBe(false);
    expect(crosses({ x: 700, y: 600 }, { x: 500, y: 600 }, a, b)).toBe(false);
  });
});

describe('ladderOver and atLadder', () => {
  it('finds the nearest ladder over the wall for a zombie whose way lies across it', () => {
    const lower = { ...up, id: 'z9', y: 480, zy: 480 };
    expect(ladderOver({ x: 640, y: 470 }, { x: 480, y: 400 }, wall(), [up, lower])).toBe(lower);
    expect(ladderOver({ x: 640, y: 320 }, { x: 480, y: 400 }, wall(), [up, lower])).toBe(up);
  });
  it('finds none over another wall, or when the wall is only beside the way', () => {
    expect(ladderOver({ x: 640, y: 400 }, { x: 480, y: 400 }, wall({ id: 'w2' }), [up])).toBeNull();
    expect(ladderOver({ x: 640, y: 400 }, { x: 640, y: 200 }, wall(), [up])).toBeNull();
  });
  it('a zombie is at a ladder within 30 units of where it crosses', () => {
    expect(atLadder({ x: 619, y: 423 }, wall(), [up])).toBe(true);
    expect(atLadder({ x: 619, y: 424 }, wall(), [up])).toBe(false);
    expect(atLadder({ x: 619, y: 400 }, wall({ id: 'w2' }), [up])).toBe(false);
  });
});

describe('climb', () => {
  it('further off than its reach, is a step along the wall towards the ladder', () => {
    expect(climb({ x: 619, y: 340 }, up, wall(), 1.2, [wall()])).toEqual({ x: 619, y: 341.2 });
    expect(climb({ x: 619, y: 470 }, up, wall(), 1.2, [wall()])).toEqual({ x: 619, y: 468.8 });
  });
  it('within reach, is a step straight at the place it crosses, and no further than that', () => {
    expect(climb({ x: 619, y: 400 }, up, wall(), 1.2, [wall()])).toEqual({ x: 617.8, y: 400 });
    expect(climb({ x: 601, y: 400 }, up, wall(), 1.2, [wall()])).toEqual({ x: 600, y: 400 });
  });
  it('is not made when another wall stops it', () => {
    const second = wall({ id: 'w2', ax: 590, ay: 380, bx: 680, by: 380 });
    expect(climb({ x: 619, y: 360 }, up, wall(), 1.2, [wall(), second])).toBeNull();
  });
});

describe('a wall with a ladder against it', () => {
  /** How far left a shambler making for the headquarters beyond the wall has got by `tick`. */
  const reached = (zombies: ZombieState[], tick: number) => advanceTo(field(zombies, [wall()], { hqs: [hq] }), tick).zombies.find((z) => z.id === 'z2')!;

  it('is climbed by a zombie with a target beyond it: along to the ladder, over, and on', () => {
    // Without a ladder it must go round the end at y = 500, 62 units down and back up.
    const round = reached([zombie('z2', 625, 440)], 40);
    expect(round.x).toBeGreaterThanOrEqual(600 + WALL.clearance - 1e-9);
    const over = reached([ladder(620, 400, { mood: 'attack' }), zombie('z2', 625, 440)], 80);
    expect(over.x).toBeLessThan(600 - WALL.clearance);
    expect(reached([ladder(620, 400, { mood: 'attack' }), zombie('z2', 625, 440)], 120)).toMatchObject({ mood: 'attack' });
  });
  it('is climbed from the far side as well', () => {
    const s = advanceTo(field([ladder(620, 400, { mood: 'attack' }), zombie('z2', 575, 440)], [wall()], { hqs: [{ ...hq, x: 680 }] }), 80);
    expect(s.zombies[1].x).toBeGreaterThan(600 + WALL.clearance);
  });
  it('stops them again once the ladder zombie is cut down or netted', () => {
    expect(reached([zombie('z2', 625, 440)], 40).x).toBeGreaterThanOrEqual(600 + WALL.clearance - 1e-9);
    expect(reached([ladder(620, 400, { mood: 'attack', heldUntil: 500 }), zombie('z2', 625, 440)], 40).x).toBeGreaterThanOrEqual(600 + WALL.clearance - 1e-9);
  });
  it('lets a wanderer at the ladder wander over, and turns one away anywhere else', () => {
    const wander = (y: number) => advanceTo(field([ladder(620, 400, { mood: 'attack' }), zombie('z2', 630, y, { dx: -1, dy: 0 })], [wall()]), 40).zombies[1].x;
    expect(wander(410)).toBeCloseTo(630 - 40 * 1.2, 9);
    expect(wander(460)).toBeGreaterThanOrEqual(600 + WALL.clearance - 1e-9);
  });
});
