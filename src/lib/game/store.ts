// Wires a repository, the reducer, and the debug hook into one reactive game.
import { createReducer } from './reduce';
import { initialState, type GameState } from './state';
import type { GameEvent, GameEventType } from './events';
import { exposeDebug } from './debug';
import type { GameRepository, SyncStatus } from '$lib/repository/game-repository';
import { clearLocalGame, currentLocalGame, localGameExists, setCurrentLocalGame } from '$lib/repository/local-repository';
import { openRepository, selectBackend } from '$lib/repository/select';
import { openLobby } from '$lib/repository/lobby-open';
import { gameroomAsked, gameroomGame } from '$lib/repository/gameroom';
import { openFirebase } from '$lib/repository/firebase-open';
import { createLobbyRepository, tableUid } from '$lib/repository/lobby-repository';
import { generateRoomCode } from '$lib/tabletop/room-code';
import { DEFAULT_LAYOUT, seatsFor, SIX_LAYOUT, type SeatLayout } from '$lib/tabletop/seats';
import { parseAi, THINK_TICKS } from '$features/ai/players';
import { thoughts } from '$features/ai/thinking';
import { configureDiagnostics, log as diagLog, snapshot as diagSnapshot } from '$lib/diagnostics/diag';

export interface Game {
  gameId: string;
  /** The code of the Lobby room the game is shared through, for another table to join with; `null` for a game of this browser alone. */
  shared: string | null;
  /** A Gameroom launched this game: it brings the players, each at a screen of their own. */
  gameroom: boolean;
  actorUid: string;
  state: GameState;
  events: GameEvent[];
  status: SyncStatus;
  seed: number | null;
  append(type: GameEventType, payload: Record<string, unknown>): Promise<void>;
  /** Plays for the seats AI players hold, as far as tick `upTo`: appends what they decide on the way and have not decided yet. */
  think(upTo: number): Promise<void>;
  close(): void;
}

export interface OpenGameOptions {
  layout?: SeatLayout;
  onChange: (game: Game) => void;
}

function readSeed(search: string): number | null {
  const s = Number(new URLSearchParams(search).get('seed'));
  return Number.isInteger(s) && s > 0 ? s : null;
}

/** `?waves=n` asks for a shorter battle of n waves. Anything else means the full battle. */
function readWaves(search: string): number | null {
  const n = Number(new URLSearchParams(search).get('waves'));
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** `?seats=6` asks for the table of six seats, two on each long edge, from the start. Anything else means four. */
function readLayout(search: string): SeatLayout {
  return new URLSearchParams(search).get('seats') === '6' ? SIX_LAYOUT : DEFAULT_LAYOUT;
}

/** `?from=n` asks for a battle that begins with wave n. Anything else means it begins with the first. */
function readFirstWave(search: string): number | null {
  const n = Number(new URLSearchParams(search).get('from'));
  return Number.isInteger(n) && n > 1 ? n : null;
}

/** `?research=off` asks for a battle without research: every kind is known from the start. */
const readResearchOff = (search: string) => new URLSearchParams(search).get('research') === 'off';

/** `?purse=n` asks for a battle in which every seat starts with n coins. Anything else means the usual 10. */
function readPurse(search: string): number | null {
  const raw = new URLSearchParams(search).get('purse');
  const n = Number(raw);
  return raw !== null && raw !== '' && Number.isInteger(n) && n >= 0 && n <= 999 ? n : null;
}

/** `?prices=flat` asks for a battle in which a defender costs the same however many of its kind a seat has recruited; `?prices=waves` for one in which the prices rise and fall back when the next wave begins. */
const readPrices = (search: string) => {
  const raw = new URLSearchParams(search).get('prices');
  return raw === 'flat' || raw === 'waves' ? raw : null;
};

/** `?hunger=off` asks for a battle without hunger: zombies only wander until something takes their attention. */
const readHungerOff = (search: string) => new URLSearchParams(search).get('hunger') === 'off';

/** `?courage=off` asks for a battle without courage: zombies run from every fighter they notice, in a pack or not. */
const readTimid = (search: string) => new URLSearchParams(search).get('courage') === 'off';

/** `?pits=off` asks for a battle with shallow ditches: they slow zombies and catch none. */
const readShallow = (search: string) => new URLSearchParams(search).get('pits') === 'off';

/** `?arrows=counted` asks for a battle in which an archer has a quiver that empties, and shoots quicker. */
const readQuivers = (search: string) => new URLSearchParams(search).get('arrows') === 'counted';

/** `?archers=feared` asks for a battle in which zombies run from an archer as from any fighter, and do not go for him. */
const readFearedArchers = (search: string) => new URLSearchParams(search).get('archers') === 'feared';

/** `?wander=aimless` asks for a battle in which a wandering zombie takes a fresh heading every leg, and does not turn from the one it had. */
const readAimless = (search: string) => new URLSearchParams(search).get('wander') === 'aimless';

/** `?packs=loose` asks for a battle in which a pack only gives its zombies courage: each goes for the fighter it notices itself. */
const readLoosePacks = (search: string) => new URLSearchParams(search).get('packs') === 'loose';

/** `?programme=tiers` asks for a battle of the seven waves by tiers, each bringing a new kind, in place of the levels. */
const readTiered = (search: string) => new URLSearchParams(search).get('programme') === 'tiers';

/** `?payout=full` asks for a battle in which a table of any size is paid every bounty whole. */
const readFullPayout = (search: string) => new URLSearchParams(search).get('payout') === 'full';

/** `?seats=4` asks for a table of four that stays at four, whoever sits where. */
const readFixedSeats = (search: string) => new URLSearchParams(search).get('seats') === '4';

/** A fresh seed for a new game. Drawn here, at the edge of the app; the game itself only ever sees the seed. */
function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] || 1;
}

export async function openGame(options: OpenGameOptions): Promise<Game> {
  const search = location.search;
  const query = new URLSearchParams(search);
  // ?new=1 starts a fresh game; ?gameId=XXXXX opens (or, with ?new=1, recreates) a specific
  // one, which is how E2E pins the room code. Otherwise the last game in this browser resumes.
  // ?ai=careful (or careless, or a list for the seats in order) starts a fresh game too, seats those
  // AI players and starts the battle.
  // (Anything else in `ai` is no answer, and the table opens as it would without it.)
  const layout = options.layout ?? readLayout(search);
  const ais = (parseAi(query.get('ai'), seatsFor(layout).map((seat) => seat.id)) ?? []).flatMap((ai, i) => (ai ? [{ seat: seatsFor(layout)[i].id, ai }] : []));
  const fresh = query.get('new') === '1' || ais.length > 0;
  const requested = query.get('gameId');
  // A game shared through Lobby is the room's: its code names it, and the game this browser keeps for itself is left as it is.
  const backend = selectBackend(search);
  const room = backend === 'lobby' ? await openLobby(search) : null;
  // A game a Gameroom launched is the Gameroom's table's, kept in Firestore: the same for every member it sends.
  const launch = backend === 'firebase' ? gameroomAsked(search) : null;
  let gameId = launch ? gameroomGame(launch.table) : (room?.code ?? requested ?? (fresh ? null : currentLocalGame()));
  if (!room && !launch) {
    if (fresh && gameId) clearLocalGame(gameId);
    if (!gameId) {
      do gameId = generateRoomCode();
      while (localGameExists(gameId));
    }
    setCurrentLocalGame(gameId);
  }
  if (!gameId) throw new Error('no game to open');
  // Drop one-shot parameters so a reload resumes this game instead of creating another.
  if (query.has('new') || query.has('ai') || query.has('seed') || query.has('gameId') || query.has('waves') || query.has('from') || query.has('research') || query.has('hunger') || query.has('purse') || query.has('prices') || query.has('courage') || query.has('pits') || query.has('arrows') || query.has('archers') || query.has('wander') || query.has('packs') || query.has('programme') || query.has('seats') || query.has('payout')) {
    // Opening a Lobby room may have changed the address (the room's code in place of `new`, the sign-in's answer taken out): what is
    // dropped is dropped from the address as it is now.
    const now = new URLSearchParams(location.search);
    for (const k of ['new', 'ai', 'seed', 'gameId', 'waves', 'from', 'research', 'hunger', 'purse', 'prices', 'courage', 'pits', 'arrows', 'archers', 'wander', 'packs', 'programme', 'payout', 'seats', 'diag']) now.delete(k);
    const rest = now.toString();
    history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}`);
  }

  let repository: GameRepository;
  let actorUid: string;
  if (room) {
    actorUid = tableUid();
    const lobby = createLobbyRepository(room.stream, room.code, actorUid);
    // Alone in a room nobody kept (every table was closed): this table's copy of the record is put back.
    await lobby.restore();
    repository = lobby;
  } else if (launch) ({ repository, actorUid } = await openFirebase(gameId));
  else ({ repository, actorUid } = await openRepository(gameId));
  const reduce = createReducer();
  const seedForNewGame = readSeed(search) ?? randomSeed();
  // Diagnostics capture (docs/diagnostics.md): inactive unless a server URL is configured.
  configureDiagnostics({ session: gameId, search });
  let diagnosticCount = 0;
  // The AI seats' thinking is done one request after another, each from the record as the one before left it.
  let thinking: Promise<void> = Promise.resolve();
  let thought = '';

  const game: Game = {
    gameId,
    shared: room?.code ?? (launch ? gameId : null),
    gameroom: launch !== null,
    actorUid,
    state: initialState(),
    events: [],
    status: 'syncing',
    seed: null,
    append: (type, payload) => repository.append(type, payload),
    think(upTo) {
      thinking = thinking.then(async () => {
        // The same record asked about the same thinking tick has the same answer: it is not worked out again.
        const question = `${game.events.length}:${Math.floor(upTo / THINK_TICKS)}`;
        if (question === thought) return;
        thought = question;
        // An AI player is played by the table that seated it: of tables sharing a battle only one thinks for each.
        const mine = new Set(game.events.filter((e) => e.type === 'seat/taken' && e.payload.ai && e.actorUid === actorUid).map((e) => e.payload.seat));
        for (const command of thoughts(game.state, upTo)) if ((!room && !launch) || mine.has(command.payload.seat)) await repository.append(command.type, command.payload);
      });
      return thinking;
    },
    close() {
      unsubscribe();
    }
  };

  const unsubscribe = repository.subscribe(
    (events) => {
      game.events = events;
      game.state = reduce(events);
      game.seed = game.state.seed;
      diagLog('events/changed', { count: events.length, last: events.at(-1)?.type ?? null });
      if (game.state.diagnostics.length > diagnosticCount) {
        // Save the exact stream that produced a reducer diagnostic; it can become a unit-test fixture.
        diagnosticCount = game.state.diagnostics.length;
        diagSnapshot(`events-diagnostic-${diagnosticCount}`, { diagnostics: game.state.diagnostics, events });
      }
      options.onChange(game);
    },
    (error) => console.error(error),
    (status) => {
      game.status = status;
      options.onChange(game);
    }
  );

  // A table a Gameroom told to join lays no game: it waits for the one the member told to create lays.
  if (game.events.length === 0 && launch?.launch !== 'join') {
    const waves = readWaves(search);
    const firstWave = readFirstWave(search);
    const purse = readPurse(search);
    await game.append('game/created', { gameId, seats: layout, seed: seedForNewGame, ...(waves ? { waves } : {}), ...(firstWave ? { firstWave } : {}), ...(readResearchOff(search) ? { research: 'off' } : {}), ...(readHungerOff(search) ? { hunger: 'off' } : {}), ...(purse !== null ? { purse } : {}), ...(readPrices(search) ? { prices: readPrices(search) } : {}), ...(readTimid(search) ? { courage: 'off' } : {}), ...(readShallow(search) ? { pits: 'off' } : {}), ...(readQuivers(search) ? { arrows: 'counted' } : {}), ...(readFearedArchers(search) ? { archers: 'feared' } : {}), ...(readAimless(search) ? { wander: 'aimless' } : {}), ...(readLoosePacks(search) ? { packs: 'loose' } : {}), ...(readTiered(search) ? { programme: 'tiers' } : {}), ...(readFixedSeats(search) ? { table: 'fixed' } : {}), ...(readFullPayout(search) ? { payout: 'full' } : {}) });
    // The canned battle: the AI players asked for sit down and the first of them starts it.
    for (const { seat, ai } of ais) await game.append('seat/taken', { seat, uid: `ai:${seat}`, ai });
    if (ais.length > 0) await game.append('game/started', { seat: ais[0].seat, tick: 0 });
  }

  exposeDebug({
    getState: () => game.state,
    getEvents: () => game.events,
    getSeed: () => game.seed,
    append: game.append,
    // The AI seats think at each of their ticks on the way, in order, before the clock is recorded.
    advance: async (ticks) => {
      const tick = game.state.tick + ticks;
      await game.think(tick);
      await game.append('time/advanced', { tick });
    }
  });

  return game;
}

export type { GameRepository };
