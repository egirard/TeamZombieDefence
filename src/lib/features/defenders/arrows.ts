import type { DefenderState } from '$lib/game/state';
import { ARROW_FLIGHT } from './rules';

/**
 * How far an archer is through his reload at `tick`, from 0 (he has just taken aim, or just shot) to 1 (the arrow flies this tick), when he
 * takes `every` ticks over it. `null` while he has no zombie in range: he only draws once he has a mark.
 */
export function reloaded(d: DefenderState, tick: number, every: number): number | null {
  if (d.strikesAt === 0) return null;
  return Math.min(1, Math.max(0, 1 - (d.strikesAt - tick) / every));
}

/**
 * Where the arrow an archer last loosed is drawn at `tick`: for `ARROW_FLIGHT` ticks, the tick it was loosed among them, it is on the line
 * from him to where it struck, a step further each tick and never on either end. `null` once it has landed. Only for the eye: the arrow
 * counted the tick it was loosed.
 */
export function arrowAt(d: DefenderState, tick: number): { x: number; y: number } | null {
  const shot = d.shot;
  if (!shot || tick < shot.at || tick - shot.at >= ARROW_FLIGHT) return null;
  const gone = (tick - shot.at + 1) / (ARROW_FLIGHT + 1);
  return { x: d.x + (shot.x - d.x) * gone, y: d.y + (shot.y - d.y) * gone };
}
