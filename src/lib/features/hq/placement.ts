import { HOLE, WORLD, type Point } from '$features/map/world';
import { positionAlongEdge, type Seat } from '$lib/tabletop/seats';

/** How far in from its edge a headquarters stands, clear of the seat's rail. */
export const HQ_INSET = 150;
export const HQ_RADIUS = 45;
export const HQ_MAX_HEALTH = 20;

/** How far from the hole every headquarters stands when each edge has one seat: the distance of the two on the short edges. */
export const HQ_DISTANCE = HOLE.x - HQ_INSET;

/**
 * How far to the side of the hole a headquarters on a long edge stands so that it is as far
 * from the hole as the ones on the short edges, to the nearest unit.
 */
const LONG_EDGE_OFFSET = Math.round(Math.sqrt(HQ_DISTANCE ** 2 - (HOLE.y - HQ_INSET) ** 2));

/**
 * A headquarters stands 150 units in from its seat's edge, and all are the same distance from
 * the hole: the ones on the long edges stand part-way along and not at the middle, where they
 * would be much nearer. The first seat of a long edge is to its own player's left; a second
 * seat on that edge is as far to the right, so the first never moves when the table has six.
 */
export function hqPosition(seat: Seat): Point {
  const along = positionAlongEdge(seat);
  switch (seat.edge) {
    case 'bottom': return { x: seat.count <= 2 ? HOLE.x + (seat.index === 1 ? -LONG_EDGE_OFFSET : LONG_EDGE_OFFSET) : WORLD.width * along, y: WORLD.height - HQ_INSET };
    case 'top': return { x: seat.count <= 2 ? HOLE.x + (seat.index === 1 ? LONG_EDGE_OFFSET : -LONG_EDGE_OFFSET) : WORLD.width * (1 - along), y: HQ_INSET };
    case 'left': return { x: HQ_INSET, y: WORLD.height * along };
    case 'right': return { x: WORLD.width - HQ_INSET, y: WORLD.height * (1 - along) };
  }
}

/** Where a seat's rail sits along its edge of the screen, as a fraction from the left or the top: in front of its headquarters. */
export function railAlong(seat: Seat): number {
  const hq = hqPosition(seat);
  return seat.edge === 'bottom' || seat.edge === 'top' ? hq.x / WORLD.width : hq.y / WORLD.height;
}
