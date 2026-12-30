import { beforeEach, describe, expect, it } from 'vitest';
import { reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';

beforeEach(resetSequence);

describe('game/created', () => {
  it('creates the seats for the layout, all empty', () => {
    const s = reduce([created('ABCDE', { bottom: 2, top: 1, left: 0, right: 0 })]);
    expect(s.gameId).toBe('ABCDE');
    expect(s.hostUid).toBe('host');
    expect(s.seats.map((x) => x.id)).toEqual(['bottom-1', 'bottom-2', 'top-1']);
    expect(s.seats.every((x) => x.uid === null)).toBe(true);
  });
  it('rejects a second creation', () => {
    const s = reduce([created(), created()]);
    expect(s.diagnostics[0].reason).toBe('game already created');
  });
});

describe('seat/taken', () => {
  it('seats an actor with a name', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', name: 'Ada' }, 'p1')]);
    expect(s.seats[0]).toEqual({ id: 'bottom-1', uid: 'p1', name: 'Ada' });
    expect(s.diagnostics).toEqual([]);
  });
  it('rejects a taken seat but lets the same actor re-take it', () => {
    const s = reduce([
      created(),
      event('seat/taken', { seat: 'bottom-1' }, 'p1'),
      event('seat/taken', { seat: 'bottom-1' }, 'p2'),
      event('seat/taken', { seat: 'bottom-1', name: 'Ada' }, 'p1')
    ]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['seat bottom-1 is taken']);
    expect(s.seats[0].name).toBe('Ada');
  });
  it('uses payload.uid as the occupant when the host appends for a tap or a phone', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'table:bottom-1' }), event('seat/taken', { seat: 'top-1', uid: 'phone:abc', name: 'Bo' })]);
    expect(s.seats.map((x) => x.uid)).toEqual(['table:bottom-1', null, 'phone:abc', null]);
    expect(s.diagnostics).toEqual([]);
  });
  it('rejects a second seat for the same occupant', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1' }, 'p1'), event('seat/taken', { seat: 'top-1' }, 'p1')]);
    expect(s.diagnostics[0].reason).toBe('occupant already seated');
  });
  it('rejects unknown and malformed seats', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-9' }), event('seat/taken', { seat: 'x' })]);
    expect(s.diagnostics.map((d) => d.reason)).toEqual(['no such seat bottom-9', 'seat/taken needs a valid seat id']);
  });
});

describe('seat/left', () => {
  it('frees the seat', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'left-1' }, 'p1'), event('seat/left', {}, 'p1')]);
    expect(s.seats.find((x) => x.id === 'left-1')).toEqual({ id: 'left-1', uid: null, name: null });
  });
  it('rejects leaving when not seated', () => {
    expect(reduce([created(), event('seat/left', {}, 'p1')]).diagnostics[0].reason).toBe('occupant is not seated');
  });
});

describe('game/created with waves', () => {
  it('is the full battle of nine levels unless a shorter one is asked for', () => {
    expect(reduce([created()])).toMatchObject({ waves: 9, tiered: false });
    expect(reduce([event('game/created', { gameId: 'ABCDE', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed: 7, waves: 2 })]).waves).toBe(2);
  });
  it('is refused for a number of waves the game does not have', () => {
    for (const waves of [0, 10, 1.5]) {
      const s = reduce([event('game/created', { gameId: 'ABCDE', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed: 7, waves })]);
      expect(s.diagnostics[0].reason).toBe('a battle has 1 to 9 waves');
    }
  });
  it('is the seven waves by tiers when the game is created as one, and nothing else can be asked for', () => {
    expect(reduce([created('ABCDE', undefined, { programme: 'tiers' })])).toMatchObject({ waves: 7, tiered: true });
    expect(reduce([created('ABCDE', undefined, { programme: 'tiers', waves: 8 })]).diagnostics[0].reason).toBe('a battle has 1 to 7 waves');
    expect(reduce([created('ABCDE', undefined, { programme: 'levels' })]).diagnostics).toHaveLength(1);
  });
});

describe('game/created with a first wave', () => {
  const make = (extra: Record<string, unknown>) => reduce([event('game/created', { gameId: 'ABCDE', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed: 7, ...extra })]);
  it('begins with the first wave unless a later one is asked for', () => {
    expect(make({}).firstWave).toBe(1);
    expect(make({ firstWave: 4 }).firstWave).toBe(4);
  });
  it('is refused for a wave the battle does not have', () => {
    for (const extra of [{ firstWave: 0 }, { firstWave: 10 }, { firstWave: 2.5 }, { firstWave: 3, waves: 2 }, { firstWave: 8, programme: 'tiers' }]) {
      expect(make(extra).diagnostics[0].reason).toBe('a battle begins with one of its own waves');
    }
  });
});

describe('layoutOf', () => {
  it('is the layout a table of seats was made from', async () => {
    const { layoutOf, seatsFor, DEFAULT_LAYOUT, SIX_LAYOUT } = await import('$lib/tabletop/seats');
    expect(layoutOf(seatsFor(DEFAULT_LAYOUT).map((s) => s.id))).toEqual(DEFAULT_LAYOUT);
    expect(layoutOf(seatsFor(SIX_LAYOUT).map((s) => s.id))).toEqual({ bottom: 2, top: 2, left: 1, right: 1 });
    expect(layoutOf([])).toEqual({ bottom: 0, top: 0, left: 0, right: 0 });
  });
  it('makes a table of six seats when the game is created with that layout', async () => {
    const { SIX_LAYOUT } = await import('$lib/tabletop/seats');
    const s = reduce([event('game/created', { gameId: 'ABCDE', seats: SIX_LAYOUT, seed: 1234 })]);
    expect(s.seats.map((seat) => seat.id)).toEqual(['bottom-1', 'bottom-2', 'right-1', 'top-1', 'top-2', 'left-1']);
  });
});

describe('seat/taken by an AI player', () => {
  const taken = (ai: unknown, seat = 'top-1') => reduce([created(), event('seat/taken', { seat, uid: `ai:${seat}`, ai })]);
  it('seats it as it would a person, and remembers which AI player it is', () => {
    const s = taken('careful');
    expect(s.diagnostics).toEqual([]);
    expect(s.seats.find((seat) => seat.id === 'top-1')).toEqual({ id: 'top-1', uid: 'ai:top-1', name: null, ai: 'careful' });
    expect(s.hqs.map((h) => h.seat)).toEqual(['top-1']);
    expect(s.generals.map((g) => g.seat)).toEqual(['top-1']);
    expect(s.purses).toEqual({ 'top-1': 10 });
    expect(taken('careless').seats.find((seat) => seat.id === 'top-1')?.ai).toBe('careless');
  });
  it('leaves a seat a person takes without one', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'bottom-1', uid: 'a' })]);
    expect(s.seats.find((seat) => seat.id === 'bottom-1')).toEqual({ id: 'bottom-1', uid: 'a', name: null });
    expect(s.seats.some((seat) => seat.ai)).toBe(false);
  });
  it('is refused for an AI player there is not', () => {
    for (const ai of ['clever', '', 7, null]) {
      const s = taken(ai);
      expect(s.diagnostics[0].reason).toBe(`no such AI player ${String(ai)}`);
      expect(s.seats.some((seat) => seat.uid)).toBe(false);
    }
  });
  it('is refused where a person sits, and a person is refused where an AI player sits', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'top-1', uid: 'a' }), event('seat/taken', { seat: 'top-1', uid: 'ai:top-1', ai: 'careful' })]);
    expect(s.diagnostics[0].reason).toBe('seat top-1 is taken');
    expect(s.seats.find((seat) => seat.id === 'top-1')?.ai).toBeUndefined();
    const t = reduce([created(), event('seat/taken', { seat: 'top-1', uid: 'ai:top-1', ai: 'careful' }), event('seat/taken', { seat: 'top-1', uid: 'a' })]);
    expect(t.diagnostics[0].reason).toBe('seat top-1 is taken');
    expect(t.seats.find((seat) => seat.id === 'top-1')?.ai).toBe('careful');
  });
  it('can start the battle, there being nobody else to', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'top-1', uid: 'ai:top-1', ai: 'careless' }), event('game/started', { seat: 'top-1', tick: 0 })]);
    expect(s).toMatchObject({ phase: 'playing', diagnostics: [] });
  });
  it('is forgotten when the seat is left', () => {
    const s = reduce([created(), event('seat/taken', { seat: 'top-1', uid: 'ai:top-1', ai: 'careful' }), event('seat/left', { uid: 'ai:top-1' })]);
    expect(s.seats.find((seat) => seat.id === 'top-1')).toEqual({ id: 'top-1', uid: null, name: null });
  });
});
