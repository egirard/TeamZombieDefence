import { beforeEach, describe, expect, it } from 'vitest';
import { reduce, reduceOne } from '$lib/game/reduce';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { advanceTo } from '$lib/game/sim';
import { describe as tell, effect, improvement, IMPROVEMENTS, improvementBlocked, improvementsIn, improvementsOf, KINDS, knows, LEARN, researchBlocked, researchReady, stat } from './rules';

beforeEach(resetSequence);

/** A battle with research, begun with wave `from`, with bottom-1 seated. */
const started = (from = 1) => [created('ABCDE', undefined, { research: undefined, ...(from > 1 ? { firstWave: from } : {}) }), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
const reasons = (events: ReturnType<typeof started>) => reduce(events).diagnostics.map((d) => d.reason);
/** The same battle with coins in bottom-1's purse given by hand, as bounties would, and then more events. */
const rich = (from: number, coins: number, ...more: ReturnType<typeof event>[]) => more.reduce(reduceOne, { ...reduce(started(from)), purses: { 'bottom-1': coins } });
const said = (s: { diagnostics: { reason: string }[] }) => s.diagnostics.map((d) => d.reason);

describe('what a seat knows', () => {
  it('is troopers and sentries alone at the start of a battle with research', () => {
    const s = reduce(started());
    expect(KINDS.filter((kind) => knows(s, 'bottom-1', kind))).toEqual(['trooper', 'sentry']);
  });

  it('is every kind in a battle without research, where nothing can be learned', () => {
    const s = battle();
    expect(KINDS.every((kind) => knows(s, 'bottom-1', kind))).toBe(true);
    expect(KINDS.map((kind) => researchBlocked(s, 'bottom-1', kind))).toEqual(KINDS.map(() => 'known'));
    expect(researchReady(s, 'bottom-1')).toBe(0);
  });

  it('comes on offer one kind a wave after the trooper and the sentry, in the order archer, ditch digger, wall builder, net-thrower, flamethrower', () => {
    expect(KINDS.map((kind) => LEARN[kind].wave)).toEqual([1, 1, 2, 3, 4, 5, 6]);
    expect(KINDS).toEqual(['trooper', 'sentry', 'archer', 'ditcher', 'waller', 'netter', 'flamer']);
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
    // The 10 coins a seat starts with buy no research at all.
    expect(researchBlocked(second, 'bottom-1', 'archer')).toBe('coins');
    expect(researchReady(second, 'bottom-1')).toBe(0);
    const saved = { ...second, purses: { 'bottom-1': 30 } };
    expect(researchBlocked(saved, 'bottom-1', 'archer')).toBe(null);
    expect(researchBlocked(saved, 'bottom-1', 'ditcher')).toBe('wave');
    // The archer, and either of the sentry's two cheaper improvements.
    expect(researchReady(saved, 'bottom-1')).toBe(3);
    expect(researchBlocked({ ...second, purses: { 'bottom-1': 29 } }, 'bottom-1', 'archer')).toBe('coins');
  });
});

describe('kind/learned', () => {
  const learn = (kind: string, tick: number, seat = 'bottom-1') => event('kind/learned', { seat, kind, tick });

  it('is dear: every kind to be learned costs more than the purse a seat starts with', () => {
    for (const kind of KINDS.slice(2)) expect(LEARN[kind].cost).toBeGreaterThanOrEqual(30);
  });

  it('takes the coins and lets the seat recruit the kind, which it could not before', () => {
    const recruit = (tick: number) => event('defender/recruited', { seat: 'bottom-1', kind: 'archer', tick });
    const s = rich(2, 38, recruit(1), learn('archer', 2), recruit(3));
    expect(said(s)).toEqual(['the table has not learned the archer']);
    expect(s.research).toEqual(['archer']);
    expect(s.purses['bottom-1']).toBe(0);
    expect(s.defenders.map((d) => d.kind)).toEqual(['archer']);
    expect(researchBlocked(s, 'bottom-1', 'archer')).toBe('known');
  });

  it('is the whole table\'s: one seat pays, and every seat knows the kind', () => {
    const s = reduceOne({ ...reduce([...started(2), event('seat/taken', { seat: 'top-1', uid: 'b', tick: 1 })]), purses: { 'bottom-1': 30, 'top-1': 10 } }, learn('archer', 2));
    expect(s.purses).toEqual({ 'bottom-1': 0, 'top-1': 10 });
    expect(knows(s, 'top-1', 'archer')).toBe(true);
    expect(researchBlocked(s, 'top-1', 'archer')).toBe('known');
    const posted = reduceOne(s, event('defender/recruited', { seat: 'top-1', kind: 'archer', tick: 3 }));
    expect(posted.diagnostics).toEqual([]);
    expect(posted.defenders.map((d) => [d.seat, d.kind])).toEqual([['top-1', 'archer']]);
  });

  it('keeps a wall builder from being recruited until he is learned: from wave 4, for 45 coins', () => {
    expect(reasons([...started(4), event('defender/recruited', { seat: 'bottom-1', kind: 'waller', tick: 1 })])).toEqual(['the table has not learned the waller']);
    expect(LEARN.waller).toEqual({ wave: 4, cost: 45 });
    const s = rich(4, 60, learn('waller', 1), event('defender/recruited', { seat: 'bottom-1', kind: 'waller', tick: 2 }), event('time/advanced', { tick: 200 }));
    expect(s.diagnostics).toEqual([]);
    expect(knows(s, 'bottom-1', 'waller')).toBe(true);
    expect(s.purses['bottom-1']).toBe(60 - 45 - 8);
    expect(s.works.map((w) => w.kind)).toEqual(['wall', 'wall']);
  });

  it('keeps a ditch digger from being recruited until he is learned: from wave 3, for 30 coins', () => {
    const recruit = (tick: number) => event('defender/recruited', { seat: 'bottom-1', kind: 'ditcher', tick });
    expect(LEARN.ditcher).toEqual({ wave: 3, cost: 30 });
    expect(reasons([...started(2), learn('ditcher', 1)])).toEqual(['the ditcher is on offer from wave 3']);
    const s = rich(3, 40, recruit(1), learn('ditcher', 2), recruit(3));
    expect(said(s)).toEqual(['the table has not learned the ditcher']);
    expect(s.purses['bottom-1']).toBe(5);
    expect(s.defenders.map((d) => d.kind)).toEqual(['ditcher']);
    // What the table knew as the ditch is nothing to learn any more.
    expect(said(rich(3, 40, learn('ditch', 1)))).toEqual(['nothing to learn called ditch']);
  });

  it('is refused before its wave, without the coins, twice, for no kind or seat, outside the battle and while paused', () => {
    expect(reasons([...started(), learn('archer', 5)])).toEqual(['the archer is on offer from wave 2']);
    expect(reasons([...started(2), learn('archer', 5)])).toEqual(['not enough coins']);
    expect(said(rich(2, 90, learn('archer', 5), learn('archer', 6)))).toEqual(['the table already knows the archer']);
    expect(reasons([...started(2), learn('sentry', 5)])).toEqual(['the table already knows the sentry']);
    expect(reasons([...started(2), learn('catapult', 5)])).toEqual(['nothing to learn called catapult']);
    expect(reasons([...started(2), learn('archer', 5, 'top-1')])).toEqual(['no purse for seat top-1']);
    expect(reasons([created('ABCDE', undefined, { research: undefined }), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('kind/learned', { seat: 'bottom-1', kind: 'archer' })])).toEqual(['research is done only during the battle']);
    expect(reasons([...started(2), event('game/paused', { seat: 'bottom-1', tick: 5 }), learn('archer', 5)])).toEqual(['the battle is paused']);
  });
});

describe('game/created', () => {
  it('gives every seat 10 coins to start with, or the purse the game was created with', () => {
    const seated = (options: Record<string, unknown>) => reduce([created('ABCDE', undefined, options), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('seat/taken', { seat: 'top-1', uid: 'b' })]);
    expect(seated({}).purses).toEqual({ 'bottom-1': 10, 'top-1': 10 });
    expect(seated({ purse: 60 }).purses).toEqual({ 'bottom-1': 60, 'top-1': 60 });
    expect(seated({ purse: 0 }).purses).toEqual({ 'bottom-1': 0, 'top-1': 0 });
    for (const purse of [-1, 2.5, 1000, '60']) expect(reduce([created('ABCDE', undefined, { purse })]).diagnostics.map((d) => d.reason)).toEqual(['a seat starts with 0 to 999 coins']);
  });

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
    for (const kind of ['sentry', 'archer', 'netter', 'flamer'] as const) expect(IMPROVEMENTS.filter((i) => i.kind === kind).length).toBeGreaterThanOrEqual(2);
    for (const i of IMPROVEMENTS) {
      // Each is tried in a battle that offers it: the archer's differ with whether his arrows are counted.
      const quivers = i.arrows === 'counted';
      expect(stat([], i.kind, i.stat, quivers)).toEqual(expect.any(Number));
      expect(stat([i.id], i.kind, i.stat, quivers)).toBe(i.to);
      expect(i.to).not.toBe(stat([], i.kind, i.stat, quivers));
      expect(effect(i).from).not.toBe(effect(i).to);
    }
  });

  it('for the archer are practice, longbows and mastery, or with counted arrows full quivers, longbows and quick draw', () => {
    expect(improvementsOf('archer').map((i) => i.id)).toEqual(['archer-practice', 'archer-longbows', 'archer-mastery']);
    expect(improvementsOf('archer', true).map((i) => i.id)).toEqual(['archer-quivers', 'archer-longbows', 'archer-quickdraw']);
    expect(improvementsIn(false).filter((i) => i.kind !== 'archer')).toEqual(improvementsIn(true).filter((i) => i.kind !== 'archer'));
    // He shoots every 45 ticks, with practice every 30 and with mastery every 15, whatever else was bought.
    expect(stat([], 'archer', 'shootEvery')).toBe(45);
    expect(stat(['archer-practice'], 'archer', 'shootEvery')).toBe(30);
    expect(stat(['archer-mastery', 'archer-practice'], 'archer', 'shootEvery')).toBe(15);
    expect(stat(['archer-quickdraw', 'archer-quivers'], 'archer', 'shootEvery')).toBe(45);
    expect(stat(['archer-quickdraw', 'archer-practice'], 'archer', 'shootEvery', true)).toBe(10);
    expect(stat([], 'archer', 'supply', true)).toBe(20);
    expect(stat(['archer-quivers'], 'archer', 'supply', true)).toBe(35);
    expect(effect(improvement('archer-practice')!)).toEqual({ label: 'Shoots every', from: '4.5 s', to: '3 s' });
    expect(effect(improvement('archer-quickdraw', true)!)).toEqual({ label: 'Shoots every', from: '1.5 s', to: '1 s' });
  });

  it('are bought only in a battle that offers them', () => {
    const s = rich(2, 200, event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 1 }), buy('archer-quickdraw', 2), buy('archer-quivers', 3), buy('archer-practice', 4));
    expect(said(s)).toEqual(['no improvement called archer-quickdraw', 'no improvement called archer-quivers']);
    expect(s.research).toEqual(['archer', 'archer-practice']);
    const counted = [buy('archer-practice', 2), buy('archer-quivers', 3)].reduce(reduceOne, { ...rich(2, 200, event('kind/learned', { seat: 'bottom-1', kind: 'archer', tick: 1 })), quivers: true });
    expect(said(counted)).toEqual(['no improvement called archer-practice']);
    expect(counted.research).toEqual(['archer', 'archer-quivers']);
    expect(improvementBlocked(counted, 'bottom-1', improvement('archer-mastery')!)).toBe('kind');
  });

  it('an archer is told without his arrows, which have no end, and with them where they are counted', () => {
    expect(tell('archer').properties).toEqual([['Health', '2'], ['Shoots every', '4.5 s'], ['Range', '180']]);
    expect(tell('archer', ['archer-quivers'], true).properties).toEqual([['Health', '2'], ['Arrows', '35'], ['Shoots every', '1.5 s'], ['Range', '180']]);
  });

  it('leave a kind as it was for a table that has not bought them, and for every other kind', () => {
    expect(stat([], 'archer', 'range')).toBe(180);
    expect(stat(['archer', 'archer-quivers'], 'archer', 'range')).toBe(180);
    expect(stat(['archer-longbows'], 'archer', 'range')).toBe(240);
    expect(stat(['archer-longbows'], 'flamer', 'range')).toBe(110);
  });

  it('show in what the seat is told about the kind', () => {
    expect(tell('sentry').properties).toContainEqual(['Health', '4']);
    expect(tell('sentry', ['sentry-armour']).properties).toContainEqual(['Health', '7']);
    expect(tell('archer', ['archer-mastery']).properties).toContainEqual(['Shoots every', '1.5 s']);
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'netter-heavy')!)).toEqual({ label: 'Net holds', from: '6 s', to: '10 s' });
  });

  it('are dear: each costs at least 25 coins', () => {
    expect(Math.min(...IMPROVEMENTS.map((i) => i.cost))).toBe(25);
  });

  it('can be bought for a kind the table knows, with the coins, once', () => {
    const s = { ...reduce(started()), purses: { 'bottom-1': 30 } };
    const armour = IMPROVEMENTS.find((i) => i.id === 'sentry-armour')!;
    const longbows = IMPROVEMENTS.find((i) => i.id === 'archer-longbows')!;
    expect(improvementBlocked(s, 'bottom-1', armour)).toBe(null);
    expect(improvementBlocked(s, 'bottom-1', longbows)).toBe('kind');
    expect(improvementBlocked({ ...s, purses: { 'bottom-1': 24 } }, 'bottom-1', armour)).toBe('coins');
    expect(improvementBlocked({ ...s, research: ['sentry-armour'] }, 'bottom-1', armour)).toBe('known');
    // Armour (25) and stamina (25) cannot both be afforded from 30 coins; sharp blades (35) not at all: two things are ready.
    expect(researchReady(s, 'bottom-1')).toBe(2);
    expect(improvementBlocked(battle(), 'bottom-1', armour)).toBe('kind');
  });

  it('take the coins, and a sentry posted afterwards has the better health', () => {
    const s = rich(1, 32, buy('sentry-armour', 1), recruit('sentry', 2), buy('sentry-stamina', 3));
    expect(said(s)).toEqual(['not enough coins']);
    expect(s.purses['bottom-1']).toBe(2);
    expect(s.research).toEqual(['sentry-armour']);
    expect(s.defenders[0]).toMatchObject({ health: 7, supply: 24 });
  });

  it('hold at once for every seat\'s defenders on the field: what is added to the kind is added to what each has left', () => {
    const before = reduce([...started(), recruit('sentry', 1)]);
    expect(before.defenders[0]).toMatchObject({ health: 4, supply: 24 });
    // One of the buyer's own, worn down, and one of another seat's.
    const field = { ...before, purses: { 'bottom-1': 54 }, defenders: [{ ...before.defenders[0], health: 2, supply: 5 }, { ...before.defenders[0], id: 'd9', seat: 'top-1' as const }] };
    const after = reduceOne(reduceOne(field, buy('sentry-armour', 2)), buy('sentry-stamina', 3));
    expect(after.diagnostics).toEqual([]);
    expect(after.defenders.map((d) => [d.health, d.supply])).toEqual([[5, 21], [7, 40]]);
    expect(after.purses['bottom-1']).toBe(4);
  });

  it('are refused for a kind not learned, twice, without the coins, by an unknown name, and in a battle without research', () => {
    expect(said(rich(2, 90, buy('archer-longbows', 5)))).toEqual(['the table has not learned the archer']);
    expect(said(rich(1, 90, buy('sentry-armour', 5), buy('sentry-armour', 6)))).toEqual(['the table already has sentry-armour']);
    expect(reasons([...started(), buy('sentry-blades', 5)])).toEqual(['not enough coins']);
    expect(reasons([...started(), buy('sentry-wings', 5)])).toEqual(['no improvement called sentry-wings']);
    expect(reasons([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' }), event('game/started', { seat: 'bottom-1', tick: 0 }), buy('sentry-armour', 5)])).toEqual(['the table has not learned the sentry']);
  });
});

describe('improvements to works', () => {
  const buy = (id: string, tick: number) => event('improvement/bought', { seat: 'bottom-1', improvement: id, tick });
  /** A battle begun at wave 4 in which bottom-1 knows both works and has coins to spare. */
  const builder = (research: string[] = []) => ({ ...reduce(started(4)), purses: { 'bottom-1': 60 }, research: ['ditcher', 'waller', ...research] });
  const recruit = (tick: number, kind = 'ditcher') => event('defender/recruited', { seat: 'bottom-1', kind, tick });
  /** A ditch laid on the field by hand. */
  const ditch = { id: 'w7', seat: 'top-1' as const, kind: 'ditch' as const, ax: 500, ay: 300, bx: 700, by: 300, startedAt: 0, doneAt: 1, health: 3 };

  it('are two to each work, the ditch\'s told of its digger: what it slows to, and the spadefuls that fill a stretch', () => {
    expect(IMPROVEMENTS.filter((i) => i.kind === 'ditcher').map((i) => [i.id, i.stat, i.to, i.cost])).toEqual([['ditch-deep', 'slow', 0.25, 25], ['ditch-lined', 'fill', 6, 25]]);
    expect(stat([], 'ditcher', 'slow')).toBe(0.4);
    expect(stat([], 'ditcher', 'fill')).toBe(3);
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'ditch-deep')!)).toEqual({ label: 'Ditch slows to', from: '40%', to: '25%' });
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'ditch-lined')!)).toEqual({ label: 'Spadefuls to fill', from: '3', to: '6' });
    expect(tell('ditcher')).toEqual({ name: 'Ditch digger', price: 5, properties: [['Health', '2'], ['Stretches', '12'], ['Ditch slows to', '40%'], ['Spadefuls to fill', '3']] });
    expect(tell('ditcher', ['ditch-deep', 'ditch-lined']).properties.slice(2)).toEqual([['Ditch slows to', '25%'], ['Spadefuls to fill', '6']]);
    expect(IMPROVEMENTS.filter((i) => i.kind === 'waller').map((i) => [i.id, i.stat, i.to, i.cost])).toEqual([['wall-thick', 'blows', 10, 30], ['wall-long', 'supply', 18, 30]]);
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'wall-thick')!)).toEqual({ label: 'Blows to break', from: '5', to: '10' });
    expect(effect(IMPROVEMENTS.find((i) => i.id === 'wall-long')!)).toEqual({ label: 'Stretches', from: '12', to: '18' });
    expect(tell('waller')).toEqual({ name: 'Wall builder', price: 8, properties: [['Health', '2'], ['Stretches', '12'], ['Blows to break', '5']] });
    expect(tell('waller', ['wall-thick', 'wall-long']).properties.slice(1)).toEqual([['Stretches', '18'], ['Blows to break', '10']]);
  });

  it('long walls: a wall builder raises 18 stretches where he raised 12, and one on the field has six more in him', () => {
    expect(reduceOne(builder(), recruit(1, 'waller')).defenders[0].supply).toBe(12);
    expect(reduceOne(builder(['wall-long']), recruit(1, 'waller')).defenders[0].supply).toBe(18);
    let s = reduceOne(builder(), recruit(1, 'waller'));
    s = { ...s, defenders: [{ ...s.defenders[0], supply: 4 }], works: [...s.works, ditch] };
    s = reduceOne(s, buy('wall-long', 2));
    expect(s.diagnostics).toEqual([]);
    expect(s.defenders[0].supply).toBe(10);
    expect(s.works.find((w) => w.id === 'w7')!.health).toBe(3);
  });

  it('thick walls and lined banks: a new work takes twice the blows or spadefuls', () => {
    // A wall builder recruited at tick 1 is at his corner and building well before tick 40.
    expect(advanceTo(reduceOne(builder(), recruit(1, 'waller')), 40).works[0]).toMatchObject({ kind: 'wall', health: 5 });
    expect(advanceTo(reduceOne(builder(['wall-thick']), recruit(1, 'waller')), 40).works[0]).toMatchObject({ kind: 'wall', health: 10 });
    // A ditch digger recruited at tick 1 is at his corner and digging well before tick 40.
    expect(advanceTo(reduceOne(builder(), recruit(1)), 40).works[0]).toMatchObject({ kind: 'ditch', health: 3 });
    expect(advanceTo(reduceOne(builder(['ditch-lined']), recruit(1)), 40).works[0]).toMatchObject({ kind: 'ditch', health: 6 });
  });

  it('are added to every seat\'s works already standing, and to no other kind', () => {
    let s = advanceTo(reduceOne(builder(), recruit(1, 'waller')), 40);
    const mason = s.defenders[0];
    s = { ...s, works: [{ ...s.works[0], health: 2 }, ditch, { ...s.works[0], id: 'w9', seat: 'top-1' }] };
    s = reduceOne(s, buy('wall-thick', 40));
    expect(s.diagnostics).toEqual([]);
    expect(s.works.map((w) => w.health)).toEqual([7, 3, 10]);
    // The builder himself is as he was: the blows are his walls'.
    expect(s.defenders[0]).toEqual(mason);
  });

  it('lined banks: three more spadefuls for every ditch already dug or being dug, and nothing for the diggers themselves', () => {
    let s = advanceTo(reduceOne(builder(), recruit(1)), 40);
    s = { ...s, works: [...s.works, { ...ditch, health: 1 }, { ...ditch, id: 'w8', kind: 'wall' as const, health: 5 }] };
    const digger = s.defenders[0];
    s = reduceOne(s, buy('ditch-lined', 40));
    expect(s.diagnostics).toEqual([]);
    expect(s.works.map((w) => [w.kind, w.health])).toEqual([['ditch', 6], ['ditch', 4], ['wall', 5]]);
    expect(s.defenders[0]).toEqual(digger);
    expect(s.purses['bottom-1']).toBe(60 - 5 - 25);
  });

  it('are refused until the ditch digger is learned', () => {
    expect(said(reduceOne({ ...builder(), research: ['waller'] }, buy('ditch-lined', 1)))).toEqual(['the table has not learned the ditcher']);
  });

  it('deep ditches: a zombie in any seat\'s ditch moves at a quarter of its speed where it moved at 0.4', () => {
    // Shallow ditches, so that it walks on across instead of wandering the pit; one caught in a pit is slowed the same.
    const walker = { id: 'z', kind: 'shambler' as const, x: 600, y: 300, dx: 1, dy: 0, legEnds: 99999, mood: 'wander' as const, health: 2, born: 99999, strikesAt: 0, heldUntil: 0 };
    const field = (research: string[]) => ({ ...battle(), shallow: true, nextEmergence: Infinity, zombies: [walker], works: [ditch], research });
    expect(advanceTo(field([]), 10).zombies[0].x).toBeCloseTo(600 + 10 * 1.2 * 0.4, 6);
    expect(advanceTo(field(['ditch-deep']), 10).zombies[0].x).toBeCloseTo(600 + 10 * 1.2 * 0.25, 6);
  });
});
