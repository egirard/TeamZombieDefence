import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { battle, created, event, resetSequence } from '$lib/game/test-fixtures';
import { INFO, KINDS, knows, LEARN, researchBlocked, researchReady } from './rules';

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
      expect(INFO[kind].name).not.toBe('');
      expect(INFO[kind].properties.length).toBeGreaterThan(1);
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
    expect(researchReady(second, 'bottom-1')).toBe(1);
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
