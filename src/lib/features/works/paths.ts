// Path-finding over the works: which squares of the field a zombie can walk, the way from every
// square to a headquarters, and whether the hole still has a way to every headquarters.
import { HOLE, WORLD, type Point } from '$features/map/world';
import { HQ_RADIUS } from '$features/hq/placement';
import type { GameState, HqState, WorkState } from '$lib/game/state';
import { distanceToSegment, standingWalls, WALL } from './rules';

/** The field is searched in squares of this size. */
export const CELL = 5;
const COLS = WORLD.width / CELL;
const ROWS = WORLD.height / CELL;
/** A zombie's centre stays this far inside the field, and attacks a headquarters from this far outside its walls. */
const BODY = 12;
/** Zombies climb out within this distance of the hole's centre, on whichever side of a wall across it. */
const MOUTH = 30;
/**
 * A square can be walked if its centre is at least this far from every wall. It is more than a
 * wall's clearance by a square's width: no point of a straight line through such squares is that
 * far from the centre of one of them, so a zombie walking that line is never stopped by a wall.
 * It leaves a way through a gap of one stretch of the innermost ring, and between two rings.
 */
export const BERTH = WALL.clearance + CELL;
/** A zombie is at a headquarters' door when it is this near its centre: from there it walks straight up. */
export const DOOR = HQ_RADIUS + BODY + CELL;

/** A way over a wall: a ladder standing at (`x`, `y`) on the line of the wall with this id. */
export interface Crossing {
  wall: string;
  x: number;
  y: number;
}

/** The centre of square `i`, and the square a point is in: squares are numbered along the rows from the top left. */
export const centreOf = (i: number): Point => centre(i);
export const squareAt = (p: Point): number => squareOf(p);
const centre = (i: number): Point => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / COLS) * CELL + CELL / 2 });
const clampTo = (v: number, hi: number) => Math.min(hi, Math.max(0, v));
const squareOf = (p: Point) => clampTo(Math.floor(p.x / CELL), COLS - 1) + COLS * clampTo(Math.floor(p.y / CELL), ROWS - 1);
const ends = (w: WorkState) => [{ x: w.ax, y: w.ay }, { x: w.bx, y: w.by }] as const;

/**
 * The squares a zombie can walk, given the walls that stand: 1 for a square whose centre is in
 * the field and a berth from every wall. Within `reach` of a crossing the wall it crosses does
 * not count, so the squares there lead over it.
 */
export function openSquares(walls: readonly WorkState[], crossings: readonly Crossing[] = [], reach = 0): Uint8Array {
  const open = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < open.length; i++) {
    const p = centre(i);
    open[i] = p.x < BODY || p.x > WORLD.width - BODY || p.y < BODY || p.y > WORLD.height - BODY ? 0 : 1;
  }
  // Only the squares beside a wall need measuring against it.
  const beside = (w: WorkState, visit: (i: number) => void) => {
    const c0 = clampTo(Math.floor((Math.min(w.ax, w.bx) - BERTH) / CELL), COLS - 1);
    const c1 = clampTo(Math.floor((Math.max(w.ax, w.bx) + BERTH) / CELL), COLS - 1);
    const r0 = clampTo(Math.floor((Math.min(w.ay, w.by) - BERTH) / CELL), ROWS - 1);
    const r1 = clampTo(Math.floor((Math.max(w.ay, w.by) + BERTH) / CELL), ROWS - 1);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) visit(r * COLS + c);
  };
  for (const w of walls) {
    const [a, b] = ends(w);
    const over = crossings.filter((x) => x.wall === w.id);
    beside(w, (i) => {
      if (!open[i]) return;
      const p = centre(i);
      if (distanceToSegment(p, a, b) >= BERTH) return;
      if (over.some((x) => Math.hypot(x.x - p.x, x.y - p.y) <= reach)) return;
      open[i] = 0;
    });
  }
  return open;
}

/** A step to the square beside costs this, and one to the square cornerwise `SLANT`: whole numbers, near enough to 1 and root 2 times the square. */
const AHEAD_STEP = CELL;
const SLANT = 7;

/**
 * How far every square is from the nearest of `from` by the squares that can be walked, stepping
 * to any of the eight squares around (5 for one beside, 7 for one cornerwise); Infinity where
 * there is no way. The distances are whole numbers, so the squares are taken in order from a
 * handful of buckets, one for each distance still to come.
 */
export function distances(open: Uint8Array, from: readonly number[]): Float32Array {
  const dist = new Float32Array(open.length).fill(Infinity);
  // Bucket `d % 8` holds the squares found at distance `d`: no step is longer than 7.
  const buckets: number[][] = Array.from({ length: 8 }, () => []);
  let waiting = 0;
  for (const i of from) {
    if (open[i] && dist[i] !== 0) {
      dist[i] = 0;
      buckets[0].push(i);
      waiting += 1;
    }
  }
  for (let d = 0; waiting > 0; d++) {
    const bucket = buckets[d & 7];
    if (bucket.length === 0) continue;
    for (let n = 0; n < bucket.length; n++) {
      const i = bucket[n];
      // A square put here and since reached by a shorter way has been dealt with.
      if (dist[i] !== d) continue;
      const col = i % COLS;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const c = col + dc;
          const j = i + dr * COLS + dc;
          if (c < 0 || c >= COLS || j < 0 || j >= open.length || !open[j]) continue;
          const far = d + (dr !== 0 && dc !== 0 ? SLANT : AHEAD_STEP);
          if (far < dist[j]) {
            dist[j] = far;
            buckets[far & 7].push(j);
            waiting += 1;
          }
        }
      }
    }
    waiting -= bucket.length;
    bucket.length = 0;
  }
  return dist;
}

const within = (p: Point, r: number, open: Uint8Array) => {
  const found: number[] = [];
  for (let i = 0; i < open.length; i++) {
    const c = centre(i);
    if (open[i] && Math.hypot(c.x - p.x, c.y - p.y) <= r) found.push(i);
  }
  return found;
};

/**
 * The headquarters that no zombie can reach from the hole, given the walls that stand: those
 * with no square at their door that can be walked to from the mouth of the hole.
 */
export function cutOff(walls: readonly WorkState[], hqs: readonly HqState[]): HqState[] {
  const standing = hqs.filter((h) => h.health > 0);
  if (walls.length === 0 || standing.length === 0) return [];
  const open = openSquares(walls);
  const dist = distances(open, within(HOLE, MOUTH, open));
  return standing.filter((h) => !within(h, DOOR, open).some((i) => dist[i] < Infinity));
}

/** The ways to each headquarters over one set of walls and crossings. */
export interface Ways {
  key: string;
  open: Uint8Array;
  to: Map<string, Float32Array>;
}

// The last few sets of walls the ways were worked out for. The battle is a pure function of its
// state; this only saves working the same ways out again on every tick.
let remembered: Ways[] = [];

const round = (v: number) => Math.round(v * 10) / 10;

/** The ways over these walls and crossings, worked out once for as long as they stand unchanged. */
export function waysOver(walls: readonly WorkState[], crossings: readonly Crossing[] = [], reach = 0): Ways {
  let key = '';
  for (const w of walls) key += `${w.ax},${w.ay},${w.bx},${w.by};`;
  for (const x of crossings) key += `|${x.wall}@${round(x.x)},${round(x.y)}`;
  const known = remembered.find((w) => w.key === key);
  if (known) return known;
  const ways: Ways = { key, open: openSquares(walls, crossings, reach), to: new Map() };
  remembered = [ways, ...remembered].slice(0, 6);
  return ways;
}

/** How far every square is from the door of a headquarters, by the ways there are. */
export function wayTo(ways: Ways, hq: { x: number; y: number }): Float32Array {
  const name = `${hq.x},${hq.y}`;
  let dist = ways.to.get(name);
  if (!dist) {
    dist = distances(ways.open, within(hq, DOOR, ways.open));
    ways.to.set(name, dist);
  }
  return dist;
}

/** How many squares ahead a zombie looks along its way for a point it can walk straight to. */
const AHEAD = 16;

/** Whether the straight line from `from` to `to` keeps to squares that can be walked (the square `from` is in aside: it may be standing right against a wall). */
function clear(open: Uint8Array, from: Point, to: Point): boolean {
  const own = squareOf(from);
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  const n = Math.ceil(d / (CELL / 2));
  for (let k = 1; k <= n; k++) {
    const i = squareOf({ x: from.x + ((to.x - from.x) * k) / n, y: from.y + ((to.y - from.y) * k) / n });
    if (i !== own && !open[i]) return false;
  }
  return true;
}

/**
 * The point a zombie at `from` makes for to follow the way `dist` describes: the furthest square
 * down its way, up to a few ahead, that it can walk straight to. Null where there is no way
 * from here, or the way is at its end (the zombie is at the door).
 */
export function wayPoint(ways: Ways, dist: Float32Array, from: Point): Point | null {
  const col = (i: number) => i % COLS;
  /** The square next to `i` nearest the goal, if any is nearer than `than`. */
  const down = (i: number, than: number, span = 1) => {
    let best = -1;
    let least = than;
    for (let dr = -span; dr <= span; dr++) {
      for (let dc = -span; dc <= span; dc++) {
        const c = col(i) + dc;
        const j = i + dr * COLS + dc;
        if (c < 0 || c >= COLS || j < 0 || j >= dist.length) continue;
        if (dist[j] < least) {
          least = dist[j];
          best = j;
        }
      }
    }
    return best;
  };
  let at = squareOf(from);
  // Standing where no square can be walked (right against a wall): first to the nearest that can.
  if (dist[at] === Infinity) {
    const out = down(at, Infinity, 3);
    return out < 0 ? null : centre(out);
  }
  if (dist[at] === 0) return null;
  // The squares down the way from here, nearest first; then a far one of them that can be walked straight to.
  const chain: number[] = [];
  for (let k = 0; k < AHEAD; k++) {
    const next = down(at, dist[at]);
    if (next < 0) break;
    at = next;
    chain.push(at);
    if (dist[at] === 0) break;
  }
  if (chain.length === 0) return null;
  // Tried from the furthest, each try half as far: a few looks, not one for every square.
  for (let k = chain.length - 1; k > 0; k >>= 1) {
    const p = centre(chain[k]);
    if (clear(ways.open, from, p)) return p;
  }
  return centre(chain[0]);
}

/** Rubble lies where a wall crumbled for this many ticks. */
export const RUBBLE_TICKS = 100;

/**
 * One tick of the works. A wall finished on this tick that, with the walls already standing,
 * leaves some headquarters out of the zombies' reach crumbles at once: the zombies must always
 * have a way. (A ditch only slows them, so it never does.) Old rubble is cleared away.
 */
export function stepWorks(state: GameState): GameState {
  let { works, rubble } = state;
  if (rubble.some((r) => state.tick >= r.at + RUBBLE_TICKS)) rubble = rubble.filter((r) => state.tick < r.at + RUBBLE_TICKS);
  for (const w of state.works) {
    if (w.kind !== 'wall' || w.doneAt !== state.tick) continue;
    if (cutOff(standingWalls(works, state.tick), state.hqs).length === 0) continue;
    works = works.filter((x) => x !== w);
    rubble = [...rubble, { id: w.id, seat: w.seat, ax: w.ax, ay: w.ay, bx: w.bx, by: w.by, at: state.tick }];
  }
  return works === state.works && rubble === state.rubble ? state : { ...state, works, rubble };
}
