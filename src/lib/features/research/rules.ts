import type { DefenderKind, GameState, WorkKind } from '$lib/game/state';
import { ARCHER, COST, FLAMER, NETTER, SWORDSMAN } from '$features/defenders/rules';
import { DITCH, WALL } from '$features/works/rules';
import { TICK_MS } from '$lib/game/sim';

/** Everything a seat can come to know how to post or build. */
export type Kind = DefenderKind | WorkKind;

/** In the order they come on offer. */
export const KINDS: readonly Kind[] = ['swordsman', 'archer', 'ditch', 'wall', 'netter', 'flamer'];
export const isKind = (kind: unknown): kind is Kind => KINDS.includes(kind as Kind);

/**
 * What it takes to learn each kind: the wave that must be out before it is on offer, and the
 * coins it costs. Swordsmen are known from the start.
 */
export const LEARN: Record<Kind, { wave: number; cost: number }> = {
  swordsman: { wave: 1, cost: 0 },
  archer: { wave: 2, cost: 10 },
  ditch: { wave: 3, cost: 10 },
  wall: { wave: 4, cost: 15 },
  netter: { wave: 5, cost: 15 },
  flamer: { wave: 6, cost: 25 }
};

/** Whether a seat can post or build this kind. In a battle without research every seat knows them all. */
export function knows(state: GameState, seat: string, kind: Kind): boolean {
  return state.researchOff || LEARN[kind].cost === 0 || (state.research[seat] ?? []).includes(kind);
}

/** Why a seat cannot learn a kind right now: it knows it already, its wave is not out yet, or the purse is short. Null when it can. */
export type ResearchBlocked = 'known' | 'wave' | 'coins' | null;

export function researchBlocked(state: GameState, seat: string, kind: Kind): ResearchBlocked {
  if (knows(state, seat, kind)) return 'known';
  if (state.wave < LEARN[kind].wave) return 'wave';
  if ((state.purses[seat] ?? 0) < LEARN[kind].cost) return 'coins';
  return null;
}

/** How many kinds a seat could learn this moment: what its research control counts. */
export const researchReady = (state: GameState, seat: string) => KINDS.filter((kind) => researchBlocked(state, seat, kind) === null).length;

const seconds = (ticks: number) => `${(ticks * TICK_MS) / 1000} s`;

/** What a player is told about a kind: its name, what one costs, and its properties as label and value. */
export interface KindInfo {
  name: string;
  price: number;
  properties: [label: string, value: string][];
}

export const INFO: Record<Kind, KindInfo> = {
  swordsman: {
    name: 'Swordsman',
    price: COST.swordsman,
    properties: [['Health', `${SWORDSMAN.health}`], ['Blows', `${SWORDSMAN.supply}`], ['Damage', `1 every ${seconds(SWORDSMAN.strikeEvery)}`], ['Guards', `${SWORDSMAN.guard}`], ['Chases to', `${SWORDSMAN.leash}`]]
  },
  archer: {
    name: 'Archer',
    price: COST.archer,
    properties: [['Health', `${ARCHER.health}`], ['Arrows', `${ARCHER.supply}`], ['Damage', `1 every ${seconds(ARCHER.shootEvery)}`], ['Range', `${ARCHER.range}`]]
  },
  ditch: {
    name: 'Ditch',
    price: DITCH.cost,
    properties: [['Slows to', `${DITCH.slow * 100}%`], ['Length', `${DITCH.minLength} to ${DITCH.maxLength}`], ['Spadefuls to fill', `${DITCH.health}`]]
  },
  wall: {
    name: 'Wall',
    price: WALL.cost,
    properties: [['Stops', 'every zombie'], ['Length', `${WALL.minLength} to ${WALL.maxLength}`], ['Blows to break', `${WALL.health}`]]
  },
  netter: {
    name: 'Net-thrower',
    price: COST.netter,
    properties: [['Health', `${NETTER.health}`], ['Nets', `${NETTER.supply}`], ['Net holds', seconds(NETTER.holdFor)], ['Throws every', seconds(NETTER.throwEvery)], ['Range', `${NETTER.range}`]]
  },
  flamer: {
    name: 'Flamethrower',
    price: COST.flamer,
    properties: [['Health', `${FLAMER.health}`], ['Bursts', `${FLAMER.supply}`], ['Damage', `1 to all in cone, every ${seconds(FLAMER.burnEvery)}`], ['Range', `${FLAMER.range}`]]
  }
};
