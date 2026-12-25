import { beforeEach, describe, expect, it } from 'vitest';
import { WORLD } from '$features/map/world';
import { reduce } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, ZombieState } from '$lib/game/state';
import { HUNGER, kindOf, LULL, nearestHq, noticedHq, randomHeading, RUNNER, SHAMBLER, WAVES } from './sim';

beforeEach(resetSequence);

describe('randomHeading', () => {
  it('is a unit vector and moves the stream on', () => {
    let p = 99;
    for (let i = 0; i < 200; i++) {
      const h = randomHeading(p);
      expect(Math.hypot(h.dx, h.dy)).toBeCloseTo(1, 12);
      expect(h.next).not.toBe(p);
      p = h.next;
    }
  });
});

describe('zombies emerging', () => {
  it('lets none out before tick 10 and the first at the hole on tick 10', () => {
    expect(advanceTo(battle(), 9).zombies).toEqual([]);
    const s = advanceTo(battle(), 10);
    expect(s.zombies).toHaveLength(1);
    expect(s.zombies[0]).toMatchObject({ id: 'z1', x: 800, y: 450 });
  });
  it('lets the first wave out one every 40 ticks: ten zombies, the last at tick 370', () => {
    expect(advanceTo(battle(), 49).zombies).toHaveLength(1);
    expect(advanceTo(battle(), 50).zombies).toHaveLength(2);
    expect(advanceTo(battle(), 369)).toMatchObject({ emerged: 9, wave: 1, waveLeft: 1 });
    expect(advanceTo(battle(), 370)).toMatchObject({ emerged: 10, wave: 1, waveLeft: 0, nextEmergence: 570 });
  });
});

describe('waves', () => {
  it('are seven, each larger and faster than the one before', () => {
    expect(WAVES.map((w) => [w.count, w.every])).toEqual([[10, 40], [14, 32], [18, 26], [22, 20], [26, 14], [30, 12], [34, 10]]);
    expect(LULL).toBe(200);
  });
  it('have a lull of 200 ticks between them, in which nothing comes out', () => {
    expect(advanceTo(battle(), 569)).toMatchObject({ emerged: 10, wave: 1 });
    expect(advanceTo(battle(), 570)).toMatchObject({ emerged: 11, wave: 2, waveLeft: 13, nextEmergence: 602 });
  });
  it('end with the last: nothing more is due once it is out', () => {
    const short = { ...battle(), waves: 1 };
    expect(advanceTo(short, 370)).toMatchObject({ emerged: 10, wave: 1, waveLeft: 0, nextEmergence: 0 });
    expect(advanceTo(short, 900).emerged).toBe(10);
  });
});

describe('winning', () => {
  const lastWaveOut = (zombies: ZombieState[]): GameState => ({ ...battle(), waves: 1, wave: 1, waveLeft: 0, nextEmergence: 0, zombies });
  const far = { id: 'z1', kind: 'shambler' as const, x: 1200, y: 200, dx: 0, dy: 0, legEnds: 99999, mood: 'wander' as const, health: 2, born: 99999, strikesAt: 0, heldUntil: 0 };

  it('happens when the last wave is out and no zombie is left, and the simulation stops', () => {
    const s = advanceTo(lastWaveOut([]), 50);
    expect(s).toMatchObject({ phase: 'won', tick: 1 });
    expect(advanceTo(s, 900)).toBe(s);
  });
  it('does not happen while a zombie still stands', () => {
    expect(advanceTo(lastWaveOut([far]), 50).phase).toBe('playing');
  });
  it('does not happen while part of the last wave is still in the hole, or an earlier wave is out', () => {
    expect(advanceTo({ ...lastWaveOut([]), waveLeft: 1 }, 5).phase).toBe('playing');
    expect(advanceTo({ ...lastWaveOut([]), waves: 2 }, 5).phase).toBe('playing');
  });
});

describe('shamblers wandering', () => {
  it('move 1.2 units a tick', () => {
    const a = advanceTo(battle(), 10).zombies[0];
    const b = advanceTo(battle(), 11).zombies[0];
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(SHAMBLER.speed, 9);
  });
  it('hold a heading for 40 to 120 ticks', () => {
    const z = advanceTo(battle(), 10).zombies[0];
    expect(z.legEnds - 10).toBeGreaterThanOrEqual(40);
    expect(z.legEnds - 10).toBeLessThanOrEqual(120);
  });
  it('never leave the field', () => {
    let s = battle();
    for (let t = 100; t <= 6000; t += 100) {
      s = advanceTo(s, t);
      for (const z of s.zombies) {
        expect(z.x).toBeGreaterThanOrEqual(SHAMBLER.radius);
        expect(z.x).toBeLessThanOrEqual(WORLD.width - SHAMBLER.radius);
        expect(z.y).toBeGreaterThanOrEqual(SHAMBLER.radius);
        expect(z.y).toBeLessThanOrEqual(WORLD.height - SHAMBLER.radius);
      }
    }
  });
  it('spread out from the hole', () => {
    const far = advanceTo(battle(), 1200).zombies.filter((z) => Math.hypot(z.x - 800, z.y - 450) > 150);
    expect(far.length).toBeGreaterThan(5);
  });
});

describe('determinism', () => {
  it('plays the same battle from the same seed', () => {
    expect(advanceTo(battle(), 900)).toEqual(advanceTo(battle(), 900));
  });
  it('plays a different battle from a different seed', () => {
    expect(advanceTo(battle(1234), 300).zombies).not.toEqual(advanceTo(battle(99), 300).zombies);
  });
  it('reaches the same state in one long advance as in many short ones', () => {
    let s = battle();
    for (let t = 7; t <= 700; t += 7) s = advanceTo(s, t);
    expect(s).toEqual(advanceTo(battle(), 700));
  });
  it('replays the same battle from the event stream', () => {
    const events = [
      created(),
      event('seat/taken', { seat: 'bottom-1', uid: 'a' }),
      event('game/started', { seat: 'bottom-1', tick: 0 }),
      event('time/advanced', { tick: 50 }),
      event('time/advanced', { tick: 400 })
    ];
    expect(reduce(events)).toEqual(reduce(events));
    expect(reduce(events).zombies).toEqual(advanceTo(battle(), 400).zombies);
  });
});

describe('noticedHq', () => {
  const hq = (seat: string, x: number, y: number, health = 20) => ({ seat, x, y, health }) as never;
  it('notices a headquarters whose walls are within 90 units', () => {
    expect(noticedHq({ x: 800, y: 615 }, [hq('bottom-1', 800, 750)])?.seat).toBe('bottom-1');
    expect(noticedHq({ x: 800, y: 614 }, [hq('bottom-1', 800, 750)])).toBeNull();
  });
  it('picks the nearest of several', () => {
    expect(noticedHq({ x: 100, y: 100 }, [hq('a', 180, 100), hq('b', 100, 160)])?.seat).toBe('b');
  });
  it('ignores a fallen headquarters', () => {
    expect(noticedHq({ x: 800, y: 700 }, [hq('bottom-1', 800, 750, 0)])).toBeNull();
  });
});

describe('shamblers attacking a headquarters', () => {
  // A battle with one zombie placed by hand and the hole silenced, so only that zombie acts.
  const withZombie = (x: number, y: number) => ({
    ...battle(),
    nextEmergence: Infinity,
    zombies: [{ id: 'z1', kind: 'shambler' as const, x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander' as const, health: 2, born: 99999, strikesAt: 0, heldUntil: 0 }]
  });

  it('wander past a headquarters they have not noticed', () => {
    const s = advanceTo(withZombie(500, 750), 10);
    expect(s.zombies[0]).toMatchObject({ mood: 'wander', y: 750 });
    expect(s.zombies[0].x).toBeCloseTo(512, 9);
  });
  it('walk straight to one they notice, at their own speed', () => {
    const s = advanceTo(withZombie(223, 620), 1);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(223, 9);
    expect(s.zombies[0].y).toBeCloseTo(621.2, 9);
  });
  it('stop at its walls and strike 20 ticks later, then every 20 ticks', () => {
    // 57 units from the centre is touching: HQ radius 45 plus the zombie's 12.
    let s = advanceTo(withZombie(223, 693), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 21, y: 693 });
    s = advanceTo(s, 20);
    expect(s.hqs[0].health).toBe(20);
    s = advanceTo(s, 21);
    expect(s.hqs[0].health).toBe(19);
    s = advanceTo(s, 41);
    expect(s.hqs[0].health).toBe(18);
  });
  it('lose the battle for the team when a headquarters reaches zero, and the simulation stops', () => {
    const start = withZombie(223, 693);
    const s = advanceTo({ ...start, hqs: [{ ...start.hqs[0], health: 1 }] }, 500);
    expect(s).toMatchObject({ phase: 'lost', tick: 21 });
    expect(s.hqs[0].health).toBe(0);
    expect(advanceTo(s, 900)).toBe(s);
  });
  it('lose the seeded one-wave battle at tick 961 when nobody defends', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { waves: 1 }), 5000);
    expect(s).toMatchObject({ phase: 'lost', tick: 961 });
  });
});

describe('hungry zombies', () => {
  const hq = (seat: string, x: number, y: number, health = 20) => ({ seat: seat as 'bottom-1', x, y, health });
  // One zombie that came out at tick 0, placed by hand with the hole silenced; the bottom headquarters is at (223, 750).
  const born = (x: number, y: number, extra: Partial<GameState> = {}): GameState => ({
    ...battle(),
    nextEmergence: Infinity,
    zombies: [{ id: 'z1', kind: 'shambler', born: 0, x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, strikesAt: 0, heldUntil: 0 }],
    ...extra
  });

  it('carry the tick they came out of the hole on', () => {
    expect(advanceTo(battle(), 50).zombies.map((z) => z.born)).toEqual([10, 50]);
  });
  it('have the nearest standing headquarters as their mark, however far it is', () => {
    const hqs = [hq('bottom-1', 223, 750), hq('right-1', 1450, 450)];
    expect(nearestHq({ x: 700, y: 450 }, hqs)?.seat).toBe('bottom-1');
    expect(nearestHq({ x: 900, y: 450 }, hqs)?.seat).toBe('right-1');
    expect(nearestHq({ x: 300, y: 700 }, [hq('bottom-1', 223, 750, 0), hqs[1]])?.seat).toBe('right-1');
    expect(nearestHq({ x: 300, y: 700 }, [])).toBeNull();
  });
  it('wander for 300 ticks after coming out, and no longer', () => {
    expect(HUNGER).toBe(300);
    const s = advanceTo(born(800, 450), 299);
    expect(s.zombies[0].mood).toBe('wander');
    expect(s.zombies[0].y).toBe(450);
  });
  it('then march straight on the nearest headquarters at their own speed, without wandering', () => {
    const before = advanceTo(born(800, 450), 299);
    const s = advanceTo(before, 300);
    const z = s.zombies[0];
    expect(z.mood).toBe('hunt');
    const d = Math.hypot(223 - before.zombies[0].x, 750 - before.zombies[0].y);
    expect(Math.hypot(z.x - before.zombies[0].x, z.y - before.zombies[0].y)).toBeCloseTo(SHAMBLER.speed, 9);
    expect(Math.hypot(223 - z.x, 750 - z.y)).toBeCloseTo(d - SHAMBLER.speed, 9);
    // A march takes nothing from the stream that wandering draws on.
    expect(advanceTo(s, 400).rng).toEqual(s.rng);
    expect(advanceTo(s, 400).zombies[0].mood).toBe('hunt');
  });
  it('go for the headquarters as any zombie does once they notice it', () => {
    // 136 units from the centre: one step brings its walls within 90.
    const s = advanceTo({ ...born(223, 614), tick: 400 }, 401);
    expect(s.zombies[0].mood).toBe('approach');
  });
  it('still run from a defender they notice', () => {
    const guard = { id: 'd1', seat: 'bottom-1' as const, kind: 'archer' as const, px: 800, py: 500, x: 800, y: 500, strikesAt: 0, quarry: null, health: 2, supply: 0 };
    const s = advanceTo({ ...born(800, 450), tick: 400, defenders: [{ ...guard, supply: 99 }] }, 401);
    expect(s.zombies[0].mood).toBe('flee');
  });
  it('go round a wall that stands in their way', () => {
    // The wall lies across the straight line from (600, 550) to the headquarters.
    const wall = { id: 'w1', seat: 'bottom-1' as const, kind: 'wall' as const, ax: 400, ay: 560, bx: 560, by: 700, startedAt: 0, doneAt: 0, health: 5 };
    let s: GameState = { ...born(600, 550), tick: 400, works: [wall], generals: [] };
    const start = Math.hypot(223 - 600, 750 - 550);
    s = advanceTo(s, 700);
    expect(Math.hypot(223 - s.zombies[0].x, 750 - s.zombies[0].y)).toBeLessThan(start - 150);
    s = advanceTo(s, 1000);
    expect(s.hqs[0].health).toBeLessThan(20);
  });
  it('never come to it in a battle created without hunger', () => {
    expect(reduce([created()]).hungerOff).toBe(false);
    expect(reduce([created('ABCDE', undefined, { hunger: 'off' })]).hungerOff).toBe(true);
    expect(reduce([created('ABCDE', undefined, { hunger: 'on' })]).diagnostics.map((d) => d.reason)).toEqual(['zombies get hungry unless hunger is off']);
    const s = advanceTo(born(800, 450, { hungerOff: true }), 400);
    expect(s.zombies[0]).toMatchObject({ mood: 'wander', y: 450 });
  });
  it('wander on when no headquarters stands', () => {
    const s = advanceTo(born(800, 450, { hqs: [] }), 400);
    expect(s.zombies[0].mood).toBe('wander');
  });
});

describe('runners', () => {
  const withRunner = (x: number, y: number, extra: Partial<GameState> = {}): GameState => ({
    ...battle(),
    nextEmergence: Infinity,
    zombies: [{ id: 'z1', kind: 'runner', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: RUNNER.health, born: 99999, strikesAt: 0, heldUntil: 0 }],
    ...extra
  });

  it('are a shambler that moves slightly faster and notices further, with a larger bounty', () => {
    expect(RUNNER).toEqual({ ...SHAMBLER, speed: 1.5, notice: 140, bounty: 3 });
  });
  it('are absent from the first wave and every third zombie of the second', () => {
    expect(Array.from({ length: 10 }, (_, i) => kindOf(1, i))).toEqual(Array(10).fill('shambler'));
    expect(Array.from({ length: 6 }, (_, i) => kindOf(2, i))).toEqual(['shambler', 'shambler', 'runner', 'shambler', 'shambler', 'runner']);
    for (let wave = 2; wave <= 6; wave++) expect(WAVES[wave - 1].mix).toContain('runner');
  });
  it('come out of the hole in the place the wave gives them', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { firstWave: 2 }), 74);
    expect(s.zombies.map((z) => z.kind)).toEqual(['shambler', 'shambler', 'runner']);
    expect(s.zombies[2]).toMatchObject({ id: 'z3', x: 800, y: 450, health: 2 });
  });
  it('wander 1.5 units a tick', () => {
    expect(advanceTo(withRunner(500, 300), 10).zombies[0].x).toBeCloseTo(515, 9);
  });
  it('notice a headquarters whose walls are 140 units away, where a shambler would walk past', () => {
    // The bottom headquarters is at (223, 750); its walls are 45 units out. No general is about.
    expect(advanceTo(withRunner(223, 566, { generals: [] }), 1).zombies[0].mood).toBe('approach');
    expect(advanceTo(withRunner(223, 564, { generals: [] }), 1).zombies[0].mood).toBe('wander');
    const shambler = withRunner(223, 566, { generals: [] });
    expect(advanceTo({ ...shambler, zombies: [{ ...shambler.zombies[0], kind: 'shambler' }] }, 1).zombies[0].mood).toBe('wander');
  });
  it('pay 3 coins to every purse when defeated', () => {
    // The general starts at (223, 660) and strikes what is within 25 units every 5 ticks.
    const s = advanceTo(withRunner(223, 640, { hqs: [] }), 12);
    expect(s.zombies).toEqual([]);
    expect(s).toMatchObject({ defeated: 1, purses: { 'bottom-1': 13 } });
  });
});

describe('a battle that begins with a later wave', () => {
  it('begins with that wave at tick 10', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { firstWave: 3 }), 10);
    expect(s).toMatchObject({ wave: 3, waveLeft: 17, emerged: 1, nextEmergence: 36 });
  });
});
