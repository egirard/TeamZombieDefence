import { beforeEach, describe, expect, it } from 'vitest';
import { reduce, reduceOne } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, ZombieState } from '$lib/game/state';
import { generalStart, inReach, insideField } from './sim';
import { noticedGeneral } from '$features/zombies/sim';

beforeEach(resetSequence);

const started = () => [created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];

describe('generalStart', () => {
  it('is 90 units from the headquarters on the side facing the field', () => {
    expect(generalStart('bottom', { x: 800, y: 750 })).toEqual({ x: 800, y: 660 });
    expect(generalStart('top', { x: 800, y: 150 })).toEqual({ x: 800, y: 240 });
    expect(generalStart('left', { x: 150, y: 450 })).toEqual({ x: 240, y: 450 });
    expect(generalStart('right', { x: 1450, y: 450 })).toEqual({ x: 1360, y: 450 });
  });
});

describe('insideField', () => {
  it('leaves a point in the field alone and pulls one outside back to the edge', () => {
    expect(insideField({ x: 300, y: 400 })).toEqual({ x: 300, y: 400 });
    expect(insideField({ x: -50, y: 5000 })).toEqual({ x: 22, y: 878 });
  });
});

describe('a general', () => {
  it('appears beside the headquarters when the seat is taken, standing still', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })]);
    expect(s.generals).toEqual([{ seat: 'bottom-1', x: 223, y: 660, tx: 223, ty: 660, strikesAt: 0, outUntil: 0 }]);
  });
  it('stays put without orders', () => {
    expect(advanceTo(battle(), 200).generals[0]).toMatchObject({ x: 223, y: 660 });
  });
  it('walks 3 units a tick straight to where it is ordered and stops exactly there', () => {
    const events = [...started(), event('general/ordered', { seat: 'bottom-1', x: 223, y: 600, tick: 0 })];
    expect(reduce(events).generals[0]).toMatchObject({ x: 223, y: 660, tx: 223, ty: 600 });
    expect(reduce([...events, event('time/advanced', { tick: 1 })]).generals[0].y).toBeCloseTo(657, 9);
    expect(reduce([...events, event('time/advanced', { tick: 10 })]).generals[0].y).toBeCloseTo(630, 9);
    expect(reduce([...events, event('time/advanced', { tick: 20 })]).generals[0]).toMatchObject({ x: 223, y: 600 });
    expect(reduce([...events, event('time/advanced', { tick: 90 })]).generals[0]).toMatchObject({ x: 223, y: 600 });
  });
  it('walks diagonally at the same speed', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 1100, y: 260, tick: 0 }), event('time/advanced', { tick: 10 })]);
    expect(Math.hypot(s.generals[0].x - 223, s.generals[0].y - 660)).toBeCloseTo(30, 9);
  });
  it('turns to a new order given on the way, from where it is at that tick', () => {
    const s = reduce([
      ...started(),
      event('general/ordered', { seat: 'bottom-1', x: 223, y: 360, tick: 0 }),
      event('general/ordered', { seat: 'bottom-1', x: 423, y: 630, tick: 10 }),
      event('time/advanced', { tick: 20 })
    ]);
    expect(s.generals[0].y).toBeCloseTo(630, 9);
    expect(s.generals[0].x).toBeCloseTo(253, 9);
  });
  it('is sent to the edge of the field when ordered beyond it', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 9999, y: -3, tick: 0 })]);
    expect(s.generals[0]).toMatchObject({ tx: 1578, ty: 22 });
  });
});

describe('general/ordered is rejected', () => {
  it('before the battle starts', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('general/ordered', { seat: 'bottom-1', x: 1, y: 1 })]);
    expect(s.diagnostics[0].reason).toBe('generals take orders only during the battle');
  });
  it('for a seat nobody has taken', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'top-1', x: 1, y: 1, tick: 0 })]);
    expect(s.diagnostics[0].reason).toBe('no general for seat top-1');
  });
  it('without a point', () => {
    const s = reduce([...started(), event('general/ordered', { seat: 'bottom-1', x: 'left', tick: 0 }), event('general/ordered', { seat: 'bottom-1', x: 1, y: NaN, tick: 0 })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['general/ordered needs a point on the field', 'general/ordered needs a point on the field']);
    expect(s.generals[0]).toMatchObject({ tx: 223, ty: 660 });
  });
  it('after the battle is lost', () => {
    const s = reduce([...started(), event('time/advanced', { tick: 2500 }), event('general/ordered', { seat: 'bottom-1', x: 1, y: 1, tick: 2500 })]);
    expect(s.diagnostics[0].reason).toBe('generals take orders only during the battle');
  });
});

describe('a general fighting', () => {
  const zombie = (id: string, x: number, y: number): ZombieState => ({ id, kind: 'shambler', x, y, dx: 0, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0 });
  /** A battle with the hole silenced, the bottom general placed by hand in the open field, and the given zombies standing still. */
  const field = (zombies: ZombieState[], to = { x: 600, y: 300 }, seats = ['bottom-1']): GameState => {
    const s = battle(1234, seats);
    return { ...s, nextEmergence: Infinity, zombies, generals: s.generals.map((g) => (g.seat === 'bottom-1' ? { ...g, x: 600, y: 300, tx: to.x, ty: to.y } : g)) };
  };

  it('can reach the nearest zombie within 25 units and none beyond', () => {
    expect(inReach({ x: 600, y: 300 }, [zombie('far', 626, 300), zombie('a', 580, 300), zombie('b', 600, 310)])?.id).toBe('b');
    expect(inReach({ x: 600, y: 300 }, [zombie('far', 626, 300)])).toBeNull();
  });
  it('strikes a zombie in reach 5 ticks after it comes into reach and again 5 later, and it is gone', () => {
    let s = advanceTo(field([zombie('z', 620, 300)]), 1);
    expect(s.generals[0].strikesAt).toBe(6);
    expect(advanceTo(s, 5).zombies[0].health).toBe(2);
    expect(advanceTo(s, 6).zombies[0].health).toBe(1);
    expect(advanceTo(s, 10).zombies).toHaveLength(1);
    s = advanceTo(s, 11);
    expect(s.zombies).toEqual([]);
    expect(s.defeated).toBe(1);
    expect(advanceTo(s, 12).generals[0].strikesAt).toBe(0);
  });
  it('shares the bounty between the purses', () => {
    const s = advanceTo({ ...field([zombie('z', 620, 300)], undefined, ['bottom-1', 'left-1']), fullPayout: true }, 11);
    expect(s.purses).toEqual({ 'bottom-1': 11, 'left-1': 11 });
  });
  it('does not go after a zombie that is out of reach', () => {
    // 100 units away: too far for the zombie to notice the general, and the general stays where they were sent.
    const s = advanceTo(field([zombie('z', 700, 300)]), 30);
    expect(s.zombies[0]).toMatchObject({ health: 2, x: 700 });
    expect(s.generals[0]).toMatchObject({ x: 600, y: 300, strikesAt: 0 });
  });
  it('strikes on the march: a zombie on the way is cut down and the general walks on', () => {
    const s = advanceTo(field([zombie('z', 700, 310)], { x: 900, y: 300 }), 60);
    expect(s.zombies).toEqual([]);
    expect(s.defeated).toBe(1);
    expect(advanceTo(s, 100).generals[0]).toMatchObject({ x: 900, y: 300, strikesAt: 0, outUntil: 0 });
  });
});

describe('a shambler that notices a general', () => {
  const zombie = (id: string, x: number, y: number): ZombieState => ({ id, kind: 'shambler', x, y, dx: 0, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0 });
  const field = (zombies: ZombieState[]): GameState => {
    const s = battle();
    return { ...s, nextEmergence: Infinity, zombies, generals: s.generals.map((g) => ({ ...g, x: 600, y: 300, tx: 600, ty: 300 })) };
  };

  it('sees one within 90 units, and not one who is out of action', () => {
    const g = battle().generals[0];
    expect(noticedGeneral({ x: g.x + 90, y: g.y }, [g])?.seat).toBe('bottom-1');
    expect(noticedGeneral({ x: g.x + 91, y: g.y }, [g])).toBeNull();
    expect(noticedGeneral({ x: g.x + 10, y: g.y }, [{ ...g, outUntil: 50 }])).toBeNull();
  });
  it('walks straight at them at its own speed', () => {
    const s = advanceTo(field([zombie('z', 680, 300)]), 1);
    expect(s.zombies[0].mood).toBe('approach');
    expect(s.zombies[0].x).toBeCloseTo(678.8, 9);
  });
  it('alone, is cut down before it can take hold: the general needs 10 ticks and it needs 12', () => {
    const s = advanceTo(field([zombie('z', 620, 300)]), 11);
    expect(s.zombies).toEqual([]);
    expect(advanceTo(s, 30).generals[0]).toMatchObject({ x: 600, y: 300, outUntil: 0 });
  });
  it('with another, catches the general: carried back beside the headquarters and out of action for 100 ticks', () => {
    let s = advanceTo(field([zombie('a', 620, 300), zombie('b', 580, 300)]), 12);
    expect(s.zombies.map((z) => z.id)).toEqual(['b']);
    expect(s.generals[0]).toMatchObject({ x: 600, y: 300, outUntil: 0 });
    s = advanceTo(s, 13);
    expect(s.generals[0]).toEqual({ seat: 'bottom-1', x: 223, y: 660, tx: 223, ty: 660, strikesAt: 0, outUntil: 113 });
    // The zombie that did it has nothing left to go for and wanders off.
    expect(advanceTo(s, 14).zombies[0].mood).toBe('wander');
    expect(advanceTo(s, 112).generals[0].outUntil).toBe(113);
    expect(advanceTo(s, 113).generals[0].outUntil).toBe(0);
  });
  it('leaves a general who is out of action deaf to orders and unable to recruit', () => {
    const s = advanceTo(field([zombie('a', 620, 300), zombie('b', 580, 300)]), 13);
    const ordered = reduceOne(s, event('general/ordered', { seat: 'bottom-1', x: 400, y: 400, tick: 20 }));
    expect(ordered.diagnostics.at(-1)?.reason).toBe('the general is out of action');
    expect(ordered.generals[0]).toMatchObject({ tx: 223, ty: 660 });
    const recruited = reduceOne(s, event('defender/recruited', { seat: 'bottom-1', kind: 'sentry', tick: 20 }));
    expect(recruited.diagnostics.at(-1)?.reason).toBe('the general is out of action');
    expect(recruited.defenders).toEqual([]);
    // Back in action, both work again.
    expect(reduceOne(s, event('general/ordered', { seat: 'bottom-1', x: 400, y: 400, tick: 113 })).generals[0]).toMatchObject({ tx: 400, ty: 400 });
  });
  it('goes for the headquarters when its walls are nearer than the general', () => {
    const s = battle();
    // 60 units from the walls of the headquarters at (223, 750), 80 from the general moved to (403, 750).
    const near = { ...s, nextEmergence: Infinity, zombies: [zombie('z', 328, 750)], generals: s.generals.map((g) => ({ ...g, x: 408, y: 750, tx: 408, ty: 750 })) };
    expect(advanceTo(near, 1).zombies[0].x).toBeLessThan(328);
  });
});
