import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { DITCH, nearestOnSegment, noticedWork, RAZE_REACH } from '$features/works/rules';
import { DIGGER, kindOf, SHAMBLER, TIER_WAVES } from './sim';

beforeEach(resetSequence);

const digger = (x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind: 'digger', x, y, dx: 0, dy: 1, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
/** A ditch from (600, 300) down to (600, 500), finished at tick 0 unless told otherwise. */
const ditch = (extra: Partial<WorkState> = {}): WorkState => ({ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 600, ay: 300, bx: 600, by: 500, startedAt: 0, doneAt: 0, health: 3, ...extra });
/** A battle with the hole silenced and only the given zombies and works on the field. */
const field = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  works,
  ...extra
});

describe('nearestOnSegment', () => {
  it('is the foot of the perpendicular, or the nearer end beyond it', () => {
    const a = { x: 600, y: 300 };
    const b = { x: 600, y: 500 };
    expect(nearestOnSegment({ x: 700, y: 400 }, a, b)).toEqual({ x: 600, y: 400 });
    expect(nearestOnSegment({ x: 700, y: 200 }, a, b)).toEqual(a);
    expect(nearestOnSegment({ x: 500, y: 900 }, a, b)).toEqual(b);
  });
});

describe('noticedWork', () => {
  it('is the nearest finished work of the kind whose line is within range', () => {
    const near = ditch({ id: 'near', ax: 700, bx: 700 });
    const works = [ditch({ id: 'far' }), near, ditch({ id: 'wall', kind: 'wall', ax: 760, bx: 760 }), ditch({ id: 'unfinished', ax: 790, bx: 790, doneAt: 50 })];
    // Of one still being dug, only the part that is dug counts: nothing of it at tick 0, 20 units by tick 5, all of it at tick 50.
    expect(noticedWork({ x: 800, y: 400 }, works, 'ditch', 0, 140)?.id).toBe('near');
    expect(noticedWork({ x: 800, y: 400 }, works, 'ditch', 5, 140)?.id).toBe('unfinished');
    expect(noticedWork({ x: 800, y: 400 }, works, 'ditch', 5, 80)).toBeNull();
    expect(noticedWork({ x: 800, y: 400 }, works, 'ditch', 50, 80)?.id).toBe('unfinished');
    expect(noticedWork({ x: 841, y: 400 }, [near], 'ditch', 10, 140)).toBeNull();
  });
});

describe('diggers', () => {
  it('are a shambler that is a little quicker, notices at 140 units, is worth 4 coins, and undoes ditches', () => {
    expect(DIGGER).toEqual({ ...SHAMBLER, speed: 1.3, notice: 140, bounty: 4, razes: 'ditch' });
    expect(DITCH.health).toBe(3);
    expect(RAZE_REACH.ditch).toBe(14);
  });
  it('come with the fifth wave, the first zombie of it and every fourth after, and with the later waves', () => {
    expect([0, 1, 2, 3, 4].map((i) => kindOf(TIER_WAVES[5 - 1], i))).toEqual(['digger', 'runner', 'stalker', 'brute', 'digger']);
    for (let wave = 1; wave <= 4; wave++) expect(TIER_WAVES[wave - 1].mix).not.toContain('digger');
    for (let wave = 5; wave <= TIER_WAVES.length; wave++) expect(TIER_WAVES[wave - 1].mix).toContain('digger');
  });
  it('walk straight to the nearest point of a finished ditch within 140 units, and into it', () => {
    let s = advanceTo(field([digger(730, 400)], [ditch()]), 10);
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', y: 400 });
    expect(s.zombies[0].x).toBeCloseTo(717, 9);
    // 116 units to go at 1.3 a tick: there on tick 90, 14 units from its line.
    s = advanceTo(s, 90);
    expect(s.zombies[0].x).toBeCloseTo(614, 9);
  });
  it('take no notice of one further off, of one unfinished, or of a wall', () => {
    expect(advanceTo(field([digger(741, 400)], [ditch()]), 1).zombies[0].mood).toBe('wander');
    // One still being dug is a ditch as far as it is dug: 2 units at tick 1, out of notice from here, and 50 units by tick 25.
    expect(advanceTo(field([digger(700, 400)], [ditch({ doneAt: 100 })]), 1).zombies[0].mood).toBe('wander');
    expect(advanceTo({ ...field([digger(700, 400)], [ditch({ doneAt: 100 })]), tick: 24 }, 25).zombies[0].mood).toBe('approach');
    expect(advanceTo(field([digger(700, 400)], [ditch({ kind: 'wall', health: 5 })]), 1).zombies[0].mood).toBe('wander');
  });
  it('fill it in with three spadefuls, one every 20 ticks, and it is gone', () => {
    let s = advanceTo(field([digger(614, 400)], [ditch()]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 21 });
    s = advanceTo(s, 20);
    expect(s.works[0].health).toBe(3);
    s = advanceTo(s, 21);
    expect(s.works[0].health).toBe(2);
    s = advanceTo(s, 41);
    expect(s.works[0].health).toBe(1);
    s = advanceTo(s, 61);
    expect(s.works).toEqual([]);
    // With nothing left to fill it wanders again, at full speed where the ditch was.
    s = advanceTo(s, 72);
    expect(s.zombies[0].mood).toBe('wander');
    const before = s.zombies[0];
    s = advanceTo(s, 73);
    expect(Math.hypot(s.zombies[0].x - before.x, s.zombies[0].y - before.y)).toBeCloseTo(1.3, 9);
  });
  it('fill a ditch before they go for a headquarters, but run from a defender first', () => {
    const s0 = battle();
    // Beside the bottom headquarters (223, 750), with a ditch just above.
    const works = [ditch({ ax: 150, ay: 620, bx: 300, by: 620 })];
    expect(advanceTo(field([digger(223, 660)], works, { hqs: s0.hqs }), 1).zombies[0]).toMatchObject({ mood: 'approach' });
    expect(advanceTo(field([digger(223, 660)], works, { hqs: s0.hqs }), 1).zombies[0].y).toBeCloseTo(658.7, 9);
    const guard = { id: 'd1', seat: 'bottom-1' as const, kind: 'flamer' as const, px: 223, py: 580, x: 223, y: 580, strikesAt: 0, quarry: null, health: 3, supply: 30 };
    expect(advanceTo(field([digger(223, 660)], works, { defenders: [guard] }), 1).zombies[0].mood).toBe('flee');
  });
  it('two fill it twice as fast', () => {
    const s = advanceTo(field([digger(614, 350), digger(614, 450, { id: 'z2' })], [ditch()]), 21);
    expect(s.works[0].health).toBe(1);
  });
});
