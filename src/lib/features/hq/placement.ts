import { WORLD, type Point } from '$features/map/world';
import { positionAlongEdge, type Seat } from '$lib/tabletop/seats';

/** How far in from its edge a headquarters stands, clear of the seat's rail. */
export const HQ_INSET = 150;
export const HQ_RADIUS = 45;
export const HQ_MAX_HEALTH = 20;

/** A headquarters stands on the field directly in front of its seat. */
export function hqPosition(seat: Seat): Point {
  const along = positionAlongEdge(seat);
  switch (seat.edge) {
    case 'bottom': return { x: WORLD.width * along, y: WORLD.height - HQ_INSET };
    case 'top': return { x: WORLD.width * (1 - along), y: HQ_INSET };
    case 'left': return { x: HQ_INSET, y: WORLD.height * along };
    case 'right': return { x: WORLD.width - HQ_INSET, y: WORLD.height * (1 - along) };
  }
}
