import { describe, expect, it } from 'vitest';
import type { GameEvent } from '$lib/game/events';
import { reduce } from '$lib/game/reduce';
import { createLobbyRepository, eventsOf, tableUid, type SharedStream } from './lobby-repository';
import { gameroomAsked, gameroomRoom, joinAddress, lobbyAsked } from './lobby-open';
import { selectBackend } from './select';

/** A room's ordered list, as two tables in one room see it. */
function room() {
  const list: unknown[] = [];
  const watchers = new Set<() => void>();
  const stream: SharedStream = {
    read: () => [...list],
    watch: (changed) => {
      watchers.add(changed);
      return () => watchers.delete(changed);
    },
    push: async (item) => {
      list.push(item);
      watchers.forEach((changed) => changed());
    }
  };
  return { list, stream };
}
const store = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), kept };
};

describe('a game shared through Lobby', () => {
  it('is one record for every table in the room, in the order the room took the events', async () => {
    const { stream } = room();
    const a = createLobbyRepository(stream, 'ROOMAA', 'table-a', store());
    const b = createLobbyRepository(stream, 'ROOMAA', 'table-b', store());
    let seenA: GameEvent[] = [];
    let seenB: GameEvent[] = [];
    const status: string[] = [];
    a.subscribe((e) => (seenA = e), () => {}, (s) => status.push(s));
    b.subscribe((e) => (seenB = e), () => {});
    expect(status).toEqual(['synced']);
    await a.append('game/created', { gameId: 'ROOMAA', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed: 7 });
    await a.append('seat/taken', { seat: 'bottom-1', uid: 'table:bottom-1' });
    await b.append('seat/taken', { seat: 'top-1', uid: 'table:top-1' });
    await b.append('game/started', { seat: 'top-1', tick: 0 });
    await a.append('time/advanced', { tick: 30 });
    expect(seenA.map((e) => e.id)).toEqual(['table-a-00000001', 'table-a-00000002', 'table-b-00000001', 'table-b-00000002', 'table-a-00000003']);
    expect(seenB).toEqual(seenA);
    // Both tables replay the same battle from it.
    const state = reduce(seenB);
    expect(state).toMatchObject({ phase: 'playing', tick: 30, diagnostics: [] });
    expect(state.seats.filter((s) => s.uid).map((s) => s.id).sort()).toEqual(['bottom-1', 'top-1']);
  });
  it('numbers a table\'s events on from those it has in the room already, as after a reload', async () => {
    const { stream } = room();
    await createLobbyRepository(stream, 'ROOMAA', 'table-a', store()).append('game/created', { seed: 7 });
    const again = createLobbyRepository(stream, 'ROOMAA', 'table-a', store());
    await again.append('seat/taken', { seat: 'bottom-1', uid: 'x' });
    await again.append('seat/taken', { seat: 'top-1', uid: 'y' });
    expect(eventsOf(stream.read()).map((e) => e.id)).toEqual(['table-a-00000001', 'table-a-00000002', 'table-a-00000003']);
  });
  it('passes over what is no event and a second copy of one', () => {
    const event = { id: 'a-1', type: 'time/advanced', payload: { tick: 1 }, actorUid: 'a', clientSeq: 1, createdAtMillis: 0, schemaVersion: 1, reducerVersion: 1 };
    expect(eventsOf([event, null, 'x', { id: 3 }, { ...event }, { ...event, id: 'a-2' }]).map((e) => e.id)).toEqual(['a-1', 'a-2']);
    expect(eventsOf(undefined)).toEqual([]);
    expect(eventsOf({ events: [] })).toEqual([]);
  });
  it('keeps a copy of the record, and puts it back in a room that has lost it', async () => {
    const first = room();
    const kept = store();
    const a = createLobbyRepository(first.stream, 'ROOMAA', 'table-a', kept);
    a.subscribe(() => {}, () => {});
    await a.append('game/created', { seed: 7 });
    await a.append('seat/taken', { seat: 'bottom-1', uid: 'x' });
    expect(await a.restore()).toBe(0);
    // Every table was closed and the room kept nothing: the table that comes back brings the record with it.
    const empty = room();
    const back = createLobbyRepository(empty.stream, 'ROOMAA', 'table-a', kept);
    expect(await back.restore()).toBe(2);
    expect(eventsOf(empty.stream.read()).map((e) => e.id)).toEqual(['table-a-00000001', 'table-a-00000002']);
    // A copy of another room is not put into this one.
    const other = room();
    expect(await createLobbyRepository(other.stream, 'ROOMBB', 'table-a', kept).restore()).toBe(0);
    expect(other.list).toEqual([]);
  });
});

describe('a table\'s name in the record', () => {
  it('is made once for a tab and kept, and differs from tab to tab', () => {
    const one = store();
    const uid = tableUid(one);
    expect(uid).toMatch(/^table-[0-9a-f]{20}$/);
    expect(tableUid(one)).toBe(uid);
    expect(tableUid(store())).not.toBe(uid);
  });
});

describe('the address of a shared table', () => {
  it('asks for a new room, or for the room with a code', () => {
    expect(lobbyAsked('?lobby=new')).toBe('new');
    expect(lobbyAsked('?lobby=abc123&clock=manual')).toBe('ABC123');
    expect(lobbyAsked('?lobby=')).toBeNull();
    expect(lobbyAsked('?lobby=a b')).toBeNull();
    expect(lobbyAsked('?new=1')).toBeNull();
  });

  it('is the table\'s page with the room\'s code and nothing else, for another table to open', () => {
    expect(joinAddress('https://egirard.github.io', '/TeamZombieDefence', 'GVSUGZ')).toBe('https://egirard.github.io/TeamZombieDefence/table/?lobby=GVSUGZ');
    expect(joinAddress('http://127.0.0.1:3000', '', 'LOOPAA')).toBe('http://127.0.0.1:3000/table/?lobby=LOOPAA');
    // The address it gives is one that asks for that room.
    expect(lobbyAsked(new URL(joinAddress('http://a.test', '', 'ABC123')).search)).toBe('ABC123');
  });
  it('chooses Lobby when a room is asked for, and this browser alone otherwise or when told to', () => {
    expect(selectBackend('?lobby=ABC123')).toBe('lobby');
    expect(selectBackend('?new=1')).toBe('local');
    expect(selectBackend('?lobby=ABC123&local=1')).toBe('local');
  });
});

describe('a launch by a Gameroom', () => {
  it('is read from the address: the table code, who makes the game, and the member\'s name', () => {
    expect(gameroomAsked('?launch=create&table=0A10B203&name=Alex')).toEqual({ table: '0A10B203', launch: 'create', name: 'Alex' });
    expect(gameroomAsked('?table=0a10b203&launch=join')).toEqual({ table: '0A10B203', launch: 'join', name: null });
  });

  it('is none without a table code and one of the two launches', () => {
    expect(gameroomAsked('?launch=create')).toBeNull();
    expect(gameroomAsked('?table=0A10B203')).toBeNull();
    expect(gameroomAsked('?table=0A10B203&launch=watch')).toBeNull();
    expect(gameroomAsked('?table=a b&launch=join')).toBeNull();
    expect(gameroomAsked('?table=ABC&launch=join')).toBeNull();
    expect(gameroomAsked('?lobby=new')).toBeNull();
  });

  it('opens one Lobby room for one table code, a code that Lobby and this project\'s own addresses both take', () => {
    expect(gameroomRoom('0A10B203')).toBe('GR-0A10B203');
    expect(lobbyAsked(`?lobby=${gameroomRoom('0A10B203')}`)).toBe('GR-0A10B203');
    expect(lobbyAsked(`?lobby=${gameroomRoom('A'.repeat(24))}`)).not.toBeNull();
  });

  it('is shared through Lobby as a room asked for by its code is', () => {
    expect(selectBackend('?launch=join&table=0A10B203&name=Robin')).toBe('lobby');
    expect(selectBackend('?launch=join')).not.toBe('lobby');
  });
});
