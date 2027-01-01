import type { SeatId } from '$lib/tabletop/seats';

/** The scripted players that can hold a seat (src/lib/features/ai/players.ts). */
export type AiModel = 'careless' | 'careful';

export interface SeatState {
  id: SeatId;
  uid: string | null;
  name: string | null;
  /** Set while the seat is held by an AI player: the table plays for it. */
  ai?: AiModel;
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
  /** While a zombie is within the general's reach: the tick of the next blow. Otherwise 0. */
  strikesAt: number;
  /** After being caught: the tick the general is back in action. Otherwise 0. */
  outUntil: number;
}

export type DefenderKind = 'trooper' | 'sentry' | 'archer' | 'netter' | 'flamer' | 'ditcher' | 'waller';

export interface DefenderState {
  id: string;
  seat: SeatId;
  kind: DefenderKind;
  /** The post: where the defender was recruited and what it guards (a trooper has none to go back to). */
  px: number;
  py: number;
  /** Where the defender is right now. */
  x: number;
  y: number;
  /** While it has a zombie in reach (an archer: in range): the tick of its next blow or shot. */
  strikesAt: number;
  /** The zombie it is after (an archer: aiming at; a flamethrower: turned towards), if any. A builder: the work it is building. */
  quarry: string | null;
  /** What a brute's blows have left of it; at 0 it is gone. */
  health: number;
  /** The blows, nets or bursts it has left (a builder: stretches; an archer in a battle with counted arrows: arrows); each use takes one, and at 0 it leaves the field. An archer otherwise keeps the 1 he starts with. */
  supply: number;
  /** An archer only: his last arrow, the tick it was loosed and where it struck. Only drawn: the arrow counts the tick it is loosed. */
  shot?: { at: number; x: number; y: number };
  /** A builder only: where its circle round the hole starts, to a tenth of a unit (see `turn` in works/rings.ts). */
  sx?: number;
  sy?: number;
  /** A builder only: how many stretches of its circle it has behind it, and how many of the last of them in a row it walked over ground already worked. */
  turned?: number;
  lap?: number;
  /** A builder only: building the stretch ahead, walking it (it is worked already), or on its way out to the start of a new circle. */
  doing?: BuilderTask;
}

export type BuilderTask = 'stretch' | 'walk' | 'out';

/** What can be built on the field. */
export type WorkKind = 'ditch' | 'wall';

export interface WorkState {
  id: string;
  seat: SeatId;
  kind: WorkKind;
  /** It is built from one end (a) to the other (b). */
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** The tick it was started on and the tick the last of it is built. A wall does nothing before then; a ditch works as far as it is dug. */
  startedAt: number;
  doneAt: number;
  /** What the zombies that undo works have left of it; at 0 it is gone. */
  health: number;
}

/** Where a wall fell (crumbled as it was finished, or broken down by breakers), and the tick it did. */
export interface RubbleState {
  id: string;
  seat: SeatId;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  at: number;
}

/** Where a zombie died (it keeps the zombie's id) and the tick it did. */
export interface GraveState {
  id: string;
  x: number;
  y: number;
  at: number;
}

/** The tiers of zombie, from the slow and aimless up. */
export type ZombieKind = 'shambler' | 'runner' | 'stalker' | 'brute' | 'digger' | 'breaker' | 'ladder';

export interface ZombieState {
  id: string;
  kind: ZombieKind;
  /** The tick it came out of the hole. */
  born: number;
  x: number;
  y: number;
  /** Unit heading of the current wandering leg. Both 0 while it has none: stopped at a limit, it takes any heading next. */
  dx: number;
  dy: number;
  /** Tick at which the current leg ends and a new heading is chosen. */
  legEnds: number;
  mood: ZombieMood;
  health: number;
  /** While attacking: the tick of its next blow. */
  strikesAt: number;
  /** Caught in a net until this tick: it neither moves nor attacks. Otherwise 0. */
  heldUntil: number;
  /** While it is in a pit: the tick it fell in. Absent on open ground. */
  fell?: number;
  /** In a pit still, but up on another zombie's back: it walks out as it pleases. */
  climbed?: boolean;
}

/** What a zombie is doing: wandering, marching on a headquarters it cannot see yet, running from a threat, walking to a target it has noticed (a brute: a defender too), or attacking it. */
/** `trapped`: in a pit, with no other zombie to climb out over. */
export type ZombieMood = 'wander' | 'hunt' | 'flee' | 'approach' | 'attack' | 'trapped';

/** `abandoned`: the players gave the battle up. */
export type Phase = 'lobby' | 'playing' | 'lost' | 'won' | 'abandoned';

export interface Diagnostic {
  eventId: string;
  reason: string;
}

export interface GameState {
  gameId: string | null;
  hostUid: string | null;
  seed: number | null;
  seats: SeatState[];
  /** A table laid for four seats that stays at four. Otherwise a table of four becomes one of six when a seat on a long edge is taken. */
  fixedSeats: boolean;
  /** The table was laid for four and has become one of six. */
  grown: boolean;
  hqs: HqState[];
  generals: GeneralState[];
  /** What the table has learned to post or build, beyond what is known from the start, and the improvements it has bought: whichever seat paid, every seat has them. */
  research: string[];
  /** A battle without research: every seat knows every kind from the start. */
  researchOff: boolean;
  /** How many defenders of each kind each seat has recruited so far in the battle: every one makes the next of its kind dearer for that seat. */
  bought: Record<string, Partial<Record<DefenderKind, number>>>;
  /** A battle with flat prices: a defender costs the same however many of its kind the seat has recruited. */
  flatPrices: boolean;
  /** A battle in which prices fall back with each wave: what a seat has recruited is forgotten when the next wave begins. Otherwise they only rise. */
  pricesFall: boolean;
  /** The coins every seat starts with. */
  startingPurse: number;
  /** A battle without hunger: zombies wander for as long as nothing takes their attention, and never march. */
  hungerOff: boolean;
  /** A battle with aimless wandering: a wanderer takes a fresh heading at the end of every leg, where otherwise it turns from the one it had. */
  aimless: boolean;
  /** A battle without courage: zombies run from every fighter they notice, however many of them there are. */
  timid: boolean;
  /** A battle with loose packs: a pack gives each of its zombies courage, and each goes for the fighter it notices itself, where otherwise the whole pack goes for one. */
  loosePacks: boolean;
  /** A battle with shallow ditches: a ditch only slows the zombies in it, and none is caught in one. */
  shallow: boolean;
  /** A battle with counted arrows: an archer has a quiver that empties and a quicker hand, as before archers stopped running out. */
  quivers: boolean;
  /** A battle with feared archers: zombies run from an archer as from any fighter, where otherwise they go for him. */
  fearedArchers: boolean;
  /** Coins per seat. */
  purses: Record<string, number>;
  /** Bounty not yet shared out: less than a coin for each purse. */
  spoils: number;
  /** Tenths of a coin of bounty not yet a whole coin: a larger table is paid a part of each bounty. */
  dust: number;
  /** A battle in which a table of any size is paid every bounty whole. */
  fullPayout: boolean;
  defenders: DefenderState[];
  /** How many defenders have been recruited, for their ids: some may have fallen since. */
  recruited: number;
  works: WorkState[];
  rubble: RubbleState[];
  /** How many works have been started, for their ids. */
  worksStarted: number;
  phase: Phase;
  /** A seat has stopped the battle for now: nothing moves and no orders are taken until a seat lets it run again. */
  paused: boolean;
  /** The simulation tick the state is at. Only moves while `phase` is `playing`. */
  tick: number;
  /** Positions of the named PRNG streams (see random.ts). */
  rng: { wander: number };
  zombies: ZombieState[];
  /** Where zombies have died lately. */
  graves: GraveState[];
  /** How many zombies have come out of the hole, and the tick the next one is due (0: none is due). */
  emerged: number;
  nextEmergence: number;
  /** How many waves this battle has (one more each time a level is played again), the wave that is out or coming out (1-based; 0 before the battle), and how many of it are still in the hole. */
  waves: number;
  wave: number;
  waveLeft: number;
  /** The level the wave that is out is of (1-based; 0 before the battle): the same as `wave` until a level is played again. */
  level: number;
  /** While a level is being played again: the kind it adds. */
  extra: ZombieKind | null;
  /** The kinds levels have been played again with so far: each answers the players' works once in a battle. */
  met: ZombieKind[];
  /** A battle by tiers: seven waves, each bringing a kind no wave before it had, as battles were before the levels. */
  tiered: boolean;
  /** How many zombies the wave that is out has in all: it is sized for the seats taken when it begins. */
  waveSize: number;
  /** The tick at which the current wave began: the battle's start for the first, the end of the lull for the others. */
  waveBegan: number;
  /** The wave the battle begins with: 1 unless the game was created to start later. */
  firstWave: number;
  /** Zombies the team has defeated. */
  defeated: number;
  diagnostics: Diagnostic[];
}

export function initialState(): GameState {
  return {
    gameId: null,
    hostUid: null,
    seed: null,
    seats: [],
    fixedSeats: false,
    grown: false,
    hqs: [],
    generals: [],
    research: [],
    researchOff: false,
    bought: {},
    flatPrices: false,
    pricesFall: false,
    startingPurse: 10,
    hungerOff: false,
    aimless: false,
    timid: false,
    loosePacks: false,
    shallow: false,
    quivers: false,
    fearedArchers: false,
    purses: {},
    spoils: 0,
    dust: 0,
    fullPayout: false,
    defenders: [],
    recruited: 0,
    works: [],
    rubble: [],
    worksStarted: 0,
    phase: 'lobby',
    paused: false,
    tick: 0,
    rng: { wander: 0 },
    zombies: [],
    graves: [],
    emerged: 0,
    nextEmergence: 0,
    waves: 0,
    wave: 0,
    waveLeft: 0,
    level: 0,
    extra: null,
    met: [],
    tiered: false,
    waveSize: 0,
    waveBegan: 0,
    firstWave: 1,
    defeated: 0,
    diagnostics: []
  };
}
