import { beforeEach, describe, expect, it } from 'vitest';
import { WORLD } from '$features/map/world';
import { reduce } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { emergenceInterval, randomHeading, SHAMBLER } from './sim';

beforeEach(resetSequence);

describe('emergenceInterval', () => {
  it('is 40 ticks in the first minute and 2 fewer each minute after', () => {
    expect([0, 599, 600, 1200, 6000].map(emergenceInterval)).toEqual([40, 40, 38, 36, 20]);
  });
  it('never drops below 10', () => {
    expect(emergenceInterval(9000)).toBe(10);
    expect(emergenceInterval(90000)).toBe(10);
  });
});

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
  it('lets one out every 40 ticks in the first minute', () => {
    expect(advanceTo(battle(), 49).zombies).toHaveLength(1);
    expect(advanceTo(battle(), 50).zombies).toHaveLength(2);
    expect(advanceTo(battle(), 600).zombies.map((z) => z.id)).toHaveLength(15);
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
