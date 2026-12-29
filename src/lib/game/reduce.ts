import { REDUCER_VERSION, SCHEMA_VERSION, type GameEvent } from './events';
import { initialState, type GameState } from './state';
import { advanceTo } from './sim';
import { reduceSeats } from '$features/seats/reducer';
import { reduceClock } from '$features/clock/reducer';
import { reduceGenerals } from '$features/generals/reducer';
import { reduceDefenders } from '$features/defenders/reducer';
import { reduceResearch } from '$features/research/reducer';

export type Step = (state: GameState, event: GameEvent) => GameState | string | null;

// Each feature contributes a step. A step returns the new state, a string explaining why the
// event is illegal (which becomes a diagnostic and leaves state untouched), or null for an
// event type that is not its own.
const steps: Step[] = [reduceSeats, reduceClock, reduceGenerals, reduceDefenders, reduceResearch];

/** What players tell their troops to do. */
const ORDERS: ReadonlySet<string> = new Set(['general/ordered', 'defender/recruited', 'kind/learned', 'improvement/bought']);

export function reduceOne(state: GameState, event: GameEvent): GameState {
  if (event.schemaVersion !== SCHEMA_VERSION || event.reducerVersion !== REDUCER_VERSION) {
    return reject(state, event, `incompatible version ${event.schemaVersion}/${event.reducerVersion}`);
  }
  // An event stamped with a tick happened at that moment of the battle: run the simulation
  // up to it first, then apply the event. Time never runs backwards.
  let at = state;
  const tick = event.payload.tick;
  if (tick !== undefined) {
    if (typeof tick !== 'number' || !Number.isInteger(tick) || tick < 0) return reject(state, event, 'tick must be a whole number');
    // An event stamped with a tick the battle has passed comes from a table whose clock is behind, or whose word took a moment to
    // arrive (tables that share a battle each stamp with their own clock). The record of a clock is then nothing new; anything else
    // happens now, at the tick the battle is at. The order of the record alone decides, so every table replays the same battle.
    if (tick < state.tick && event.type === 'time/advanced' && state.phase !== 'lobby') return state;
    at = tick < state.tick ? state : advanceTo(state, tick);
  }
  // A paused battle takes no orders: only the clock's own events, and players sitting down.
  if (at.paused && ORDERS.has(event.type)) return reject(state, event, 'the battle is paused');
  for (const step of steps) {
    const result = step(at, event);
    if (typeof result === 'string') return reject(state, event, result);
    if (result) return result;
  }
  return reject(state, event, `unknown event type ${event.type}`);
}

export function reduce(events: readonly GameEvent[]): GameState {
  return createReducer()(events);
}

/**
 * A reducer that remembers how far it has got. Given the stream it saw last time plus new
 * events on the end, it applies only the new ones, so a long battle is not re-simulated from
 * tick 0 on every append. Given anything else it starts again from the beginning.
 */
export function createReducer(): (events: readonly GameEvent[]) => GameState {
  let seen = new Set<string>();
  let applied: string[] = [];
  let state = initialState();
  return (events) => {
    const extends_ = events.length >= applied.length && applied.every((id, i) => events[i].id === id);
    if (!extends_) {
      seen = new Set();
      applied = [];
      state = initialState();
    }
    for (const event of events.slice(applied.length)) {
      applied.push(event.id);
      if (seen.has(event.id)) {
        state = reject(state, event, 'duplicate event id');
        continue;
      }
      seen.add(event.id);
      state = reduceOne(state, event);
    }
    return state;
  };
}

function reject(state: GameState, event: GameEvent, reason: string): GameState {
  return { ...state, diagnostics: [...state.diagnostics, { eventId: event.id, reason }] };
}
