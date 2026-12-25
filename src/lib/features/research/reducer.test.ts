import { beforeEach, describe, expect, it } from 'vitest';
import { reduce, reduceOne } from '$lib/game/reduce';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { advanceTo } from '$lib/game/sim';
import { describe as tell, effect, IMPROVEMENTS, improvementBlocked, KINDS, knows, LEARN, researchBlocked, researchReady, stat } from './rules';

beforeEach(resetSequence);

/** A battle with research, begun with wave `from`, with bottom-1 seated. */
const started = (from = 1) => [created('ABCDE', undefined, { research: undefined, ...(from > 1 ? { firstWave: from } : {}) }), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
const reasons = (events: ReturnType<typeof started>) => reduce(events).diagnostics.map((d) => d.reason);

describe('what a seat knows', () => {
  it('is swordsmen alone at the start of a battle with research', () => {
    const s = reduce(started());
    expect(KINDS.filter((kind) => knows(s, 'bottom-1', kind))).toEqual(['swordsman']);
  });

  it('is every kind in a battle without research, where nothing can be learned', () => {
    const s = battle();
    expect(KINDS.every((kind) => knows(s, 'bottom-1', kind))).toBe(true);
    expect(KINDS.map((kind) => researchBlocked(s, 'bottom-1', kind))).toEqual(KINDS.map(() => 'known'));
    expect(researchReady(s, 'bottom-1')).toBe(0);
  });

  it('comes on offer one kind a wave, in the order archer, ditch, wall, net-thrower, flamethrower', () => {
    expect(KINDS.map((kind) => LEARN[kind].wave)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(KINDS).toEqual(['swordsman', 'archer', 'ditch', 'wall', 'netter', 'flamer']);
  });

  it('is described for every kind', () => {
    for (const kind of KINDS) {
      expect(tell(kind).name).not.toBe('');
      expect(tell(kind).properties.length).toBeGreaterThan(1);
    }
  });
});

describe('researchBlocked', () => {
  it('says the wave is not out yet, then that the purse is short, then nothing', () => {
    const first = reduce(started());
    expect(researchBlocked(first, 'bottom-1', 'archer')).toBe('wave');
    const second = reduce(started(2));
    expect(second.wave).toBe(2);
    expect(researchBlocked(second, 'bottom-1', 'archer')).toBe(null);
    expect(researchBlocked(second, 'bottom-1', 'ditch')).toBe('wave');
    // The archer, and with 10 coins either of the swordsman's two cheaper improvements.
    expect(researchReady(second, 'bottom-1')).toBe(3);
    expect(researchReady({ ...second, purses: { 'bottom-1': 7 } }, 'bottom-1')).toBe(0);
    expect(researchBlocked({ ...second, purses: { 'bottom-1': 9 } }, 'bottom-1', 'archer')).toBe('coins');
  });
});

describe('kind/learned', () => {
  it('takes the coins and lets the seat recruit the kind, which it could not before', () => {
    const recruit = (tick: number) => event('defender/recruited', { seat: 'bottom-1', kind: 'archer', tick });
    const s = reduce([...started(2), recruit(1), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 2 })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['seat bottom-1 has not learned the archer']);
    expect(s.research).toEqual({ 'bottom-1': ['archer'] });
    expect(s.purses['bottom-1']).toBe(0);
    expect(knows(s, 'bottom-1', 'archer')).toBe(true);
    expect(researchBlocked(s, 'bottom-1', 'archer')).toBe('known');
  });

  it('is one seat\'s own: another seat still has to learn it', () => {
    const s = reduce([...started(2), event('seat/taken', { seat: 'top-1', uid: 'b', tick: 1 }), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 2 })]);
    expect(knows(s, 'top-1', 'archer')).toBe(false);
    expect(s.purses).toEqual({ 'bottom-1': 0, 'top-1': 10 });
  });

  it('keeps a work from being started until it is learned', () => {
    expect(reasons([...started(3), event('work/started', { seat: 'bottom-1', kind: 'ditch', x: 223, y: 560, tick: 1 })])).toEqual(['seat bottom-1 has not learned the ditch']);
    const s = reduce([...started(3), event('kind/learned', { seat: 'bottom-1', kind: 'ditch', tick: 1 }), event('time/advanced', { tick: 200 })]);
    expect(s.diagnostics).toEqual([]);
    expect(knows(s, 'bottom-1', 'ditch')).toBe(true);
  });

  it('is refused before its wave, without the coins, twice, for no kind or seat, outside the battle and while paused', () => {
    expect(reasons([...started(), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 5 })])).toEqual(['the archer is on offer from wave 2']);
    expect(reasons([...started(6), event('kind/learned', { seat: 'bottom-1', kind: 'flamer', tick: 5 })])).toEqual(['not enough coins']);
    expect(reasons([...started(2), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 5 }), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 6 })])).toEqual(['seat bottom-1 already knows the archer']);
    expect(reasons([...started(2), event('kind/learned', { seat: 'bottom-1', kind: 'swordsman', tick: 5 })])).toEqual(['seat bottom-1 already knows the swordsman']);
    expect(reasons([...started(2), event('kind/learned', { seat: 'bottom-1', kind: 'catapult', tick: 5 })])).toEqual(['nothing to learn called catapult']);
    expect(reasons([...started(2), event('kind/learned', { seat: 'top-1', kind: 'archer', tick: 5 })])).toEqual(['no purse for seat top-1']);
    expect(reasons([created('ABCDE', undefined, { research: undefined }), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('kind/learned', { seat: 'bottom-1', kind: 'archer' })])).toEqual(['research is done only during the battle']);
    expect(reasons([...started(2), event('game/paused', { seat: 'bottom-1', tick: 5 }), event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 5 })])).toEqual(['the battle is paused']);
  });
});

describe('game/created', () => {
  it('takes research off and nothing else', () => {
    expect(reduce([created('ABCDE', undefined, { research: 'free' })]).diagnostics.map((d) => d.reason)).toEqual(['research is on unless it is off']);
    expect(reduce([created()]).researchOff).toBe(true);
    expect(reduce([created('ABCDE', undefined, { research: undefined })]).researchOff).toBe(false);
  });
});

describe('improvements', () => {
  const buy = (id: string, tick: number, seat = 'bottom-1') => event('improvement/bought', { seat, improvement: id, tick });
  const recruit = (kind: string, tick: number) => event('defender/recruited', { seat: 'bottom-1', kind, tick });

  it('are two or three to each kind of defender, each changing one number that the kind has', () => {
    for (const kind of ['swordsman', 'archer', 'netter', 'flamer'] as const) expect(IMPROVEMENTS.filter((i) => i.kind === kind).length).toBeGreaterThanOrEqual(2);
    for (const i of IMPROVEMENTS) {
      expect(stat([], i.kind, i.stat)).toEqual(expect.any(Number));
      expect(stat([i.id], i.kind, i.stat)).toBe(i.to);
      expect(i.to).not.toBe(stat([], i.kind, i.stat));
      expect(effect(i).from).not.toBe(effect(i).to);
    }
  });

  it('leave a kind as it was for a seat that has not bought them, and for every other kind', () => {
    expect(stat(undefined, 'archer', 'range')).toBe(180);
    expect(stat(['archer', 'archer-quivers'], 'archer', 'range')).toBe(180);
    expect(stat(['archer-longbows'], 'archer', 'range')).toBe(240);
    expect(stat(['archer-longbows'], 'flamer', 'range')).toBe(110);
  });

  it('show in what the seat is told about the kind', () => {
    expect(tell('swordsman').properties).toContainEqual(['Health', '4']);
    expect(tell('swordsman', ['swordsman-armour']).properties).toContainEqual(['Health', '7']);
    expect(tell('archer', ['archer-quickdraw']).properties).toContainEqual(['Shoots every', '1 s']);
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'netter-heavy')!)).toEqual({ label: 'Net holds', from: '6 s', to: '10 s' });
  });

  it('can be bought for a kind the seat knows, with the coins, once', () => {
    const s = reduce(started());
    const armour = IMPROVEMENTS.find((i) => i.id === 'swordsman-armour')!;
    const longbows = IMPROVEMENTS.find((i) => i.id === 'archer-longbows')!;
    expect(improvementBlocked(s, 'bottom-1', armour)).toBe(null);
    expect(improvementBlocked(s, 'bottom-1', longbows)).toBe('kind');
    expect(improvementBlocked({ ...s, purses: { 'bottom-1': 7 } }, 'bottom-1', armour)).toBe('coins');
    expect(improvementBlocked({ ...s, research: { 'bottom-1': ['swordsman-armour'] } }, 'bottom-1', armour)).toBe('known');
    // Armour (8) and stamina (8) cannot both be afforded from 10 coins; sharp blades (12) not at all: one thing is ready.
    expect(researchReady(s, 'bottom-1')).toBe(2);
    expect(improvementBlocked(battle(), 'bottom-1', armour)).toBe('kind');
  });

  it('take the coins, and a swordsman posted afterwards has the better health', () => {
    const s = reduce([...started(), buy('swordsman-armour', 1), event('time/advanced', { tick: 2 })]);
    expect(s.diagnostics).toEqual([]);
    expect(s.purses['bottom-1']).toBe(2);
    expect(s.research['bottom-1']).toEqual(['swordsman-armour']);
    const posted = reduce([...started(), recruit('swordsman', 1), buy('swordsman-stamina', 2)]);
    expect(posted.diagnostics.map((d) => d.reason)).toEqual(['not enough coins']);
  });

  it('hold at once for the seat\'s defenders on the field: what is added to the kind is added to what each has left', () => {
    const base = [...started(), recruit('swordsman', 1)];
    const before = reduce(base);
    expect(before.defenders[0]).toMatchObject({ health: 4, supply: 24 });
    // Give the purse the coins by hand, as bounties would.
    const rich = { ...before, purses: { 'bottom-1': 20 }, defenders: [{ ...before.defenders[0], health: 2, supply: 5 }] };
    const after = reduceOne(reduceOne(rich, buy('swordsman-armour', 2)), buy('swordsman-stamina', 3));
    expect(after.diagnostics).toEqual([]);
    expect(after.defenders[0]).toMatchObject({ health: 5, supply: 21 });
    expect(after.purses['bottom-1']).toBe(4);
  });

  it('are refused for a kind not learned, twice, without the coins, by an unknown name, and in a battle without research', () => {
    expect(reasons([...started(2), buy('archer-longbows', 5)])).toEqual(['seat bottom-1 has not learned the archer']);
    expect(reasons([...started(), buy('swordsman-armour', 5), buy('swordsman-armour', 6)])).toEqual(['seat bottom-1 already has swordsman-armour']);
    expect(reasons([...started(), buy('swordsman-blades', 5)])).toEqual(['not enough coins']);
    expect(reasons([...started(), buy('swordsman-wings', 5)])).toEqual(['no improvement called swordsman-wings']);
    expect(reasons([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 }), buy('swordsman-armour', 5)])).toEqual(['seat bottom-1 has not learned the swordsman']);
  });
});

describe('improvements to works', () => {
  const buy = (id: string, tick: number) => event('improvement/bought', { seat: 'bottom-1', improvement: id, tick });
  const start = (kind: string, x: number, y: number, tick: number) => event('work/started', { seat: 'bottom-1', kind, x, y, tick });
  /** A battle begun at wave 4 in which bottom-1 knows both works and has coins to spare. */
  const builder = (research: string[] = []) => ({ ...reduce(started(4)), purses: { 'bottom-1': 60 }, research: { 'bottom-1': ['ditch', 'wall', ...research] } });
  const length = (w: { ax: number; ay: number; bx: number; by: number }) => Math.hypot(w.bx - w.ax, w.by - w.ay);

  it('are two to each work', () => {
    expect(IMPROVEMENTS.filter((i) => i.kind === 'ditch').map((i) => i.stat)).toEqual(['slow', 'health']);
    expect(IMPROVEMENTS.filter((i) => i.kind === 'wall').map((i) => i.stat)).toEqual(['health', 'maxLength']);
  });

  it('long walls: a wall runs up to 300 units where it stopped at 200', () => {
    // The general stands at (223, 660); the tap is 500 units to his right.
    expect(length(reduceOne(builder(), start('wall', 723, 660, 1)).works[0])).toBeCloseTo(200, 6);
    const long = reduceOne(builder(['wall-long']), start('wall', 723, 660, 1));
    expect(length(long.works[0])).toBeCloseTo(300, 6);
    expect(long.works[0].doneAt).toBe(301);
    expect(length(reduceOne(builder(['wall-long']), start('ditch', 723, 660, 1)).works[0])).toBeCloseTo(260, 6);
  });

  it('thick walls and lined banks: a new work takes twice the blows or spadefuls', () => {
    expect(reduceOne(builder(), start('wall', 423, 660, 1)).works[0].health).toBe(5);
    expect(reduceOne(builder(['wall-thick']), start('wall', 423, 660, 1)).works[0].health).toBe(10);
    expect(reduceOne(builder(['ditch-lined']), start('ditch', 423, 660, 1)).works[0].health).toBe(6);
  });

  it('are added to the seat\'s works already standing, and to no one else\'s and no other kind', () => {
    let s = reduceOne(reduceOne(builder(), start('wall', 423, 660, 1)), start('ditch', 223, 460, 2));
    s = { ...s, works: [{ ...s.works[0], health: 2 }, s.works[1], { ...s.works[0], id: 'w9', seat: 'top-1' }] };
    s = reduceOne(s, buy('wall-thick', 3));
    expect(s.diagnostics).toEqual([]);
    expect(s.works.map((w) => w.health)).toEqual([7, 3, 5]);
    expect(s.defenders).toEqual([]);
  });

  it('deep ditches: a zombie in that seat\'s ditch moves at a quarter of its speed, in another seat\'s at 0.4', () => {
    const ditch = { id: 'w1', seat: 'bottom-1' as const, kind: 'ditch' as const, ax: 500, ay: 300, bx: 700, by: 300, startedAt: 0, doneAt: 1, health: 3 };
    const walker = { id: 'z', kind: 'shambler' as const, x: 600, y: 300, dx: 1, dy: 0, legEnds: 99999, mood: 'wander' as const, health: 2, born: 99999, strikesAt: 0, heldUntil: 0 };
    const field = (research: Record<string, string[]>) => ({ ...battle(), nextEmergence: Infinity, zombies: [walker], works: [ditch], research });
    expect(advanceTo(field({}), 10).zombies[0].x).toBeCloseTo(600 + 10 * 1.2 * 0.4, 6);
    expect(advanceTo(field({ 'bottom-1': ['ditch-deep'] }), 10).zombies[0].x).toBeCloseTo(600 + 10 * 1.2 * 0.25, 6);
    expect(advanceTo(field({ 'top-1': ['ditch-deep'] }), 10).zombies[0].x).toBeCloseTo(600 + 10 * 1.2 * 0.4, 6);
  });
});
