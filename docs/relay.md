# Direct Play Through the Relay

How phones, second screens and spectators join a table **without a database**: the table stays the only writer, every other device is a viewer that reduces the same event stream, and a dumb WebSocket relay carries JSON between them. This is the "Local + relay" backend of [state-and-persistence.md](state-and-persistence.md) spelled out, as DiscoveryNile built and deployed it in October 2026 (its `src/lib/repository/relay.ts` and `scripts/relay.ts`; scenario 002 proves it).

Firebase is for games that need several **independent writers** (remote players who append events themselves). A table with phones on the same network, a wall mirror, a laptop for the player who cannot reach the screen: none of these write, so none of them need a database.

## The shape

```
                 state (the whole event stream + geometry)
   table  ───────────────────────────────────────▶  relay  ──▶  phone (seat bottom-1)
   (local backend,                                   │       ──▶  phone (seat top-1)
    the only writer)  ◀──────────────────────────────┘       ──▶  wall screen (viewer, no seat)
                 action (an intent, stamped with the seat by the relay)
```

- The **table** opens the local repository as usual (events in `localStorage`), and attaches the relay: it joins a session as the `table` and publishes the full ordered stream whenever it changes.
- A **viewer** joins the same session with the seat it claims, receives the cached stream at once and every later one, reduces it locally with the same `reduce()`, and renders `seatView` (a phone) or `tableView` (a mirror).
- A viewer never appends. It sends an **intent** (`{ action, … }`); the relay stamps it with the viewer's seat; the table validates it and appends the resulting event. Selection state therefore lives on the table, and a phone can never disagree with it.
- The relay keeps nothing but the last publication per session. Restarting it loses nothing: the table republishes on reconnect.

## The protocol

The template's relay speaks the subset of the **ARViewer session protocol** (github.com/egirard/ARViewer, `server/server.js`) that the clients use, so the hosted relay at `wss://arviewer-relay.onrender.com/ws` serves a deployed table with no server of the project's own. Any relay that forwards JSON and stamps seats will do; the protocol is the boundary.

| Message | From | Meaning |
|---|---|---|
| `{ type: 'join', session, role: 'table' \| 'viewer', seat? }` | either | join a session (a room code, at most 32 characters); a viewer names the seat it holds |
| `{ type: 'joined', role, viewers, viewerId?, seat?, tableConnected }` | relay | the join is in; a viewer learns its id and whether the table is there |
| `{ type: 'state', state }` | table | a publication; the relay caches it and forwards it to every viewer, and sends the cache to each later joiner |
| `{ type: 'action', action, … }` | viewer | an intent; the relay forwards it to the table as `{ …, viewerId, seat }`, the seat being the one the viewer joined with, never one it claims in the message |
| `{ type: 'host', connected }` | relay | to viewers: the table joined or left |
| `{ type: 'peers', viewers }` | relay | to the table: how many viewers are attached |

A second `table` joining a session replaces the first (its socket is closed). A session is forgotten once the table and every viewer have left.

What `state` carries is the project's choice: DiscoveryNile publishes `{ events, geometry }`, the whole event stream (its rules have no hidden information) and the table's physical geometry for an AR viewer. A game with private hands publishes per-seat views instead, or the stream plus a key the phone's seat can use; the relay does not care.

## The table side

```typescript
import { connectRelay, relayUrlFromEnvironment } from '$lib/repository/relay';

const relay = connectRelay(relayUrl, gameId, 'host', {
  onIntent: (intent) => dispatch(intent),      // validate, then repository.append(...)
  onStatus: (status) => (relayStatus = status) // 'offline' | 'syncing' | 'synced'
});
repository.subscribe((events) => relay.publish(events, geometry)); // every change, in full
```

- `relayUrlFromEnvironment()` reads `?relay=<ws-url>` from the page's query, else `VITE_RELAY_URL`. Without a relay URL the table shows no QR codes: phones have nothing to join.
- `publish` keeps the last publication and resends it when the socket reconnects, so a relay restart or a dropped Wi-Fi link needs nothing from the game.
- Intents are **stamped by the relay** with the seat the viewer joined with. The table still validates every intent against the state (is it that seat's turn, is the seat taken by this viewer) before appending; the stamp only makes impersonation impossible, not mistakes.
- The QR code on each empty rail encodes `${origin}${base}/hand?session=<room code>&seat=<seat id>`; the hand page joins with that seat ([multi-device.md](multi-device.md)).

## The phone side

The hand page (`src/routes/hand/+page.svelte`) keeps its own socket, since it only listens and sends intents:

```typescript
ws.onopen = () => ws.send(JSON.stringify({ type: 'join', session, role: 'viewer', seat }));
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.type === 'state' && m.state?.events) state = reduce(m.state.events); // the same reducer as the table
  if (m.type === 'host') hostConnected = m.connected;
};
ws.send(JSON.stringify({ type: 'action', action: 'seat/take', uid, name })); // the relay adds the seat; the table appends seat/taken
```

`connectRelay(url, session, 'viewer', { seat, onEvents })` does the same with reconnection, for a mirror or a spectator page that wants the handle. The phone renders `seatView(state, seat)` and nothing else. Its connection status is shown in a `[role="status"][data-status]` element so scenarios can wait for `synced`.

## Running it

| Where | Relay | How |
|---|---|---|
| Development | `bun run relay` on port 3001 (`scripts/relay.ts`, Bun, about 80 lines, `GET /health` for readiness) | `VITE_RELAY_URL=ws://127.0.0.1:3001 bun run dev`, or put the default in the `dev` script |
| E2E | the same script, started by Playwright's `webServer` array beside `vite preview` | `build:e2e` bakes `VITE_RELAY_URL=ws://127.0.0.1:3001` into the build |
| Deployed | the hosted ARViewer relay | the deploy job builds with `VITE_RELAY_URL=wss://arviewer-relay.onrender.com/ws`; the static site on GitHub Pages needs no server |

A phone on the same network as a development table reaches the relay through the machine's LAN address: bind the dev server and the relay to `0.0.0.0` for that, or use the hosted relay with the dev build.

## Pitfalls met in the field

- **A relay left running occupies port 3001** and the E2E suite fails at once ("port already used"): `strictPort` is deliberate. Stop the development relay before running scenarios or the commit hooks, and start it again afterwards.
- **Never restart the relay while a commit or push hook is running its scenarios.** The hook started its own relay on 3001; killing "the relay" kills the hook's.
- **`pkill -f "relay.ts"` kills the shell that ran it** when that shell's own command line contains the pattern (a coding agent's `bash -c "… pkill -f relay.ts …"` does). Write the pattern so it does not match itself: `pkill -f "rela[y].ts"`.
- **The relay is not a store.** Two tables publishing to one session fight; a session code is the only identity. Session codes are unguessable room codes; that is the whole security model, matching the physical table.
- **Publish the whole stream, not deltas.** A viewer that joins late, reloads, or misses a message still reconstructs the game from the cached publication; deltas would need the relay to keep history.

## What still needs Firebase

A browser that must **append events independently of the table**: a remote player, two tables sharing one game, a table that must survive the browser's `localStorage` being cleared. Then the Firebase backend of [state-and-persistence.md](state-and-persistence.md) applies, and the relay can still carry phones for the local players.
