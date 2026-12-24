import { TICK_MS } from '$lib/game/sim';

/** The table records the clock in the event stream this often while nothing else happens. */
export const HEARTBEAT_TICKS = 50;

/** A silence longer than this (a hidden tab, a sleeping table) pauses the battle rather than fast-forwarding it. */
export const MAX_GAP_MS = 1000;

/**
 * Turns wall-clock readings into the tick the battle has reached. This is the only place a
 * real clock meets the game, and it sits outside the simulation: it only decides which tick
 * the table asks the simulation to show next.
 */
export class BattleClock {
  private anchorMs: number | null = null;
  private anchorTick = 0;
  private lastMs = 0;
  private lastTick = 0;

  /** The battle is paused at `tick`: whenever the clock is next read, it starts again from there. */
  hold(tick: number) {
    this.anchorMs = null;
    this.lastTick = tick;
  }

  /** `nowMs` is a monotonic time; `recordedTick` is the tick of the latest event. */
  read(nowMs: number, recordedTick: number): number {
    if (this.anchorMs === null || nowMs - this.lastMs > MAX_GAP_MS || recordedTick > this.lastTick) {
      this.anchorMs = nowMs;
      this.anchorTick = Math.max(recordedTick, this.lastTick);
    }
    this.lastMs = nowMs;
    this.lastTick = Math.max(recordedTick, this.anchorTick + Math.floor((nowMs - this.anchorMs) / TICK_MS));
    return this.lastTick;
  }
}
