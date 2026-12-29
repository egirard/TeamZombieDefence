// A game shared through Lobby (github.com/flackr/lobby): every table that joins the same room appends to one ordered list of events and
// replays it. Nothing here knows the game; nothing outside this file and lobby-open.ts knows Lobby.
import { eventId, REDUCER_VERSION, SCHEMA_VERSION, type GameEvent } from '$lib/game/events';
import type { GameRepository } from './game-repository';

/** The room's ordered list of events, as the adapter needs it. `lobby-open.ts` makes one from a Lobby room. */
export interface SharedStream {
  /** The list as it stands. */
  read(): unknown;
  /** Calls back whenever the list changes; returns the way to stop. */
  watch(changed: () => void): () => void;
  /** Appends one item, in the order the room decides. */
  push(item: unknown): Promise<unknown> | unknown;
  reconnect?(): Promise<void>;
  leave?(): Promise<void>;
}

const PREFIX = 'teamzd:lobby';
const cacheKey = (code: string) => `${PREFIX}:${code}:events:v1`;
const TAB_KEY = `${PREFIX}:tab-uid`;

/**
 * Who this table is in the record: one name for each tab, kept over a reload. Two tables that share a battle must differ, and two
 * tabs of one browser do, which a name kept for the whole browser would not.
 */
export function tableUid(storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage): string {
  let uid = storage.getItem(TAB_KEY);
  if (!uid) {
    uid = `table-${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
    storage.setItem(TAB_KEY, uid);
  }
  return uid;
}

const isEvent = (e: unknown): e is GameEvent => typeof e === 'object' && e !== null && typeof (e as GameEvent).id === 'string' && typeof (e as GameEvent).type === 'string' && typeof (e as GameEvent).payload === 'object';

/** The events of a shared list in the room's order: what is no event is passed over, and so is a second copy of one. */
export function eventsOf(list: unknown): GameEvent[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const events: GameEvent[] = [];
  for (const item of list) {
    if (!isEvent(item) || seen.has(item.id)) continue;
    seen.add(item.id);
    events.push(item);
  }
  return events;
}

function cached(code: string, storage: Pick<Storage, 'getItem'>): GameEvent[] {
  try {
    return eventsOf(JSON.parse(storage.getItem(cacheKey(code)) ?? '[]'));
  } catch {
    return [];
  }
}

/**
 * The repository of a game in a Lobby room. The room's order is the order of the record. Every table keeps a copy of the record as it
 * last saw it, and a table that comes back to a room nobody kept (all the tables were closed) puts its copy back: `restore`.
 */
export function createLobbyRepository(stream: SharedStream, code: string, actorUid: string, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): GameRepository & { restore(): Promise<number> } {
  let sent = 0;
  const events = () => eventsOf(stream.read());
  const keep = (list: GameEvent[]) => {
    try {
      if (list.length) storage.setItem(cacheKey(code), JSON.stringify(list));
    } catch {
      // A full store only costs the copy.
    }
  };
  return {
    async append(type, payload) {
      const mine = events().filter((e) => e.actorUid === actorUid).reduce((most, e) => Math.max(most, e.clientSeq), 0);
      const clientSeq = Math.max(mine, sent) + 1;
      sent = clientSeq;
      const event: GameEvent = { id: eventId(actorUid, clientSeq), type, payload, actorUid, clientSeq, createdAtMillis: Date.now(), schemaVersion: SCHEMA_VERSION, reducerVersion: REDUCER_VERSION };
      await stream.push(event);
    },
    subscribe(onEvents, _onError, onStatus) {
      const tell = () => {
        const list = events();
        keep(list);
        onEvents(list);
      };
      const stop = stream.watch(tell);
      tell();
      onStatus?.('synced');
      return stop;
    },
    async restore() {
      if (events().length > 0) return 0;
      const copy = cached(code, storage);
      for (const event of copy) await stream.push(event);
      return copy.length;
    },
    async disconnect() {
      await stream.leave?.();
    },
    async reconnect() {
      await stream.reconnect?.();
    }
  };
}
