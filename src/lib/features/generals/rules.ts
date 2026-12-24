import type { Point } from '$features/map/world';
import type { Edge } from '$lib/tabletop/seats';
import { SWORDSMAN } from '$features/defenders/rules';

export const GENERAL = {
  speed: 3,
  radius: 22,
  startOffset: 90,
  /** A general fights like a swordsman: the same reach and the same blows. */
  reach: SWORDSMAN.reach,
  strikeEvery: SWORDSMAN.strikeEvery,
  /** A general who is caught is out of action for this many ticks. */
  outFor: 100
} as const;

/** A general starts beside their headquarters, on the side facing the field. */
export function generalStart(edge: Edge, hq: Point): Point {
  switch (edge) {
    case 'bottom': return { x: hq.x, y: hq.y - GENERAL.startOffset };
    case 'top': return { x: hq.x, y: hq.y + GENERAL.startOffset };
    case 'left': return { x: hq.x + GENERAL.startOffset, y: hq.y };
    case 'right': return { x: hq.x - GENERAL.startOffset, y: hq.y };
  }
}
