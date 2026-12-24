import { WORLD, type Point } from '$features/map/world';
import type { GameState, GeneralState } from '$lib/game/state';
import type { Edge } from '$lib/tabletop/seats';

export const GENERAL = { speed: 3, radius: 22, startOffset: 90 } as const;

/** A general starts beside their headquarters, on the side facing the field. */
export function generalStart(edge: Edge, hq: Point): Point {
  switch (edge) {
    case 'bottom': return { x: hq.x, y: hq.y - GENERAL.startOffset };
    case 'top': return { x: hq.x, y: hq.y + GENERAL.startOffset };
    case 'left': return { x: hq.x + GENERAL.startOffset, y: hq.y };
    case 'right': return { x: hq.x - GENERAL.startOffset, y: hq.y };
  }
}

/** The nearest point to `p` at which a general still stands wholly inside the field. */
export function insideField(p: Point): Point {
  return {
    x: Math.min(WORLD.width - GENERAL.radius, Math.max(GENERAL.radius, p.x)),
    y: Math.min(WORLD.height - GENERAL.radius, Math.max(GENERAL.radius, p.y))
  };
}

export const hasArrived = (g: GeneralState) => g.x === g.tx && g.y === g.ty;

/** One tick: every general with somewhere to go walks 3 units straight towards it. */
export function stepGenerals(state: GameState): GameState {
  if (state.generals.every(hasArrived)) return state;
  const generals = state.generals.map((g) => {
    const d = Math.hypot(g.tx - g.x, g.ty - g.y);
    if (d <= GENERAL.speed) return d === 0 ? g : { ...g, x: g.tx, y: g.ty };
    return { ...g, x: g.x + ((g.tx - g.x) / d) * GENERAL.speed, y: g.y + ((g.ty - g.y) / d) * GENERAL.speed };
  });
  return { ...state, generals };
}
