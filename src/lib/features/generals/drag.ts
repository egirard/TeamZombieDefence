import type { Point } from '$features/map/world';
import { GENERAL } from './rules';

/** A touch that begins on a general and is let go further from them than this (their body and the chosen ring) was a drag; nearer, it was a tap. */
export const DRAG_FROM = GENERAL.radius + 9;

/**
 * Where a general is being sent by a touch that began on them and is now at `at`: that
 * point in whole units, or null while the touch is still on the general.
 */
export function dragAim(general: Point, at: Point): Point | null {
  if (Math.hypot(at.x - general.x, at.y - general.y) <= DRAG_FROM) return null;
  return { x: Math.round(at.x), y: Math.round(at.y) };
}
