import type { SeatId } from '$lib/tabletop/seats';

export interface SeatState {
  id: SeatId;
  uid: string | null;
  name: string | null;
}

export interface HqState {
  seat: SeatId;
  x: number;
  y: number;
  health: number;
}

export interface GeneralState {
  seat: SeatId;
  x: number;
  y: number;
  /** Where the general has been ordered to. Equal to the position when standing still. */
  tx: number;
  ty: number;
}

export interface DefenderState {
  id: string;
  seat: SeatId;
  kind: 'swordsman';
  /** The post: where the defender was recruited and what it guards. */
  px: number;
  py: number;
}

export interface ZombieState {
  id: string;
  x: number;
  y: number;
  /** Unit heading of the current wandering leg. */
  dx: number;
  dy: number;
  /** Tick at which the current leg ends and a new heading is chosen. */
  legEnds: number;
  mood: ZombieMood;
  /** While attacking: the tick of its next blow. */
  strikesAt: number;
}

/** What a zombie is doing: wandering, walking to a target it has noticed, or attacking it. */
export type ZombieMood = 'wander' | 'approach' | 'attack';

export type Phase = 'lobby' | 'playing' | 'lost';

export interface Diagnostic {
  eventId: string;
  reason: string;
}

export interface GameState {
  gameId: string | null;
  hostUid: string | null;
  seed: number | null;
  seats: SeatState[];
  hqs: HqState[];
  generals: GeneralState[];
  /** Coins per seat. */
  purses: Record<string, number>;
  defenders: DefenderState[];
  phase: Phase;
  /** The simulation tick the state is at. Only moves while `phase` is `playing`. */
  tick: number;
  /** Positions of the named PRNG streams (see random.ts). */
  rng: { wander: number };
  zombies: ZombieState[];
  /** How many zombies have come out of the hole, and the tick the next one is due. */
  emerged: number;
  nextEmergence: number;
  diagnostics: Diagnostic[];
}

export function initialState(): GameState {
  return {
    gameId: null,
    hostUid: null,
    seed: null,
    seats: [],
    hqs: [],
    generals: [],
    purses: {},
    defenders: [],
    phase: 'lobby',
    tick: 0,
    rng: { wander: 0 },
    zombies: [],
    emerged: 0,
    nextEmergence: 0,
    diagnostics: []
  };
}
