import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce } from '$lib/game/reduce';
import type { DefenderState, GameState, ZombieState } from '$lib/game/state';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { HEALTH } from '$features/defenders/rules';
import { reduceDefenders } from '$features/defenders/reducer';
import { BRUTE, kindOf, SHAMBLER, TIERS, TIER_WAVES } from './sim';

beforeEach(resetSequence);

const brute = (x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id: 'z1', kind: 'brute', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: BRUTE.health, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const defender = (kind: DefenderState['kind'], x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind, px: x, py: y, x, y, strikesAt: 0, quarry: null, health: HEALTH[kind], supply: 99, ...extra
});
/** A battle with the hole silenced and only the given units on the field. Its archers are feared: fighters like the others, who stand where they are put. */
const field = (zombies: ZombieState[], defenders: DefenderState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(),
  fearedArchers: true,
  nextEmergence: Infinity,
  generals: [],
  hqs: [],
  zombies,
  defenders,
  ...extra
});

describe('brutes', () => {
  it('are big and tough, a little quicker than a shambler, worth 6 coins, and the only tier that fights defenders', () => {
    expect(BRUTE).toEqual({ ...SHAMBLER, speed: 1.3, radius: 16, notice: 140, health: 10, bounty: 6, fights: true });
    expect(Object.values(TIERS).filter((t) => t.fights)).toEqual([BRUTE]);
  });
  it('come with the fourth wave, every fourth zombie of it, and with every wave after', () => {
    expect([0, 1, 2, 3, 4].map((i) => kindOf(TIER_WAVES[4 - 1], i))).toEqual(['shambler', 'runner', 'stalker', 'brute', 'shambler']);
    for (let wave = 1; wave <= 3; wave++) expect(TIER_WAVES[wave - 1].mix).not.toContain('brute');
    for (let wave = 4; wave <= TIER_WAVES.length; wave++) expect(TIER_WAVES[wave - 1].mix).toContain('brute');
  });
  it('walk up to a defender they notice within 140 units, where a shambler would run', () => {
    const s = advanceTo(field([brute(430, 300)], [defender('archer', 300, 300, { health: 99 })]), 10);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(417, 9);
    expect(advanceTo(field([brute(441, 300, { dx: 0, dy: 1 })], [defender('archer', 300, 300)]), 1).zombies[0].mood).toBe('wander');
  });
  it('stop 32 units from him and strike 20 ticks later, and every 20 after that', () => {
    // The archer shoots it all the while: the brute is given health to spare, and he a third point.
    let s = advanceTo(field([brute(340, 300, { health: 99 })], [defender('archer', 300, 300, { health: 3 })]), 7);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(332, 9);
    s = advanceTo(s, 8);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack', strikesAt: 28 });
    s = advanceTo(s, 27);
    expect(s.defenders[0].health).toBe(3);
    s = advanceTo(s, 28);
    expect(s.defenders[0].health).toBe(2);
    s = advanceTo(s, 48);
    expect(s.defenders[0].health).toBe(1);
  });
  it('strike a defender down: he is gone, and the brute goes back to wandering', () => {
    let s = advanceTo(field([brute(332, 300, { health: 99 })], [defender('archer', 300, 300)]), 40);
    expect(s.defenders.map((d) => d.health)).toEqual([1]);
    s = advanceTo(s, 41);
    expect(s.defenders).toEqual([]);
    expect(s.recruited).toBe(0);
    expect(advanceTo(s, 42).zombies[0].mood).toBe('wander');
  });
  it('go for a defender before a headquarters or a general', () => {
    // Beside the bottom headquarters (223, 750) and its general (223, 660), with a sentry's post further off.
    const s0 = battle();
    const s = advanceTo(field([brute(223, 600, { health: 99 })], [defender('archer', 330, 600, { health: 99 })], { hqs: s0.hqs, generals: s0.generals }), 5);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(229.5, 9);
    expect(s.zombies[0].y).toBeCloseTo(600, 9);
  });
  it('lose to a sentry, who is left hurt', () => {
    // He strikes every 5 ticks, the brute every 20: ten blows take 50 ticks from when he is in reach.
    const s = advanceTo(field([brute(380, 300)], [defender('sentry', 300, 300)]), 80);
    expect(s.zombies).toEqual([]);
    expect(s.defenders[0].health).toBeLessThan(4);
    expect(s.defenders[0].health).toBeGreaterThan(0);
    expect(s.purses['bottom-1']).toBe(16);
  });
  it('beat a lone archer', () => {
    const s = advanceTo(field([brute(438, 300, { dx: -1 })], [defender('archer', 300, 300)]), 200);
    expect(s.defenders).toEqual([]);
    expect(s.zombies).toHaveLength(1);
    expect(s.zombies[0].health).toBeLessThan(10);
  });
});

describe('defenders', () => {
  it('have health by kind: trooper 2, sentry 4, flamethrower 3, archer, net-thrower and ditch digger 2', () => {
    expect(HEALTH).toEqual({ trooper: 2, sentry: 4, archer: 2, netter: 2, flamer: 3, ditcher: 2, waller: 2 });
  });
  it('keep their own numbers when one before them has fallen', () => {
    const recruit = (tick: number) => event('defender/recruited', { seat: 'bottom-1', kind: 'sentry', tick });
    const first = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 }), recruit(0)]);
    expect(first).toMatchObject({ recruited: 1, defenders: [{ id: 'd1', health: 4 }] });
    // He falls; the next recruit is d2, not d1 again.
    const next = reduceDefenders({ ...first, defenders: [], purses: { 'bottom-1': 10 } }, recruit(0)) as GameState;
    expect(next.defenders.map((d) => d.id)).toEqual(['d2']);
    expect(next.recruited).toBe(2);
  });
});
