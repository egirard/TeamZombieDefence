import { describe, expect, it } from 'vitest';
import { nextSeq, recordOf, type StoredEvent } from './firebase-repository';
import { reduce } from '$lib/game/reduce';
import { DEFAULT_LAYOUT } from '$lib/tabletop/seats';

const stored = (id: string, millis: number | null, data: Record<string, unknown>, pending = false): StoredEvent => ({ id, millis, pending, data: { actorUid: id.split('-')[0], clientSeq: Number(id.split('-')[1]), payload: {}, ...data } });

describe('the record of a game kept in Firestore', () => {
  it('is in the order of the server\'s time, whatever order the events were read in', () => {
    const record = recordOf([stored('b-00000001', 300, { type: 'seat/taken' }), stored('a-00000002', 200, { type: 'seat/taken' }), stored('a-00000001', 100, { type: 'game/created' })]);
    expect(record.map((e) => e.id)).toEqual(['a-00000001', 'a-00000002', 'b-00000001']);
    expect(record[0]).toMatchObject({ type: 'game/created', actorUid: 'a', clientSeq: 1, createdAtMillis: 100 });
  });

  it('orders two events of the same moment by their ids, so every screen agrees', () => {
    const one = [stored('b-00000001', 100, { type: 'seat/taken' }), stored('a-00000001', 100, { type: 'seat/taken' })];
    expect(recordOf(one).map((e) => e.id)).toEqual(['a-00000001', 'b-00000001']);
    expect(recordOf([...one].reverse()).map((e) => e.id)).toEqual(['a-00000001', 'b-00000001']);
  });

  it('leaves out an event the server has not taken yet: it has no place in the order until it has', () => {
    const waiting = [stored('a-00000001', 100, { type: 'game/created' }), stored('a-00000002', 150, { type: 'seat/taken' }, true), stored('a-00000003', null, { type: 'seat/taken' })];
    expect(recordOf(waiting).map((e) => e.id)).toEqual(['a-00000001']);
  });

  it('passes over what is no event', () => {
    expect(recordOf([stored('a-00000001', 100, { type: 7 }), stored('a-00000002', 100, { type: 'seat/taken', payload: null }), stored('a-00000003', 100, { type: 'seat/taken', actorUid: undefined })])).toEqual([]);
  });

  it('replays to the game that was laid and the seat that was taken', () => {
    const state = reduce(
      recordOf([
        stored('b-00000001', 200, { type: 'seat/taken', payload: { seat: 'top-1', uid: 'table:top-1' } }),
        stored('a-00000001', 100, { type: 'game/created', payload: { gameId: 'GR-0A10B203', seats: DEFAULT_LAYOUT, seed: 1234 } })
      ])
    );
    expect(state).toMatchObject({ gameId: 'GR-0A10B203', seed: 1234, diagnostics: [] });
    expect(state.seats.filter((seat) => seat.uid).map((seat) => seat.id)).toEqual(['top-1']);
  });
});

describe('the number a screen gives its next event', () => {
  it('is one more than the most it has given, counting those the server has not taken yet and those of an earlier visit', () => {
    const record = [stored('a-00000001', 100, { type: 'game/created' }), stored('a-00000002', null, { type: 'seat/taken' }, true), stored('b-00000007', 120, { type: 'seat/taken' })];
    expect(nextSeq(record, 'a', 0)).toBe(3);
    expect(nextSeq(record, 'b', 0)).toBe(8);
    expect(nextSeq(record, 'c', 0)).toBe(1);
  });

  it('is never one it has already sent, though the record has not shown it yet', () => {
    expect(nextSeq([], 'a', 4)).toBe(5);
  });
});
