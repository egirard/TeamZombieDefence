import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { distanceToSegment, RAZE_REACH, WALL } from '$features/works/rules';
import { BREAKER, kindOf, SHAMBLER, TIER_WAVES } from './sim';

beforeEach(resetSequence);

const breaker = (x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind: 'breaker', x, y, dx: 0, dy: 1, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
/** A wall from (600, 300) down to (600, 500), standing from tick 0 unless told otherwise. */
const wall = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 0, health: 5, ...extra });
const field = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  works,
  ...extra
});

describe('breakers', () => {
  it('are a shambler that is a little quicker, notices at 140 units, is worth 4 coins, and undoes walls', () => {
    expect(BREAKER).toEqual({ ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, razes: 'wall' });
    expect(WALL.health).toBe(5);
    expect(RAZE_REACH.wall).toBe(20);
  });
  it('come with the sixth wave, the first zombie of it and every fifth after, and with the seventh', () => {
    expect([0, 1, 2, 3, 4, 5].map((i) => kindOf(TIER_WAVES[6 - 1], i))).toEqual(['breaker', 'runner', 'stalker', 'brute', 'digger', 'breaker']);
    for (let wave = 1; wave <= 5; wave++) expect(TIER_WAVES[wave - 1].mix).not.toContain('breaker');
    expect(TIER_WAVES[6].mix).toContain('breaker');
  });
  it('walk straight to the nearest point of a standing wall within 140 units, and stop 20 units from its line', () => {
    let s = advanceTo(field([breaker(730, 400)], [wall()]), 10);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', y: 400 });
    expect(s.zombies[0].x).toBeCloseTo(717, 9);
    s = advanceTo(s, 100);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', x: 620, y: 400 });
  });
  it('take no notice of one being built, or of a ditch', () => {
    expect(advanceTo(field([breaker(700, 400)], [wall({ doneAt: 99 })]), 1).zombies[0].mood).toBe('wander');
    expect(advanceTo(field([breaker(700, 400)], [wall({ kind: 'ditch', health: 3 })]), 1).zombies[0].mood).toBe('wander');
  });
  it('bring it down with five blows, one every 20 ticks, and leave its rubble for 100 ticks', () => {
    let s = advanceTo(field([breaker(620, 400)], [wall()]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 21 });
    s = advanceTo(s, 21);
    expect(s.works[0].health).toBe(4);
    s = advanceTo(s, 100);
    expect(s.works[0].health).toBe(1);
    expect(s.rubble).toEqual([]);
    s = advanceTo(s, 101);
    expect(s.works).toEqual([]);
    expect(s.rubble).toEqual([{ id: 'w1', seat: 'bottom-1', ax: 600, ay: 300, bx: 600, by: 500, at: 101 }]);
    expect(advanceTo(s, 200).rubble).toHaveLength(1);
    expect(advanceTo(s, 201).rubble).toEqual([]);
  });
  it('walk through where it stood once it is down', () => {
    // Heading left across the wall's line: stopped while it stands, across after.
    const through = (works: WorkState[]) => advanceTo(field([breaker(640, 400, { kind: 'shambler', dx: -1, dy: 0 })], works), 60).zombies[0].x;
    expect(through([wall()])).toBeGreaterThan(600 + WALL.clearance - 1);
    expect(through([])).toBeCloseTo(568, 9);
  });
  it('stay the wall\'s clearance away while they work', () => {
    const s = advanceTo(field([breaker(700, 400)], [wall()]), 90);
    expect(distanceToSegment(s.zombies[0], { x: 600, y: 300 }, { x: 600, y: 500 })).toBeGreaterThanOrEqual(WALL.clearance);
  });
});
