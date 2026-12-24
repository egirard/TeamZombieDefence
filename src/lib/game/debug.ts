import type { GameEvent, GameEventType } from './events';
import type { GameState } from './state';

// Exposed on window.__TABLETOP__ in dev and E2E builds only, so scenarios can assert on state.
export interface TabletopDebug {
  getState(): GameState;
  getEvents(): GameEvent[];
  getSeed(): number | null;
  append(type: GameEventType, payload: Record<string, unknown>): Promise<void>;
  /** Moves the battle on by `ticks`, as the table's clock would. Scenarios use it with `?clock=manual`. */
  advance(ticks: number): Promise<void>;
}

export const isDebugBuild = import.meta.env.DEV || import.meta.env.VITE_E2E === 'true';

/** `?clock=manual` stops the table's own clock so a scenario can step the battle tick by tick. */
export function manualClock(search = typeof location === 'undefined' ? '' : location.search): boolean {
  return isDebugBuild && new URLSearchParams(search).get('clock') === 'manual';
}

export function exposeDebug(debug: TabletopDebug) {
  if (isDebugBuild && typeof window !== 'undefined') window.__TABLETOP__ = debug;
}
