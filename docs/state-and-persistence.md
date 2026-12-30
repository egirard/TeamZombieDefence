# State and Persistence

Game state is stored in one of several places, chosen per project and sometimes per launch. Regardless of where it lives, it always has the same shape: **an append-only stream of events reduced deterministically into state.** This document defines that shape, the repository interface that hides the storage location, and the backends that implement it.

Four storage/network choices exist. **Lobby is the preferred backend for networked play.** Most projects use the local backend when no sharing is required, add Lobby when they need phones or multiple browsers, and keep the relay or Firebase adapters only for compatibility or a project-specific requirement.

| Backend | Persists | Shares with phones / other browsers | Writers | Needs a server |
|---|---|---|---|---|
| Local | Yes, `localStorage` | No | This browser | No |
| Lobby | Yes, room events/state on Lobby | Yes, live and reconnectable | Every joined client | Hosted Lobby service or a self-hosted Lobby server |
| Local + relay | Yes, `localStorage` | Yes, live | This browser; others send *intents* to it | A relay service |
| Firebase | Yes, Firestore + local cache | Yes, live | Every joined client | Firebase project (emulators in tests) |

## Why events, not state

- **Replay.** Reloading the table, restarting the browser, reconnecting a phone, or opening the game in another browser all reconstruct the same position from the same events.
- **Determinism.** Given the same events and the same seed, every client derives the same state. Conflicts and bugs are reproducible from a saved stream.
- **Privacy by projection.** The full stream is available to every client; what each seat *sees* is a selector over the state. No second data model is needed for the phone.
- **Slices stay thin.** Adding a feature is adding an event type and a reducer case, both of which are exercised by that feature's scenario.

## The event envelope

Every event has the same envelope. The vocabulary of `type` and the shape of `payload` grow slice by slice.

```typescript
export const SCHEMA_VERSION = 1;   // shape of the envelope and payloads
export const REDUCER_VERSION = 1;  // semantics of reduce()

export interface GameEvent {
  id: string;              // `${actorUid}-${clientSeq padded to 8}` — idempotent retries
  type: GameEventType;     // 'seat/taken', 'round/started', 'cards/sold', …
  payload: Record<string, unknown>;
  actorUid: string;        // who appended it (table host uid or a phone's uid)
  clientSeq: number;       // per-actor monotonic counter, persisted locally
  createdAtMillis: number; // server timestamp when remote; local clock when pending
  schemaVersion: number;
  reducerVersion: number;
}
```

Rules:

- **Payloads carry stable IDs**, never display text. `cardId: 'ruby-3'`, not `card: 'Ruby'`.
- **Commit seeds, not outcomes.** A `round/started` event carries a seed; the reducer derives the shuffle, the deal, and every later draw from it. Never append "resolved" events whose values could disagree with the action that caused them.
- **The reducer owns legality.** An invalid, duplicate, stale, or incompatible event produces a diagnostic and leaves state untouched. It never partially mutates.
- **Versions guard replay.** A `schemaVersion` or `reducerVersion` the client does not understand is a compatibility error shown to the player, not a crash and not silently ignored.
- **Keep the vocabulary small.** Prefer one atomic event (`cards/exchanged` listing both taken and returned IDs) to several that must be interpreted together.

## The reducer

```typescript
export function reduce(events: readonly GameEvent[]): GameState;
export function reduceOne(state: GameState, event: GameEvent): GameState; // pure, total
```

- Pure and total: same input, same output, no exceptions for bad events (they become diagnostics in state).
- Randomness comes only from the seeded PRNG in `src/lib/game/random.ts`, keyed by the seed committed in an event. `Math.random()` and `Date.now()` do not appear in game logic.
- Give the PRNG **named streams** derived from the seed, one per rule that rolls (`main`, `hunting`, `natives`, …), from the first slice that rolls. A rule added later then draws from its own stream and the dice of every earlier scenario stay where they were; dice scripts for scenarios are per stream. DiscoveryNile added this at its fourteenth slice and regenerated baselines to pay for the delay.
- A reducer may have to **wait for input the stream does not yet hold** (physical dice, a card scanned, a choice on a phone): hold the event in state (`state.awaiting`), refuse everything else with a diagnostic, and apply it again from the same state when the event that supplies the input arrives. See [dicecam.md](dicecam.md) §1.
- The reducer lives in `src/lib/game/` with per-feature cases in `src/lib/features/<feature>/reducer.ts`.
- Every reducer case has unit tests (see [unit-test-guidelines.md](unit-test-guidelines.md)).

## Selectors and views

```typescript
export function fullView(state: GameState): GameState;                  // for tests and the reducer
export function seatView(state: GameState, seat: Seat): SeatView;       // what the phone at that seat sees
export function tableView(state: GameState): TableView;                 // what the shared screen shows
```

The table renders `tableView`; a phone renders `seatView`. Neither has access to anything else. A scenario that reads `window.__TABLETOP__.getState()` sees the full state and asserts that the rendered views hide what they should.

## The repository interface

The UI talks to one interface. It does not know, and must not care, which backend is behind it.

```typescript
export type SyncStatus = 'offline' | 'syncing' | 'synced';

export interface GameRepository {
  append(type: GameEventType, payload: Record<string, unknown>): Promise<void>;
  subscribe(
    onEvents: (events: GameEvent[]) => void,
    onError: (error: Error) => void,
    onStatus?: (status: SyncStatus) => void
  ): () => void;
  disconnect(): Promise<void>;
  reconnect(): Promise<void>;
}
```

- `append` is optimistic: the event is delivered to subscribers immediately as *pending* and removed if the backend rejects it.
- `subscribe` delivers the complete ordered stream on every change, never a delta.
- Ordering: acknowledged events by `createdAtMillis` then `id`; pending events after them by `clientSeq` then `id`.
- The current sync status is rendered somewhere on the table as `[role="status"][data-status]` so scenarios can wait for `synced`.

## Backends

### Local (default)

`createLocalRepository(gameId, actorUid)`

- Events are stored in `localStorage` under `<project>:local:<gameId>:events:v1`; the current game id is stored so a reload resumes it.
- A stable per-browser host uid is generated once and stored locally. No authentication.
- Other tabs of the same browser on the same game receive appends through the `storage` event.
- No network SDK is loaded. No emulator is needed for tests.
- **Persists across restarts** of the browser and the table. This satisfies most projects.
- Only this browser can write. To let phones or second browsers join, use the Lobby backend (next section). The relay remains available as a compatibility path.

### Lobby (preferred for networked play)

`createLobbyRepository(gameId, actorUid)` (the exact room/client setup belongs in the project adapter)

- Use the hosted Lobby client and service by default:
  - `LobbyClient` server: `https://lobby.serializer.ca`
  - client SDK: `https://lobby.serializer.ca/lobby.min.js`
- Lobby rooms provide room discovery and membership, a persisted event/state store, ordered events for authoritative state changes, direct peer-to-peer delivery, and reconnect/replay behavior.
- The game repository still exposes only `append`, `subscribe`, `disconnect`, and `reconnect`. Lobby room state and events are adapted behind that interface; UI and reducer code do not depend on the Lobby SDK.
- Append game events to Lobby's ordered event stream. Subscribe to the ordered event stream and publish a complete snapshot or ordered event list through `GameRepository.subscribe`.
- Store only stable, replayable game events in Lobby. Browser-only presentation state and diagnostic UI stay outside the room event stream.
- Use room and member identities from Lobby for room joins and attribution. Do not treat an identity or room code alone as proof that a player is authorized to perform every action; keep existing reducer legality and seat/role checks.
- Lobby can be used without setting up a project-specific server. Self-host Lobby only when a project needs its own policy, persistence, or infrastructure. See [the Lobby project](https://github.com/flackr/lobby) and the hosted Lobby service.
- Lobby is preferred over both the dumb relay and Firebase for new networked projects: it provides rooms, persistence, ordered state events, P2P delivery, and reconnectable peers in one backend.

#### As built in this project (slice 52)

- `src/lib/repository/lobby-open.ts` loads Lobby's client from the hosted service on demand (never for a local game), signs the table in by Lobby's redirect, creates (`?lobby=new`) or joins (`?lobby=<code>`) a private room, and hands back the room's `events` list: read with `state.events`, appended to with `state.ordered.events.push`. `VITE_LOBBY_URL` points it at another Lobby server.
- `joinAddress` in the same file is the address another table joins with (`…/table/?lobby=<code>`); the table page shows it as a QR code (the `qrcode` package) above the room's code.
- `src/lib/repository/lobby-repository.ts` is the `GameRepository` over that list. The room's order is the record's order; items that are no event, and second copies, are passed over. A table's name in the record is one per tab, kept in `sessionStorage`, so two tabs of one browser differ and a reload keeps it. Each table keeps a copy of the record in `localStorage` (`teamzd:lobby:<code>:events:v1`) and puts it back into a room that has lost it.
- `src/lib/repository/lobby-loopback.ts` is a stand-in with the same shape that joins the tabs of one browser, for development and scenarios (`?lobbySdk=loopback`, honoured in development and E2E builds only). Scenario 052 uses it; the hosted service is not called by any test.
- Checked by hand against `https://lobby.serializer.ca` on 2026-12-29 with two browsers signed in as guests: a room made and joined by its code, seats taken at both, the battle started at one and advanced at the other, a reload of one table, and both closed and one reopened (its copy put back).

### Local + relay

`createLocalRepository(gameId, actorUid)` plus `attachRelay(repository, relayUrl, gameId)`

This is a compatibility backend for projects that need direct, host-authoritative relay behavior. It is not the preferred choice for a new networked project.

- The table keeps the local backend as the single source of truth and the **only writer**.
- The table connects to a **relay**: a dumb WebSocket server that knows nothing about the game. It forwards JSON between a *host* and any number of *viewers* in the same session, caches the host's last publication for late joiners, and stamps each viewer's messages with the seat it claimed.
- The host publishes the full ordered event stream (or the per-seat view, for private information) whenever it changes. Viewers reduce it locally exactly as the table does.
- A viewer never appends. It sends an **intent** (`{ seat, action, … }`); the host validates it and appends the resulting event. Selection state therefore always lives on the table and the phone can never disagree with it.
- The relay is stateless beyond its cache; restarting it loses nothing because the host republishes on reconnect.
- The template ships a minimal relay (`scripts/relay.ts`, Bun, ~80 lines) for development and E2E, speaking the subset of the **ARViewer session protocol** (`join`, `state`, `action`) that the clients use, so a deployed project points at the hosted ARViewer relay with no server of its own (jaipur and DiscoveryNile do); the protocol is the boundary, so any relay that forwards JSON and stamps seats will do. The whole chapter is [relay.md](relay.md).
- Nothing in the relay path touches Firebase or requires authentication. Session ids are unguessable; that is the security model, matching the physical table.

### Firebase (legacy or project-specific)

Firebase remains available for projects that already use it or have an explicit requirement for Firebase Auth, Firestore security rules, or emulator-based server-authoritative rules. It is not the default for new networked projects.

#### In this project

Firebase keeps the games a Gameroom launches (`?table=<code>&launch=create|join`, [rules.md](rules.md) RQ-70 and RQ-71), because a Gameroom shows the game in a frame on its own site, where Lobby's sign-in page cannot finish (G-32) and Firebase's anonymous sign-in, which has no page, can.

- `src/lib/repository/gameroom.ts` reads the launch; the game is `GR-<code>`.
- `src/lib/repository/firebase-config.ts` names the project: the constant `PROJECT` for the deployed game (the project `team-zombie-defence`), or `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_APP_ID` (with `VITE_FIREBASE_AUTH_DOMAIN`) given to a build. These values are public. Were there neither, a launch would open an ordinary local table.
- `src/lib/repository/firebase-open.ts` loads the SDK on demand (never for a local or a Lobby game), signs in anonymously, and with `VITE_USE_FIREBASE_EMULATORS=true` talks to the emulators (Auth 9254, Firestore 8254).
- `src/lib/repository/firebase-repository.ts` is the `GameRepository`: one document for each event at `games/<gameId>/events/<eventId>`, with the event's fields, `uid` (who Firebase says wrote it) and `createdAt` (the server's time). The record is read from the server before the game is opened, then followed by a listener. Its order is `createdAt`, then id; an event the server has not taken yet is left out until it has.
- `firestore.rules`: anybody signed in may read a game `GR-…` and add an event to it under their own uid with the server's time and only the known fields; nothing is updated or deleted; nothing else is kept. Tested in `tests/rules` against the emulator.
- Publishing the rules to the real project is done by hand (`bunx firebase deploy --only firestore:rules --project team-zombie-defence` after `bunx firebase login`, or pasted into the console's Firestore Rules tab); no CI job has credentials for it.

### Selecting a backend

At load, in order:

1. `?local=1` forces the local backend. `?lobby=<room-code>` forces a Lobby room join. `?firebase=1` forces Firebase explicitly.
2. Otherwise, use the project's configured default (`VITE_DEFAULT_BACKEND`, `lobby` for networked projects and `local` for offline/single-browser projects).
3. If Lobby is selected but unavailable or not approved for persistence, fall back only as configured by the project. Say what happened in the status area.
4. Independently, `?relay=<ws-url>` or `VITE_RELAY_URL` can attach the legacy relay for compatibility. It does not replace Lobby as the preferred network backend.
5. Firebase configuration is opt-in. If selected without configuration, fall back to the configured safe backend and say so in the status area.

`?new=1` abandons the current local game and starts a fresh one; `?gameId=XXXXX` opens that game (or, with `?new=1`, recreates it, which is how E2E pins the room code). `?seed=<n>` pins the seed committed in `game/created`. All three are one-shot: the application removes them from the URL once applied so a reload resumes the same game. This project's `?ai=` (a fresh game with AI players seated and the battle started; `docs/rules.md`, "AI players") is one-shot in the same way.

## Identity, trust, and privacy

- Anonymous uids attribute events; they do not prove identity.
- Every client can technically read the whole stream, including hidden information. The *ordinary* UI never renders another seat's private state. Server-authoritative hidden information is out of scope unless a project's trust requirement changes.
- Two valid-looking concurrent events are ordered canonically; the first valid at its position applies, the later stale one is ignored and surfaced as a diagnostic.
- Events may carry `expectedEventId`, `roundNumber`, and `turnNumber` so a client can explain a conflict promptly.

## Introducing this in slices

Per [architecture.md](architecture.md), none of this lands ahead of a visible need:

| First scenario that… | Introduces |
|---|---|
| shows anything that must survive a reload | envelope, `reduce`, local backend, `window.__TABLETOP__` |
| shows a shuffled or random outcome | seeded PRNG and a seed-carrying event |
| shows two seats | `seatView`, seat rotation |
| opens a phone or second browser | Lobby room adapter, `/hand` route, QR (use the relay only as a compatibility fallback; see [multi-device.md](multi-device.md)) |
| opens a second browser that must write independently of the table | Lobby ordered events (preferred); Firebase/emulator rules tests only for a Firebase-specific project |
| reloads mid-game or disconnects a client | cache, cursor, status area, conflict diagnostics |
