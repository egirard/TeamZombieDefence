import { EDGES, parseSeatId, type SeatId } from '$lib/tabletop/seats';

// One colour per seat, shared by everything that belongs to that player (rail, HQ, general,
// defenders). Chosen to stay apart from each other and from zombie green on a dark field.
const PALETTE = ['#5aa9e6', '#f0a04b', '#e5677d', '#b594f2', '#4fd1c5', '#f2d45c', '#f28cc4', '#9fb4c7'];

export function seatColour(id: SeatId): string {
  const seat = parseSeatId(id);
  if (!seat) return PALETTE[0];
  return PALETTE[(EDGES.indexOf(seat.edge) + EDGES.length * (seat.index - 1)) % PALETTE.length];
}
