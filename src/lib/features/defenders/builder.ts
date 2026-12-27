// What a builder (a ditch digger or a wall builder) does: round his own circle, a stretch at a time.
import type { DefenderState, GameState, WorkKind, WorkState } from '$lib/game/state';
import type { Point } from '$features/map/world';
import { stat } from '$features/research/rules';
import { closes, onField, outward, SECTORS, turn, worked } from '$features/works/rings';
import { builtFraction, DITCH, isDone, WALL, workLength } from '$features/works/rules';
import { DITCHER, WALLER } from './rules';

/** What a builder builds, and how many units of it a tick: he walks ground already worked at the same pace. */
export const workOf = (d: { kind: DefenderState['kind'] }): WorkKind => (d.kind === 'waller' ? 'wall' : 'ditch');
const rateOf = (kind: WorkKind) => (kind === 'wall' ? WALL.rate : DITCH.rate);

/** The works as the builders are leaving them this tick, and how many have been started in all. */
export interface Site {
  works: WorkState[];
  started: number;
}

function begin(d: DefenderState, state: GameState, site: Site, kind: WorkKind, a: Point, b: Point): string {
  site.started += 1;
  const work: WorkState = { id: `w${site.started}`, seat: d.seat, kind, ax: a.x, ay: a.y, bx: b.x, by: b.y, startedAt: state.tick, doneAt: 0, health: kind === 'wall' ? stat(state.research, 'waller', 'blows') : stat(state.research, 'ditcher', 'fill') };
  work.doneAt = state.tick + Math.ceil(workLength(work) / rateOf(kind));
  site.works.push(work);
  return work.id;
}

/**
 * What a builder standing at a corner of his circle does next. The stretch ahead ends off the
 * field: he leaves (null). It is worked already: he walks it, building nothing. It is the last
 * one open of a circle otherwise worked all round, or he has just walked the whole circle: he
 * never closes one, so he starts a new circle 70 units further out (a ditch digger digs his way
 * there unless it is dug already, a wall builder walks, so that the way between his walls stays open), and leaves if that
 * is off the field. Otherwise he builds it. The work he starts is added to the site at once, so
 * that the next builder on the same tick finds it.
 */
export function settle(d: DefenderState, state: GameState, site: Site): DefenderState | null {
  const kind = workOf(d);
  // A circle starts on a tenth of a unit, wherever the general was in his stride.
  const start = d.sx === undefined || d.sy === undefined ? turn(d, 0) : { x: d.sx, y: d.sy };
  const turned = d.turned ?? 0;
  const a = turn(start, turned);
  const here = { ...d, x: a.x, y: a.y, sx: start.x, sy: start.y, turned, lap: d.lap ?? 0 };
  const full = here.lap >= SECTORS;
  if (!full) {
    const b = turn(start, turned + 1);
    if (!onField(b)) return null;
    if (worked(site.works, kind, a, b)) return { ...here, doing: 'walk', quarry: null };
    if (!closes(site.works, kind, start, turned)) return { ...here, lap: 0, doing: 'stretch', quarry: begin(d, state, site, kind, a, b) };
  }
  const out = outward(a);
  if (!onField(out)) return null;
  // A ditch digger digs his way out, unless that way is dug already.
  const dig = kind === 'ditch' && !worked(site.works, kind, a, out);
  return { ...here, sx: out.x, sy: out.y, turned: 0, lap: 0, doing: 'out', quarry: dig ? begin(d, state, site, kind, a, out) : null };
}

/** A step of `pace` from where he is towards `to`; null when that takes him there. */
function towards(d: DefenderState, to: Point, pace: number): Point | null {
  const far = Math.hypot(to.x - d.x, to.y - d.y);
  return far <= pace ? null : { x: d.x + ((to.x - d.x) / far) * pace, y: d.y + ((to.y - d.y) / far) * pace };
}

/**
 * One tick of a builder. While his work is being built he stands at the end of what is built;
 * with a stretch finished (a wall that crumbled as he finished it too) he is at its far corner,
 * one stretch of his supply the poorer, and leaves if that was his last. Ground already worked
 * he walks at the pace he builds at, and the link out to a new circle costs him nothing. At
 * every corner he decides again on the same tick (`settle`). Null when he has left the field.
 */
export function stepBuilder(d: DefenderState, state: GameState, site: Site): DefenderState | null {
  const kind = workOf(d);
  const start = { x: d.sx ?? d.x, y: d.sy ?? d.y };
  const turned = d.turned ?? 0;
  const out = d.doing === 'out';
  const work = d.quarry === null ? undefined : site.works.find((w) => w.id === d.quarry);
  if (work && !isDone(work, state.tick)) {
    const built = builtFraction(work, state.tick);
    return { ...d, x: work.ax + (work.bx - work.ax) * built, y: work.ay + (work.by - work.ay) * built };
  }
  if (out) {
    // The link is dug, or he walks it (a wall builder; a ditch digger whose link was filled in behind him).
    if (!work) {
      const at = towards(d, start, kind === 'wall' ? WALLER.speed : DITCHER.speed);
      if (at) return { ...d, ...at, quarry: null };
    }
    return settle({ ...d, quarry: null }, state, site);
  }
  if (d.doing === 'stretch' && (work || kind === 'wall')) {
    // The stretch is built, or was a wall that crumbled as it was finished.
    if (d.supply <= 1) return null;
    return settle({ ...d, quarry: null, supply: d.supply - 1, turned: turned + 1, lap: 0 }, state, site);
  }
  // Worked ground, or a ditch filled in under him as he dug it: he walks on to the corner.
  const at = towards(d, turn(start, turned + 1), rateOf(kind));
  if (at) return { ...d, ...at, quarry: null, doing: 'walk' };
  return settle({ ...d, quarry: null, turned: turned + 1, lap: (d.lap ?? 0) + 1 }, state, site);
}
