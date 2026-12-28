import type { DefenderKind, GameState } from '$lib/game/state';
import { ARCHER, COST, DITCHER, FLAMER, NETTER, QUIVERED, SENTRY, TROOPER, WALLER } from '$features/defenders/rules';
import { DITCH, WALL } from '$features/works/rules';

/** Everything a seat can come to know how to recruit: the defenders, the two builders among them. */
export type Kind = DefenderKind;

/** In the order they come on offer. */
export const KINDS: readonly Kind[] = ['trooper', 'sentry', 'archer', 'ditcher', 'waller', 'netter', 'flamer'];
export const isKind = (kind: unknown): kind is Kind => KINDS.includes(kind as Kind);

/**
 * What it takes to learn each kind: the wave that must be out before it is on offer, and the
 * coins it costs. Troopers and sentries are known from the start.
 */
export const LEARN: Record<Kind, { wave: number; cost: number }> = {
  trooper: { wave: 1, cost: 0 },
  sentry: { wave: 1, cost: 0 },
  archer: { wave: 2, cost: 30 },
  ditcher: { wave: 3, cost: 30 },
  waller: { wave: 4, cost: 45 },
  netter: { wave: 5, cost: 45 },
  flamer: { wave: 6, cost: 75 }
};

/** Whether a seat can post or build this kind: what one seat has learned every seat knows. In a battle without research they all know every kind. */
export function knows(state: GameState, seat: string, kind: Kind): boolean {
  return state.researchOff || LEARN[kind].cost === 0 || state.research.includes(kind);
}

/** The numbers each kind starts with. A ditch digger's are his own and those of the ditch he digs: what it slows a zombie to, and the spadefuls that fill a stretch of it. A wall builder's likewise: the blows that break a stretch of his wall. */
const BASE: Record<Kind, Record<string, number>> = { trooper: TROOPER, sentry: SENTRY, archer: ARCHER, netter: NETTER, flamer: FLAMER, ditcher: { ...DITCHER, rate: DITCH.rate, slow: DITCH.slow, fill: DITCH.health }, waller: { ...WALLER, rate: WALL.rate, blows: WALL.health } };

/** The archer's numbers in a battle with counted arrows. */
const QUIVERED_BASE: Record<string, number> = { ...ARCHER, ...QUIVERED };
const base = (kind: Kind, quivers: boolean) => (quivers && kind === 'archer' ? QUIVERED_BASE : BASE[kind]);

/** Something a seat can buy to make a kind better for the whole table: one of the kind's numbers, raised (or an interval shortened) to `to`. */
export interface Improvement {
  id: string;
  kind: Kind;
  name: string;
  stat: string;
  to: number;
  cost: number;
  /** Set when it is on offer only in a battle whose archers never run out (`endless`) or only in one with counted arrows (`counted`). */
  arrows?: 'endless' | 'counted';
}

export const IMPROVEMENTS: readonly Improvement[] = [
  { id: 'sentry-armour', kind: 'sentry', name: 'Armour', stat: 'health', to: 7, cost: 25 },
  { id: 'sentry-stamina', kind: 'sentry', name: 'Stamina', stat: 'supply', to: 40, cost: 25 },
  { id: 'sentry-blades', kind: 'sentry', name: 'Sharp blades', stat: 'damage', to: 2, cost: 35 },
  { id: 'archer-quivers', kind: 'archer', name: 'Full quivers', stat: 'supply', to: 35, cost: 25, arrows: 'counted' },
  { id: 'archer-practice', kind: 'archer', name: 'Practice', stat: 'shootEvery', to: 30, cost: 25, arrows: 'endless' },
  { id: 'archer-longbows', kind: 'archer', name: 'Longbows', stat: 'range', to: 240, cost: 30 },
  { id: 'archer-quickdraw', kind: 'archer', name: 'Quick draw', stat: 'shootEvery', to: 10, cost: 35, arrows: 'counted' },
  // After Practice in this list: of two that change the same number, the later one bought is the one that holds.
  { id: 'archer-mastery', kind: 'archer', name: 'Mastery', stat: 'shootEvery', to: 15, cost: 40, arrows: 'endless' },
  { id: 'netter-bundles', kind: 'netter', name: 'More nets', stat: 'supply', to: 14, cost: 25 },
  { id: 'netter-heavy', kind: 'netter', name: 'Heavy nets', stat: 'holdFor', to: 100, cost: 30 },
  { id: 'flamer-tank', kind: 'flamer', name: 'Bigger tank', stat: 'supply', to: 50, cost: 35 },
  { id: 'flamer-reach', kind: 'flamer', name: 'Longer flame', stat: 'range', to: 150, cost: 35 },
  { id: 'ditch-deep', kind: 'ditcher', name: 'Deep ditches', stat: 'slow', to: 0.25, cost: 25 },
  { id: 'ditch-lined', kind: 'ditcher', name: 'Lined banks', stat: 'fill', to: 6, cost: 25 },
  { id: 'wall-thick', kind: 'waller', name: 'Thick walls', stat: 'blows', to: 10, cost: 30 },
  { id: 'wall-long', kind: 'waller', name: 'Long walls', stat: 'supply', to: 18, cost: 30 }
];

const COUNTED = IMPROVEMENTS.filter((i) => i.arrows !== 'endless');
const ENDLESS = IMPROVEMENTS.filter((i) => i.arrows !== 'counted');
/** The improvements on offer in a battle: with counted arrows (`quivers`) the archer's are those of his quiver, otherwise those of his reloading. */
export const improvementsIn = (quivers: boolean): readonly Improvement[] => (quivers ? COUNTED : ENDLESS);
export const improvement = (id: unknown, quivers = false) => improvementsIn(quivers).find((i) => i.id === id) ?? null;
export const improvementsOf = (kind: Kind, quivers = false) => improvementsIn(quivers).filter((i) => i.kind === kind);

/** One of a kind's numbers as it stands for a table that has researched `research`: the improved value if the improvement has been bought (of two for one number, the later in the list), otherwise the kind's own. `quivers` is a battle with counted arrows. */
export function stat(research: readonly string[] | undefined, kind: Kind, name: string, quivers = false): number {
  let value = base(kind, quivers)[name];
  if (research && research.length) {
    for (const i of improvementsIn(quivers)) if (i.kind === kind && i.stat === name && research.includes(i.id)) value = i.to;
  }
  return value;
}

/** What stops a seat learning a kind or buying an improvement: it has it already, its wave is not out yet, it does not know the kind to be improved, or the purse is short. Null when nothing does. */
export type ResearchBlocked = 'known' | 'wave' | 'kind' | 'coins' | null;

export function researchBlocked(state: GameState, seat: string, kind: Kind): ResearchBlocked {
  if (knows(state, seat, kind)) return 'known';
  if (state.wave < LEARN[kind].wave) return 'wave';
  if ((state.purses[seat] ?? 0) < LEARN[kind].cost) return 'coins';
  return null;
}

export function improvementBlocked(state: GameState, seat: string, i: Improvement): ResearchBlocked {
  if (state.research.includes(i.id)) return 'known';
  // A battle without research has no improvements either: every kind is as it was.
  if (state.researchOff || !knows(state, seat, i.kind) || !improvementsIn(state.quivers).includes(i)) return 'kind';
  if ((state.purses[seat] ?? 0) < i.cost) return 'coins';
  return null;
}

/** How many things a seat could learn or buy this moment: what its research control counts. */
export const researchReady = (state: GameState, seat: string) =>
  KINDS.filter((kind) => researchBlocked(state, seat, kind) === null).length + improvementsIn(state.quivers).filter((i) => improvementBlocked(state, seat, i) === null).length;

/** Ticks are tenths of a second. */
const seconds = (ticks: number) => `${ticks / 10} s`;

/** How each number is told to a player: its label and whether it is a count, a time or a share. */
const PROPERTIES: Record<Kind, [label: string, stat: string, as: 'n' | 's' | '%'][]> = {
  trooper: [['Health', 'health', 'n'], ['Blows', 'supply', 'n'], ['Damage', 'damage', 'n'], ['Strikes every', 'strikeEvery', 's'], ['Marches at', 'speed', 'n']],
  sentry: [['Health', 'health', 'n'], ['Blows', 'supply', 'n'], ['Damage', 'damage', 'n'], ['Strikes every', 'strikeEvery', 's'], ['Guards', 'guard', 'n'], ['Chases to', 'leash', 'n']],
  archer: [['Health', 'health', 'n'], ['Shoots every', 'shootEvery', 's'], ['Range', 'range', 'n']],
  ditcher: [['Health', 'health', 'n'], ['Stretches', 'supply', 'n'], ['Ditch slows to', 'slow', '%'], ['Spadefuls to fill', 'fill', 'n']],
  waller: [['Health', 'health', 'n'], ['Stretches', 'supply', 'n'], ['Blows to break', 'blows', 'n']],
  netter: [['Health', 'health', 'n'], ['Nets', 'supply', 'n'], ['Throws every', 'throwEvery', 's'], ['Net holds', 'holdFor', 's'], ['Range', 'range', 'n']],
  flamer: [['Health', 'health', 'n'], ['Bursts', 'supply', 'n'], ['Burns every', 'burnEvery', 's'], ['Range', 'range', 'n']]
};

/** In a battle with counted arrows an archer's quiver is one of his properties. */
const QUIVERED_PROPERTIES: (typeof PROPERTIES)[Kind] = [['Health', 'health', 'n'], ['Arrows', 'supply', 'n'], ['Shoots every', 'shootEvery', 's'], ['Range', 'range', 'n']];
const properties = (kind: Kind, quivers: boolean) => (quivers && kind === 'archer' ? QUIVERED_PROPERTIES : PROPERTIES[kind]);

const NAMES: Record<Kind, string> = { trooper: 'Trooper', sentry: 'Sentry', archer: 'Archer', ditcher: 'Ditch digger', waller: 'Wall builder', netter: 'Net-thrower', flamer: 'Flamethrower' };
const PRICE: Record<Kind, number> = COST;

const tell = (value: number, as: 'n' | 's' | '%') => (as === 's' ? seconds(value) : as === '%' ? `${Math.round(value * 100)}%` : `${value}`);

/** What a player is told about a kind: its name, what one costs, and its properties as label and value, as they stand for a seat that has researched `research`. */
export interface KindInfo {
  name: string;
  price: number;
  /** Set when the price is what this seat's next one costs, and the one after will cost more. */
  rising?: boolean;
  properties: [label: string, value: string][];
}

export function describe(kind: Kind, research: readonly string[] = [], quivers = false): KindInfo {
  return { name: NAMES[kind], price: PRICE[kind], properties: properties(kind, quivers).map(([label, name, as]) => [label, tell(stat(research, kind, name, quivers), as)]) };
}

/** What an improvement does, in the words of the panel: the property it changes, from what it is to what it will be. */
export function effect(i: Improvement): { label: string; from: string; to: string } {
  const quivers = i.arrows === 'counted';
  const [label, , as] = properties(i.kind, quivers).find(([, name]) => name === i.stat)!;
  return { label, from: tell(base(i.kind, quivers)[i.stat], as), to: tell(i.to, as) };
}
