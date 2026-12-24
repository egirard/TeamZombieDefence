import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo, stepTick } from '$lib/game/sim';
import type { GameState, GraveState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { GRAVE, graveStopping, remembered, skirt } from './graves';
import { kindOf, RUNNER, SHAMBLER, STALKER, woundZombies } from './sim';

beforeEach(resetSequence);

const grave = (x: number, y: number, at = 0, id = 'g'): GraveState => ({ id, x, y, at });
const zombie = (kind: ZombieState['kind'], x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind, x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, strikesAt: 0, heldUntil: 0, ...extra
});
/** A battle with the hole silenced, nobody on the field but the given zombies, and the given death sites. */
const field = (zombies: ZombieState[], graves: GraveState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  graves,
  ...extra
});

describe('a death site', () => {
  it('is kept clear of by 50 units and forgotten after 600 ticks', () => {
    expect(GRAVE).toEqual({ dread: 50, ticks: 600 });
  });
  it('is left where a zombie is struck down, on that tick, under the zombie\'s id', () => {
    const s = woundZombies({ ...field([zombie('shambler', 400, 300), zombie('runner', 500, 300, { id: 'z2' })], []), tick: 77 }, new Map([['z1', 2], ['z2', 1]]));
    expect(s.graves).toEqual([{ id: 'z1', x: 400, y: 300, at: 77 }]);
    expect(s.zombies.map((z) => z.id)).toEqual(['z2']);
  });
  it('is remembered until 600 ticks have passed', () => {
    const graves = [grave(1, 1, 100, 'a'), grave(2, 2, 300, 'b')];
    expect(remembered(graves, 699)).toBe(graves);
    expect(remembered(graves, 700).map((g) => g.id)).toEqual(['b']);
    const s = advanceTo(field([], graves, { tick: 698, waves: 0 }), 700);
    expect(s.graves.map((g) => g.id)).toEqual(['b']);
  });
});

describe('graveStopping', () => {
  const g = [grave(300, 300)];
  it('stops a step that ends within 50 units of a death site and nearer to it', () => {
    expect(graveStopping({ x: 351, y: 300 }, { x: 349, y: 300 }, g)).toBe(g[0]);
    expect(graveStopping({ x: 353, y: 300 }, { x: 351, y: 300 }, g)).toBeNull();
  });
  it('lets one that is already inside walk out or round, never further in', () => {
    expect(graveStopping({ x: 320, y: 300 }, { x: 322, y: 300 }, g)).toBeNull();
    expect(graveStopping({ x: 320, y: 300 }, { x: 320, y: 302 }, g)).toBeNull();
    expect(graveStopping({ x: 320, y: 300 }, { x: 318, y: 300 }, g)).toBe(g[0]);
  });
});

describe('skirt', () => {
  it('is a step at right angles to the line from the death site, on the side the goal is', () => {
    expect(skirt({ x: 350, y: 300 }, { x: 300, y: 300 }, 2, { x: 200, y: 400 })).toEqual({ x: 350, y: 302 });
    expect(skirt({ x: 350, y: 300 }, { x: 300, y: 300 }, 2, { x: 200, y: 200 })).toEqual({ x: 350, y: 298 });
  });
});

describe('stalkers', () => {
  it('are quicker and sharper than runners, worth 4 coins, and the only tier that dreads the dead', () => {
    expect(STALKER).toEqual({ ...SHAMBLER, speed: 1.6, notice: 160, bounty: 4, dreads: true });
    expect([SHAMBLER.dreads, RUNNER.dreads]).toEqual([false, false]);
  });
  it('are every third zombie of the third and fourth waves and two in three of the fifth', () => {
    expect([0, 1, 2].map((i) => kindOf(3, i))).toEqual(['shambler', 'runner', 'stalker']);
    expect([0, 1, 2].map((i) => kindOf(4, i))).toEqual(['shambler', 'runner', 'stalker']);
    expect([0, 1, 2].map((i) => kindOf(5, i))).toEqual(['runner', 'stalker', 'stalker']);
    expect([0, 1, 2].map((i) => kindOf(2, i))).not.toContain('stalker');
  });
  it('wandering into a death site, stop at its edge and turn; a shambler walks across', () => {
    const start = field([zombie('stalker', 240, 300)], [grave(300, 300)]);
    // 1.6 units a tick: after 6 ticks it is at 249.6, and the next step would end inside.
    let s = advanceTo(start, 6);
    expect(s.zombies[0].x).toBeCloseTo(249.6, 9);
    s = stepTick(s);
    expect(s.zombies[0].x).toBeCloseTo(249.6, 9);
    expect(s.zombies[0].legEnds).toBe(7);
    const shambler = advanceTo(field([zombie('shambler', 240, 300)], [grave(300, 300)]), 50);
    expect(shambler.zombies[0].x).toBeCloseTo(300, 9);
  });
  it('go round a death site that lies between them and a headquarters, and attack it', () => {
    // The bottom headquarters is at (223, 750). The stalker comes down on it from above; a zombie died half-way.
    const hq = battle().hqs;
    let s = field([zombie('stalker', 223, 560)], [grave(223, 630)], { hqs: hq });
    let nearest = Infinity;
    for (let t = 1; t <= 150; t++) {
      s = stepTick(s);
      nearest = Math.min(nearest, Math.hypot(s.zombies[0].x - 223, s.zombies[0].y - 630));
    }
    expect(nearest).toBeGreaterThanOrEqual(GRAVE.dread - 1e-6);
    expect(s.zombies[0].mood).toBe('attack');
    expect(s.hqs[0].health).toBeLessThan(20);
  });
  it('cannot get at a general who stands where a zombie died', () => {
    const s0 = battle();
    const general = { ...s0.generals[0], x: 600, y: 300, tx: 600, ty: 300 };
    let s = field([zombie('stalker', 700, 300, { health: 99 })], [grave(610, 300)], { generals: [general] });
    for (let t = 1; t <= 200; t++) {
      s = stepTick(s);
      expect(Math.hypot(s.zombies[0].x - 610, s.zombies[0].y - 300)).toBeGreaterThanOrEqual(GRAVE.dread - 1e-6);
    }
    expect(s.zombies[0]).toMatchObject({ mood: 'approach', health: 99 });
    expect(s.generals[0].outUntil).toBe(0);
  });
});
