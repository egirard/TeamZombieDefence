import { beforeEach, describe, expect, it } from 'vitest';
import { WORLD } from '$features/map/world';
import { reduce } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, ZombieState } from '$lib/game/state';
import { payout, ANNOUNCE, ANSWERS, announcing, CLIMB, horde, kindsOut, LEVELS, repeatDue, waveOut, HUNGER, kindOf, LULL, nearestHq, newcomers, noticedHq, randomHeading, RUNNER, SHAMBLER, TURN, turned, waveEvery, TIER_WAVES, waveSize, woundZombies, ZOMBIE_NAMES } from './sim';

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

describe('turned', () => {
  it('turns a heading through an angle, and leaves it a unit vector', () => {
    for (const angle of [-TURN, -0.5, 0, 0.3, TURN, Math.PI / 2]) {
      const t = turned(0.6, 0.8, angle);
      expect(t.dx).toBeCloseTo(0.6 * Math.cos(angle) - 0.8 * Math.sin(angle), 12);
      expect(t.dy).toBeCloseTo(0.6 * Math.sin(angle) + 0.8 * Math.cos(angle), 12);
      expect(Math.hypot(t.dx, t.dy)).toBeCloseTo(1, 12);
    }
  });
  it('turns 60 degrees at the most', () => {
    expect(TURN).toBeCloseTo((60 * Math.PI) / 180, 12);
  });
});

describe('a wandering zombie', () => {
  /** The quiet field: nothing to notice, and no hunger. Every tick of 1500, with the headings of all ten zombies. */
  const quiet = (options: Record<string, unknown> = {}) => {
    let s = battle(1234, ['bottom-1'], { waves: 1, hunger: 'off', ...options });
    s = { ...s, hqs: [], generals: [] };
    const ticks: GameState[] = [];
    for (let t = 1; t <= 1500; t++) ticks.push((s = advanceTo(s, t)));
    return ticks;
  };
  /** The angle between two headings, in degrees. */
  const between = (a: ZombieState, b: ZombieState) => (Math.acos(Math.min(1, Math.max(-1, a.dx * b.dx + a.dy * b.dy))) * 180) / Math.PI;
  const atEdge = (z: ZombieState) => z.x <= 12 || z.x >= WORLD.width - 12 || z.y <= 12 || z.y >= WORLD.height - 12;

  it('turns no more than 60 degrees from its way at the end of a leg', () => {
    const ticks = quiet();
    let turns = 0;
    let widest = 0;
    for (let i = 1; i < ticks.length; i++) {
      for (const now of ticks[i].zombies) {
        const was = ticks[i - 1].zombies.find((z) => z.id === now.id);
        if (!was || (was.dx === 0 && was.dy === 0) || (now.dx === 0 && now.dy === 0)) continue;
        if (was.dx === now.dx && was.dy === now.dy) continue;
        turns += 1;
        widest = Math.max(widest, between(was, now));
      }
    }
    expect(turns).toBeGreaterThan(50);
    expect(widest).toBeLessThanOrEqual(60 + 1e-9);
    expect(widest).toBeGreaterThan(45);
  });
  it('stops at the edge of the field, with no heading, and takes any heading from there', () => {
    const ticks = quiet();
    let stops = 0;
    let sharp = 0;
    for (let i = 1; i < ticks.length - 1; i++) {
      for (const now of ticks[i].zombies) {
        if (now.dx !== 0 || now.dy !== 0) continue;
        stops += 1;
        expect(atEdge(now)).toBe(true);
        expect(now.legEnds).toBe(ticks[i].tick);
        const was = ticks[i - 1].zombies.find((z) => z.id === now.id)!;
        const next = ticks[i + 1].zombies.find((z) => z.id === now.id)!;
        // A heading that leads off the field stops it again; any other it keeps.
        if (next.dx === 0 && next.dy === 0) continue;
        expect(Math.hypot(next.dx, next.dy)).toBeCloseTo(1, 12);
        if ((was.dx !== 0 || was.dy !== 0) && between(was, next) > 60) sharp += 1;
      }
    }
    expect(stops).toBeGreaterThan(5);
    expect(sharp).toBeGreaterThan(0);
  });
  it('is of a battle with turning wandering unless the game was created with aimless wandering, and nothing else can be asked for', () => {
    expect(reduce([created()]).aimless).toBe(false);
    expect(reduce([created('ABCDE', undefined, { wander: 'aimless' })]).aimless).toBe(true);
    expect(reduce([created('ABCDE', undefined, { wander: 'straight' })]).diagnostics).toHaveLength(1);
  });
  it('gets further from the hole than one that wanders aimlessly', () => {
    const reach = (ticks: GameState[]) => Math.max(...ticks.slice(0, 600).flatMap((s) => s.zombies.map((z) => Math.hypot(z.x - 800, z.y - 450))));
    expect(reach(quiet())).toBeGreaterThan(reach(quiet({ wander: 'aimless' })));
  });
  it('of a battle with aimless wandering takes a fresh heading every leg, and keeps it at the edge', () => {
    const ticks = quiet({ wander: 'aimless' });
    expect(ticks[0].aimless).toBe(true);
    let widest = 0;
    for (let i = 1; i < ticks.length; i++) {
      for (const now of ticks[i].zombies) {
        expect(now.dx !== 0 || now.dy !== 0).toBe(true);
        const was = ticks[i - 1].zombies.find((z) => z.id === now.id);
        if (was) widest = Math.max(widest, between(was, now));
      }
    }
    expect(widest).toBeGreaterThan(120);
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
  it('by tiers are seven, each larger and faster than the one before', () => {
    expect(TIER_WAVES.map((w) => [w.count, w.every])).toEqual([[10, 40], [14, 32], [18, 26], [22, 20], [26, 14], [30, 12], [34, 10]]);
    expect(LULL).toBe(200);
  });
  it('have a lull of 200 ticks between them, in which nothing comes out', () => {
    expect(advanceTo(battle(), 569)).toMatchObject({ emerged: 10, wave: 1 });
    expect(advanceTo(battle(), 570)).toMatchObject({ emerged: 11, wave: 2, level: 2, waveLeft: 19, nextEmergence: 590 });
  });
  it('end with the last: nothing more is due once it is out', () => {
    const short = { ...battle(), waves: 1 };
    expect(advanceTo(short, 370)).toMatchObject({ emerged: 10, wave: 1, waveLeft: 0, nextEmergence: 0 });
    expect(advanceTo(short, 900).emerged).toBe(10);
  });
});

describe('the levels', () => {
  const work = (kind: 'wall' | 'ditch', id = 'w1') => ({ id, seat: 'bottom-1' as const, kind, ax: 100, ay: 100, bx: 100, by: 160, startedAt: 0, doneAt: 0, health: 5 });
  /** The battle run on until `wave` waves have begun, with nothing on the field to stop it. */
  const until = (start: GameState, wave: number) => {
    let s = start;
    while (s.wave < wave && s.phase === 'playing') s = advanceTo({ ...s, zombies: [] }, s.tick + 10);
    return s;
  };

  it('are nine: shamblers, shamblers at twice the rate, stalkers, the two together, with brutes, stalkers and brutes, brutes, then three times the shamblers and three times the brutes', () => {
    expect(LEVELS.map((w) => w.mix)).toEqual([['shambler'], ['shambler'], ['stalker'], ['shambler', 'stalker'], ['shambler', 'stalker', 'brute'], ['stalker', 'brute'], ['brute'], ['shambler'], ['brute']]);
    expect(LEVELS.map((w) => [w.count, w.every])).toEqual([[10, 40], [20, 20], [18, 26], [22, 20], [26, 14], [30, 12], [34, 10], [30, 13], [102, 3]]);
    expect(CLIMB).toBe(7);
  });
  it('have a second that lets shamblers out twice as fast as the first for as long, and an end of three times the first level and three times the brutes', () => {
    const [first, second, , , , , brutes, many, last] = LEVELS;
    expect([second.count, second.every]).toEqual([first.count * 2, first.every / 2]);
    expect(many.count).toBe(first.count * 3);
    expect(last.count).toBe(brutes.count * 3);
    expect(waveEvery(last, waveSize(last, 6))).toBe(1);
  });
  it('have no runner, digger, breaker or ladder zombie of their own', () => {
    expect(new Set(LEVELS.flatMap((w) => w.mix))).toEqual(new Set(['shambler', 'stalker', 'brute']));
  });
  it('are gone through in order when nothing is built, nine waves in all', () => {
    const s = until(battle(), 9);
    expect(s).toMatchObject({ wave: 9, level: 9, waves: 9, extra: null, met: [], waveSize: 102 });
    expect(kindsOut(s)).toEqual(['brute']);
  });
  it('announce the stalker with the third and the brute with the fifth, and nothing new with the others', () => {
    expect(LEVELS.map((_, i) => newcomers({ tiered: false, level: i + 1, extra: null }))).toEqual([['shambler'], [], ['stalker'], [], ['brute'], [], [], [], []]);
    expect(kindsOut({ tiered: false, level: 5, extra: null })).toEqual(['shambler', 'stalker', 'brute']);
  });
  it('answer walls with ladder zombies and then breakers, and ditches with diggers, each once', () => {
    expect(ANSWERS).toEqual([{ kind: 'ladder', to: 'wall' }, { kind: 'breaker', to: 'wall' }, { kind: 'digger', to: 'ditch' }]);
    const at = (extra: Partial<GameState>) => repeatDue({ ...battle(), ...extra });
    expect(at({})).toBe(null);
    expect(at({ works: [work('wall')] })).toBe('ladder');
    expect(at({ works: [work('wall')], met: ['ladder'] })).toBe('breaker');
    expect(at({ works: [work('wall')], met: ['ladder', 'breaker'] })).toBe(null);
    expect(at({ works: [work('ditch')] })).toBe('digger');
    expect(at({ works: [work('ditch'), work('wall', 'w2')] })).toBe('ladder');
    expect(at({ works: [work('ditch'), work('wall', 'w2')], met: ['ladder', 'breaker'] })).toBe('digger');
    // With the wall gone again the breakers wait for the next one.
    expect(at({ works: [work('ditch')], met: ['ladder'] })).toBe('digger');
  });
  it('are not played again after the seventh, nor in a battle by tiers', () => {
    expect(repeatDue({ ...battle(), level: 7, works: [work('wall')] })).toBe('ladder');
    expect(repeatDue({ ...battle(), level: 8, works: [work('wall')] })).toBe(null);
    expect(repeatDue({ ...battle(1234, ['bottom-1'], { programme: 'tiers' }), works: [work('wall')] })).toBe(null);
  });
  it('play a level again with the kind added as every fourth zombie, the others in their own order', () => {
    const again = waveOut({ tiered: false, level: 4, extra: 'ladder' });
    expect(again).toMatchObject({ count: 22, every: 20, mix: ['shambler', 'stalker'], extra: 'ladder' });
    expect(Array.from({ length: 9 }, (_, i) => kindOf(again, i))).toEqual(['ladder', 'shambler', 'stalker', 'shambler', 'ladder', 'stalker', 'shambler', 'stalker', 'ladder']);
    expect(newcomers({ tiered: false, level: 4, extra: 'ladder' })).toEqual(['ladder']);
    expect(kindsOut({ tiered: false, level: 4, extra: 'ladder' })).toEqual(['ladder', 'shambler', 'stalker']);
  });
  it('with a wall on the field play the first level again with ladder zombies, then again with breakers, then go on: two more waves', () => {
    const start = { ...battle(), works: [work('wall')] };
    const second = until(start, 2);
    expect(second).toMatchObject({ wave: 2, level: 1, extra: 'ladder', met: ['ladder'], waves: 10, waveSize: 10, tick: 570 });
    expect(second.zombies.map((z) => z.kind)).toEqual(['ladder']);
    const third = until(second, 3);
    expect(third).toMatchObject({ wave: 3, level: 1, extra: 'breaker', met: ['ladder', 'breaker'], waves: 11 });
    const fourth = until(third, 4);
    expect(fourth).toMatchObject({ wave: 4, level: 2, extra: null, met: ['ladder', 'breaker'], waves: 11, waveSize: 20 });
    expect(until(fourth, 11)).toMatchObject({ wave: 11, level: 9, waves: 11 });
  });
  it('with a ditch dug during the third level play that level again with diggers', () => {
    let s = until(battle(), 3);
    expect(s).toMatchObject({ level: 3, extra: null });
    s = until({ ...s, works: [work('ditch')] }, 4);
    expect(s).toMatchObject({ wave: 4, level: 3, extra: 'digger', met: ['digger'], waves: 10, waveSize: 18 });
    expect(until(s, 5)).toMatchObject({ wave: 5, level: 4, extra: null, waves: 10 });
  });
  it('are not won until the levels played again are out too', () => {
    const short = { ...battle(1234, ['bottom-1'], { waves: 2 }), works: [work('ditch')] };
    const again = until(short, 2);
    expect(again).toMatchObject({ wave: 2, level: 1, extra: 'digger', waves: 3, phase: 'playing' });
    const last = until(again, 3);
    expect(last).toMatchObject({ wave: 3, level: 2, waves: 3 });
    let s = last;
    while (s.phase === 'playing' && s.tick < 5000) s = advanceTo({ ...s, zombies: [] }, s.tick + 10);
    expect(s.phase).toBe('won');
  });
});

describe('the horde', () => {
  it('is half as large again for every seat taken after the first', () => {
    expect([0, 1, 2, 3, 4, 6].map(horde)).toEqual([1, 1, 1.5, 2, 2.5, 3.5]);
    expect([1, 2, 3, 4, 6].map((seats) => waveSize(TIER_WAVES[1 - 1], seats))).toEqual([10, 15, 20, 25, 35]);
    expect([1, 2, 3, 4, 6].map((seats) => waveSize(TIER_WAVES[7 - 1], seats))).toEqual([34, 51, 68, 85, 119]);
  });
  it('comes as much faster as it is larger, so a wave lasts as long at any table', () => {
    expect([10, 15, 20, 25, 35].map((size) => waveEvery(TIER_WAVES[1 - 1], size))).toEqual([40, 27, 20, 16, 11]);
    expect([34, 51, 68, 85, 119].map((size) => waveEvery(TIER_WAVES[7 - 1], size))).toEqual([10, 7, 5, 4, 3]);
  });
  it('is sized for the seats taken when the battle starts', () => {
    const two = battle(1234, ['bottom-1', 'left-1']);
    expect(two).toMatchObject({ wave: 1, waveSize: 15, waveLeft: 15 });
    expect(advanceTo(two, 36).emerged).toBe(1);
    expect(advanceTo(two, 37).emerged).toBe(2);
    // The fifteenth and last is out at tick 388, and the lull follows as ever.
    expect(advanceTo(two, 388)).toMatchObject({ emerged: 15, waveLeft: 0, nextEmergence: 588 });
    expect(battle(1234, ['bottom-1'])).toMatchObject({ waveSize: 10, waveLeft: 10 });
  });
  it('does not change in the middle of a wave when a seat is taken, but the next wave is larger', () => {
    resetSequence();
    const events = [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 }), event('time/advanced', { tick: 100 }), event('seat/taken', { seat: 'top-1', uid: 'b' })];
    const joined = reduce(events);
    expect(joined.hqs).toHaveLength(2);
    expect(joined).toMatchObject({ waveSize: 10, waveLeft: 7 });
    expect(advanceTo(joined, 370)).toMatchObject({ emerged: 10, waveLeft: 0, nextEmergence: 570 });
    // The second level is 20 for one seat: 30 for two, one every 13 ticks (400 / 30).
    expect(advanceTo(joined, 570)).toMatchObject({ wave: 2, waveSize: 30, waveLeft: 29, nextEmergence: 583 });
  });
  it('keeps the order of its kinds however large it is', () => {
    const s = advanceTo(battle(1234, ['bottom-1', 'left-1'], { firstWave: 2, programme: 'tiers' }), 10 + 5 * 21);
    expect(s.zombies.map((z) => z.kind)).toEqual(['shambler', 'shambler', 'runner', 'shambler', 'shambler', 'runner']);
  });
});

describe('a bounty', () => {
  const shambler = (id: string): ZombieState => ({ id, kind: 'shambler', born: 99999, x: 1200, y: 200, dx: 0, dy: 0, legEnds: 99999, mood: 'wander', health: 2, strikesAt: 0, heldUntil: 0 });
  const held = (seats: string[]): GameState => ({ ...battle(1234, seats), nextEmergence: Infinity, zombies: ['z1', 'z2', 'z3'].map(shambler) });
  const kill = (s: GameState, id: string) => woundZombies(s, new Map([[id, 2]]));

  it('is paid whole to a lone seat', () => {
    expect(kill(held(['bottom-1']), 'z1')).toMatchObject({ purses: { 'bottom-1': 12 }, spoils: 0 });
  });
  const full = (seats: string[]): GameState => ({ ...held(seats), fullPayout: true });
  it('is paid in part to a larger table: 80% at two seats, 70% at three, 60% at four, half at five and six', () => {
    expect([1, 2, 3, 4, 5, 6].map(payout)).toEqual([10, 8, 7, 6, 5, 5]);
  });
  it('keeps the tenths of a coin for the next as well: three shamblers pay a table of two 4 coins of their 6', () => {
    let s = kill(held(['bottom-1', 'left-1']), 'z1');
    expect(s).toMatchObject({ purses: { 'bottom-1': 10, 'left-1': 10 }, spoils: 1, dust: 6 });
    s = kill(s, 'z2');
    expect(s).toMatchObject({ purses: { 'bottom-1': 11, 'left-1': 11 }, spoils: 1, dust: 2 });
    s = kill(s, 'z3');
    expect(s).toMatchObject({ purses: { 'bottom-1': 12, 'left-1': 12 }, spoils: 0, dust: 8 });
  });
  it('pays a table of four 3 coins of three shamblers\' 6, all of them kept until there is one for each', () => {
    let s = held(['bottom-1', 'left-1', 'right-1', 'top-1']);
    for (const id of ['z1', 'z2', 'z3']) s = kill(s, id);
    expect(s).toMatchObject({ purses: { 'bottom-1': 10, 'left-1': 10, 'right-1': 10, 'top-1': 10 }, spoils: 3, dust: 6 });
  });
  it('is shared whole between the purses of a battle with full payouts, in whole coins, and what does not go round is kept for the next', () => {
    let s = kill(full(['bottom-1', 'left-1', 'right-1']), 'z1');
    expect(s).toMatchObject({ purses: { 'bottom-1': 10, 'left-1': 10, 'right-1': 10 }, spoils: 2, defeated: 1 });
    s = kill(s, 'z2');
    expect(s).toMatchObject({ purses: { 'bottom-1': 11, 'left-1': 11, 'right-1': 11 }, spoils: 1, defeated: 2 });
    s = kill(s, 'z3');
    expect(s).toMatchObject({ purses: { 'bottom-1': 12, 'left-1': 12, 'right-1': 12 }, spoils: 0, defeated: 3 });
  });
  it('is neither lost nor made: the purses and what is kept always add up to what was earned', () => {
    let s = full(['bottom-1', 'left-1', 'right-1', 'top-1']);
    for (const id of ['z1', 'z2', 'z3']) s = kill(s, id);
    expect(Object.values(s.purses).reduce((a, b) => a + b, 0) + s.spoils).toBe(40 + 6);
    expect(s.purses).toEqual({ 'bottom-1': 11, 'left-1': 11, 'right-1': 11, 'top-1': 11 });
    expect(s.spoils).toBe(2);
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
  it('lose the seeded one-wave battle at tick 893 when nobody defends', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { waves: 1 }), 5000);
    expect(s).toMatchObject({ phase: 'lost', tick: 893 });
  });
  it('lose it at tick 961, as they used to, in a battle with aimless wandering', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { waves: 1, wander: 'aimless' }), 5000);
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
    const guard = { id: 'd1', seat: 'bottom-1' as const, kind: 'flamer' as const, px: 800, py: 500, x: 800, y: 500, strikesAt: 0, quarry: null, health: 3, supply: 0 };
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
    expect(Array.from({ length: 10 }, (_, i) => kindOf(TIER_WAVES[1 - 1], i))).toEqual(Array(10).fill('shambler'));
    expect(Array.from({ length: 6 }, (_, i) => kindOf(TIER_WAVES[2 - 1], i))).toEqual(['shambler', 'shambler', 'runner', 'shambler', 'shambler', 'runner']);
    for (let wave = 2; wave <= 6; wave++) expect(TIER_WAVES[wave - 1].mix).toContain('runner');
  });
  it('come out of the hole in the place the wave gives them', () => {
    const s = advanceTo(battle(1234, ['bottom-1'], { firstWave: 2, programme: 'tiers' }), 74);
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

describe('a wave\'s announcement', () => {
  it('names the one kind each wave brings that no wave before it had', () => {
    expect(TIER_WAVES.map((_, i) => newcomers({ tiered: true, level: i + 1, extra: null }))).toEqual([['shambler'], ['runner'], ['stalker'], ['brute'], ['digger'], ['breaker'], ['ladder']]);
    expect(newcomers({ tiered: true, level: 8, extra: null })).toEqual([]);
  });
  it('has a name for every kind of zombie', () => {
    expect(ZOMBIE_NAMES).toEqual({ shambler: 'shambler', runner: 'runner', stalker: 'stalker', brute: 'brute', digger: 'digger', breaker: 'breaker', ladder: 'ladder zombie' });
  });
  it('is up for the first 60 ticks of the battle, and again for 60 from the tick each later wave begins', () => {
    const start = battle();
    expect([start.wave, start.waveBegan, announcing(start)]).toEqual([1, 0, true]);
    expect(announcing(advanceTo(start, ANNOUNCE - 1))).toBe(true);
    expect(announcing(advanceTo(start, ANNOUNCE))).toBe(false);
    // Alone, wave 2 begins at tick 570.
    const lull = advanceTo(start, 569);
    expect([lull.wave, lull.waveBegan, announcing(lull)]).toEqual([1, 0, false]);
    const second = advanceTo(start, 570);
    expect([second.wave, second.waveBegan, announcing(second)]).toEqual([2, 570, true]);
    expect(announcing(advanceTo(start, 629))).toBe(true);
    expect(announcing(advanceTo(start, 630))).toBe(false);
  });
  it('is not up before the battle or after it', () => {
    expect(announcing(reduce([created()]))).toBe(false);
    expect(announcing({ ...battle(), phase: 'lost' })).toBe(false);
  });
  it('is of the wave the battle begins with, when that is a later one', () => {
    const s = battle(1234, ['bottom-1'], { firstWave: 5 });
    expect([s.wave, s.level, s.waveBegan, announcing(s), newcomers(s)]).toEqual([5, 5, 0, true, ['brute']]);
    const tiers = battle(1234, ['bottom-1'], { firstWave: 4, programme: 'tiers' });
    expect([tiers.wave, announcing(tiers), newcomers(tiers)]).toEqual([4, true, ['brute']]);
  });
});
