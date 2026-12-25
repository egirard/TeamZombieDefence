import { reduce } from './reduce';
import type { GameState } from './state';
import { eventId, REDUCER_VERSION, SCHEMA_VERSION, type GameEvent, type GameEventType } from './events';

let seq = 0;

export function resetSequence() {
  seq = 0;
}

export function event(
  type: GameEventType,
  payload: Record<string, unknown> = {},
  actorUid = 'host'
): GameEvent {
  seq += 1;
  return {
    id: eventId(actorUid, seq),
    type,
    payload,
    actorUid,
    clientSeq: seq,
    createdAtMillis: 1_700_000_000_000 + seq,
    schemaVersion: SCHEMA_VERSION,
    reducerVersion: REDUCER_VERSION
  };
}

/** A game without research (every kind known from the start) unless `options` say `research: undefined`. */
export const created = (gameId = 'ABCDE', seats = { bottom: 1, top: 1, left: 1, right: 1 }, options: Record<string, unknown> = {}) =>
  event('game/created', { gameId, seats, seed: 1234, research: 'off', ...options });

/** A battle just started at tick 0 with the given seats taken; `options` are added to `game/created`; every kind is known from the start unless they say `research: undefined`. Leaves the event sequence where it found it. */
export function battle(seed = 1234, seats: string[] = ['bottom-1'], options: Record<string, unknown> = {}): GameState {
  const before = seq;
  const state = reduce([
    event('game/created', { gameId: 'ABCDE', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed, research: 'off', ...options }),
    ...seats.map((seat) => event('seat/taken', { seat, uid: `table:${seat}` })),
    event('game/started', { seat: seats[0], tick: 0 })
  ]);
  seq = before;
  return state;
}
