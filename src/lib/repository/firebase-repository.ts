// A game kept in Firestore: every screen that opens the same game appends to one list of events, `games/<gameId>/events`, and replays
// it. Nothing here knows the game; nothing outside this file and firebase-open.ts knows Firebase.
import type { CollectionReference, QuerySnapshot } from 'firebase/firestore';
import { eventId, REDUCER_VERSION, SCHEMA_VERSION, type GameEvent, type GameEventType } from '$lib/game/events';
import type { GameRepository, SyncStatus } from './game-repository';

/** One stored event as the adapter reads it: `millis` is the server's time for it, and `pending` says the server has not taken it yet. */
export interface StoredEvent {
  id: string;
  data: Record<string, unknown>;
  millis: number | null;
  pending: boolean;
}

/**
 * The record, in the one order every screen agrees on: the server's time for each event, then its id. An event the server has not
 * taken yet has no place in that order and is left out until it has, so a screen never replays a battle in an order of its own.
 * What is no event is passed over.
 */
export function recordOf(stored: readonly StoredEvent[]): GameEvent[] {
  const events: GameEvent[] = [];
  for (const { id, data, millis, pending } of stored) {
    if (pending || millis === null) continue;
    if (typeof data.type !== 'string' || typeof data.actorUid !== 'string' || typeof data.payload !== 'object' || data.payload === null) continue;
    events.push({
      id,
      type: data.type as GameEventType,
      payload: data.payload as Record<string, unknown>,
      actorUid: data.actorUid,
      clientSeq: Number(data.clientSeq) || 0,
      createdAtMillis: millis,
      schemaVersion: Number(data.schemaVersion) || SCHEMA_VERSION,
      reducerVersion: Number(data.reducerVersion) || REDUCER_VERSION
    });
  }
  return events.sort((a, b) => a.createdAtMillis - b.createdAtMillis || a.id.localeCompare(b.id));
}

/** The number this screen gives its next event: one more than the most it has given, counting those the server has not taken yet. */
export function nextSeq(stored: readonly StoredEvent[], actorUid: string, sent: number): number {
  const mine = stored.filter((e) => e.data.actorUid === actorUid).reduce((most, e) => Math.max(most, Number(e.data.clientSeq) || 0), 0);
  return Math.max(mine, sent) + 1;
}

/** The part of the Firestore SDK the adapter uses, handed in so that pages which never share a game never load it. */
export interface FirestoreKit {
  getDocsFromServer: typeof import('firebase/firestore').getDocsFromServer;
  onSnapshot: typeof import('firebase/firestore').onSnapshot;
  setDoc: typeof import('firebase/firestore').setDoc;
  doc: typeof import('firebase/firestore').doc;
  serverTimestamp: typeof import('firebase/firestore').serverTimestamp;
  disableNetwork: typeof import('firebase/firestore').disableNetwork;
  enableNetwork: typeof import('firebase/firestore').enableNetwork;
}

const storedOf = (snapshot: QuerySnapshot): StoredEvent[] =>
  snapshot.docs.map((d) => {
    const data = d.data({ serverTimestamps: 'estimate' });
    const at = data.createdAt as { toMillis?: () => number } | null | undefined;
    return { id: d.id, data, millis: at?.toMillis ? at.toMillis() : null, pending: d.metadata.hasPendingWrites };
  });

/**
 * The repository of a game in Firestore. It is read from the server before it is handed back, so whoever opens the game knows whether
 * one has been laid. `uid` is who Firebase says this browser is, which the rules check; `actorUid` is this screen's name in the record.
 */
export async function createFirebaseRepository(kit: FirestoreKit, stream: CollectionReference, uid: string, actorUid: string): Promise<GameRepository> {
  let stored = storedOf(await kit.getDocsFromServer(stream));
  let status: SyncStatus = 'synced';
  let sent = 0;
  const listeners = new Set<{ onEvents: (events: GameEvent[]) => void; onStatus?: (status: SyncStatus) => void }>();
  let fail: (error: Error) => void = (error) => console.error(error);
  const stop = kit.onSnapshot(
    stream,
    { includeMetadataChanges: true },
    (snapshot) => {
      stored = storedOf(snapshot);
      status = snapshot.metadata.fromCache ? 'offline' : snapshot.metadata.hasPendingWrites ? 'syncing' : 'synced';
      const events = recordOf(stored);
      for (const listener of listeners) {
        listener.onEvents(events);
        listener.onStatus?.(status);
      }
    },
    (error) => fail(error)
  );
  return {
    async append(type, payload) {
      const clientSeq = nextSeq(stored, actorUid, sent);
      sent = clientSeq;
      await kit.setDoc(kit.doc(stream, eventId(actorUid, clientSeq)), { type, payload, actorUid, uid, clientSeq, createdAt: kit.serverTimestamp(), schemaVersion: SCHEMA_VERSION, reducerVersion: REDUCER_VERSION });
    },
    subscribe(onEvents, onError, onStatus) {
      const listener = { onEvents, onStatus };
      listeners.add(listener);
      fail = onError;
      onEvents(recordOf(stored));
      onStatus?.(status);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
    async disconnect() {
      await kit.disableNetwork(stream.firestore);
    },
    async reconnect() {
      await kit.enableNetwork(stream.firestore);
    }
  };
}
