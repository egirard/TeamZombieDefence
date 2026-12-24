// Path-finding over the works: can a zombie still walk from the hole to every headquarters?
import { HOLE, WORLD, type Point } from '$features/map/world';
import { HQ_RADIUS } from '$features/hq/placement';
import type { GameState, HqState, WorkState } from '$lib/game/state';
import { distanceToSegment, standingWalls, WALL } from './rules';

/** The field is searched in squares of this size. */
export const CELL = 10;
const COLS = WORLD.width / CELL;
const ROWS = WORLD.height / CELL;
/** A zombie's centre stays this far inside the field, and attacks a headquarters from this far outside its walls. */
const BODY = 12;
/** Zombies climb out within this distance of the hole's centre, on whichever side of a wall across it. */
const MOUTH = 30;

/**
 * The headquarters that no zombie can reach from the hole, given the walls that stand. A
 * square can be walked if its centre is in the field and at least a wall's clearance from
 * every wall; zombies step between squares that share a side.
 */
export function cutOff(walls: readonly WorkState[], hqs: readonly HqState[]): HqState[] {
  const standing = hqs.filter((h) => h.health > 0);
  if (walls.length === 0 || standing.length === 0) return [];
  const centre = (i: number): Point => ({ x: (i % COLS) * CELL + CELL / 2, y: Math.floor(i / COLS) * CELL + CELL / 2 });
  const open = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < open.length; i++) {
    const p = centre(i);
    if (p.x < BODY || p.x > WORLD.width - BODY || p.y < BODY || p.y > WORLD.height - BODY) continue;
    open[i] = walls.every((w) => distanceToSegment(p, { x: w.ax, y: w.ay }, { x: w.bx, y: w.by }) >= WALL.clearance) ? 1 : 0;
  }
  const seen = new Uint8Array(open.length);
  const queue: number[] = [];
  for (let i = 0; i < open.length; i++) {
    const p = centre(i);
    if (open[i] && Math.hypot(p.x - HOLE.x, p.y - HOLE.y) <= MOUTH) {
      seen[i] = 1;
      queue.push(i);
    }
  }
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head];
    const col = i % COLS;
    for (const j of [col > 0 ? i - 1 : -1, col < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) {
      if (j >= 0 && j < open.length && open[j] && !seen[j]) {
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  return standing.filter((h) => {
    for (let i = 0; i < open.length; i++) {
      if (!seen[i]) continue;
      const p = centre(i);
      if (Math.hypot(p.x - h.x, p.y - h.y) <= HQ_RADIUS + BODY + CELL) return false;
    }
    return true;
  });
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
