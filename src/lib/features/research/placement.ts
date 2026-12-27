import type { Edge } from '$lib/tabletop/seats';

/** A seat as the screen has it: its edge and where its headquarters, and so the middle of its rail, sits along that edge, as a fraction from the left or the top. */
export interface Placed {
  id: string;
  edge: Edge;
  along: number;
}

/**
 * What the placing goes by, in screen pixels: the screen, a rail's length and depth, how far in
 * from its edge an open panel reaches, the box about a headquarters (half its width along the
 * edge, and how far in it reaches), and the gap kept between a panel and what is a neighbour's.
 */
export interface Screen {
  w: number;
  h: number;
  rail: number;
  depth: number;
  reach: number;
  home: { half: number; reach: number };
  gap: number;
}

export interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const across = (edge: Edge) => edge === 'bottom' || edge === 'top';
const extent = (seat: Placed, s: Screen) => (across(seat.edge) ? s.w : s.h);

/** The middle of a seat's rail along its edge: in front of its headquarters, and never so near a corner that the rail leaves the screen. */
const middle = (seat: Placed, s: Screen) => Math.min(Math.max(extent(seat, s) * seat.along, s.rail / 2), extent(seat, s) - s.rail / 2);

/** A box in front of a seat: from `a` to `b` along its edge and from `near` to `far` pixels in from it. */
function box(edge: Edge, s: Screen, a: number, b: number, near: number, far: number): Rect {
  switch (edge) {
    case 'bottom': return { x0: a, x1: b, y0: s.h - far, y1: s.h - near };
    case 'top': return { x0: a, x1: b, y0: near, y1: far };
    case 'left': return { x0: near, x1: far, y0: a, y1: b };
    case 'right': return { x0: s.w - far, x1: s.w - near, y0: a, y1: b };
  }
}

/** Where a seat's rail lies. */
export const railOf = (seat: Placed, s: Screen): Rect => box(seat.edge, s, middle(seat, s) - s.rail / 2, middle(seat, s) + s.rail / 2, 0, s.depth);

/** The box about a seat's headquarters. */
export const homeOf = (seat: Placed, s: Screen): Rect => box(seat.edge, s, extent(seat, s) * seat.along - s.home.half, extent(seat, s) * seat.along + s.home.half, 0, s.home.reach);

/** Where a seat's research panel lies when it is moved `shift` pixels along its edge (to the right, or down) from the middle of its rail. */
export const panelAt = (seat: Placed, s: Screen, shift: number): Rect => box(seat.edge, s, middle(seat, s) + shift - s.rail / 2, middle(seat, s) + shift + s.rail / 2, s.depth, s.reach);

const meets = (a: Rect, b: Rect, gap: number) => a.x0 < b.x1 + gap && b.x0 < a.x1 + gap && a.y0 < b.y1 + gap && b.y0 < a.y1 + gap;

/**
 * The move along its edge that brings a seat's panel clear of every rectangle given, on the
 * screen and still in front of part of the seat's own rail: the least one that keeps its own
 * headquarters beneath it, or failing that the least one. 0 when it is clear where it is, or no
 * such move exists.
 */
function clearOf(seat: Placed, s: Screen, taken: readonly Rect[]): number {
  const at = middle(seat, s);
  const home = extent(seat, s) * seat.along;
  const low = (shift: number) => at + shift - s.rail / 2;
  const clear = (shift: number) => low(shift) >= -0.5 && low(shift) + s.rail <= extent(seat, s) + 0.5 && Math.abs(shift) < s.rail && !taken.some((t) => meets(panelAt(seat, s, shift), t, s.gap - 0.5));
  if (clear(0)) return 0;
  const overHome = (shift: number) => home >= low(shift) && home <= low(shift) + s.rail;
  // The only moves worth trying bring the panel just clear of one rectangle, on either side of it.
  const tries = taken.flatMap((t) => {
    const [t0, t1] = across(seat.edge) ? [t.x0, t.x1] : [t.y0, t.y1];
    return [t1 + s.gap - (at - s.rail / 2), t0 - s.gap - (at + s.rail / 2)];
  });
  return tries.filter(clear).sort((a, b) => Number(overHome(b)) - Number(overHome(a)) || Math.abs(a) - Math.abs(b))[0] ?? 0;
}

/**
 * How far along its edge each seat's research panel is moved from the middle of its rail so that
 * it lies over no other seat's zone of play (that seat's rail, its headquarters and its own
 * panel) while staying in front of its own rail, and over its own headquarters where it can. Panels are placed for the seats that are
 * taken, whether or not they are open, so that one opening never moves another.
 *
 * Every panel is first moved clear of its neighbours' rails and headquarters. Then the seats on
 * the short edges, and after them those on the long edges, are moved clear of the other panels
 * as they then lie. A panel that cannot be cleared stays where it was.
 */
export function panelShifts(seats: readonly Placed[], s: Screen): Record<string, number> {
  const fixed = (seat: Placed) => seats.filter((o) => o.id !== seat.id).flatMap((o) => [railOf(o, s), homeOf(o, s)]);
  const shifts: Record<string, number> = {};
  for (const seat of seats) shifts[seat.id] = clearOf(seat, s, fixed(seat));
  for (const seat of [...seats.filter((x) => !across(x.edge)), ...seats.filter((x) => across(x.edge))]) {
    shifts[seat.id] = clearOf(seat, s, [...fixed(seat), ...seats.filter((o) => o.id !== seat.id).map((o) => panelAt(o, s, shifts[o.id]))]);
  }
  for (const id in shifts) shifts[id] = Math.round(shifts[id]);
  return shifts;
}
