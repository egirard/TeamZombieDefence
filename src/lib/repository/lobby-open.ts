// Opens the Lobby room of a shared game: loads Lobby's own client, signs this table in, creates or joins the room, and hands back the
// room's ordered list of events. The hosted service at lobby.serializer.ca needs no server of this project's.
import { base } from '$app/paths';
import { isDebugBuild } from '$lib/game/debug';
import type { SharedStream } from './lobby-repository';

/** The part of Lobby's client this project uses (its `LobbyClient`; see docs/GAME_AUTHOR_GUIDE.md in the Lobby repository). */
export interface LobbyNodeLike {
  get(): unknown;
  on(changed: () => void): () => void;
  push(item: unknown): Promise<unknown> | unknown;
}
export interface LobbyRoomLike {
  defineState(defaults: { events: unknown[] }): { ready?: Promise<unknown>; events: LobbyNodeLike; ordered: { events: LobbyNodeLike } };
  reconnect?(): Promise<void>;
  leave?(): Promise<void>;
}
export interface LobbyClientLike {
  handleRedirectCallback(): Promise<unknown>;
  restoreSession(): Promise<unknown>;
  startRedirectAuth(options: { scopes: string[] }): Promise<unknown>;
  createRoom(options: { name: string; visibility: 'private'; code?: string }): Promise<{ code: string | null }>;
  joinRoom(options: { code: string }): Promise<LobbyRoomLike>;
}
export interface LobbySdk {
  LobbyClient: new (config: { serverUrl: string; baseUrl: string; persistSession: boolean }) => LobbyClientLike;
}

export const LOBBY_URL = ((import.meta.env.VITE_LOBBY_URL as string | undefined) ?? 'https://lobby.serializer.ca').replace(/\/$/, '');

/** `?lobby=new` asks for a new room; `?lobby=<code>` for the room with that code. Anything else is no shared game. */
export function lobbyAsked(search: string): string | null {
  const raw = new URLSearchParams(search).get('lobby')?.trim();
  if (!raw) return null;
  return raw.toLowerCase() === 'new' ? 'new' : /^[A-Za-z0-9-]{3,32}$/.test(raw) ? raw.toUpperCase() : null;
}

/** The address another table opens to join the room: the table's own page with the room's code and nothing else. */
export function joinAddress(origin: string, basePath: string, code: string): string {
  return `${origin}${basePath}/table/?lobby=${encodeURIComponent(code)}`;
}

/**
 * A launch by a Gameroom (github.com/anicolao/gameroom): it opens the game for every member of its room with the same `table` code,
 * `launch=create` for the one who starts the game and `launch=join` for the others, and each member's `name`.
 */
export interface GameroomLaunch {
  table: string;
  launch: 'create' | 'join';
  name: string | null;
}
export function gameroomAsked(search: string): GameroomLaunch | null {
  const query = new URLSearchParams(search);
  const table = query.get('table')?.trim() ?? '';
  const launch = query.get('launch');
  if (!/^[A-Za-z0-9]{4,24}$/.test(table) || (launch !== 'create' && launch !== 'join')) return null;
  return { table: table.toUpperCase(), launch, name: query.get('name')?.trim() || null };
}
/** The Lobby room of a Gameroom's table: one room for one table code, whoever asks and however often, apart from the rooms tables make for themselves. */
export const gameroomRoom = (table: string) => `GR-${table}`;

/**
 * The room with a code both sides already know. Whoever comes first makes it and the rest join it: a member told to join may be there
 * before the one told to create, and the one told to create comes back to the same address at every reload.
 */
async function roomNamed(client: LobbyClientLike, code: string, first: 'create' | 'join'): Promise<LobbyRoomLike> {
  const make = () => client.createRoom({ name: 'Team Zombie Defence', visibility: 'private', code }).catch(() => null);
  if (first === 'create') {
    await make();
    return client.joinRoom({ code });
  }
  try {
    return await client.joinRoom({ code });
  } catch {
    await make();
    return client.joinRoom({ code });
  }
}

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Lobby's client could not be loaded from ${src}`));
    document.head.append(script);
  });
}

/** Lobby's client: the hosted one, or in a development or test build with `?lobbySdk=loopback`, a stand-in that joins tabs of this browser. */
async function sdk(search: string): Promise<LobbySdk> {
  if (isDebugBuild && new URLSearchParams(search).get('lobbySdk') === 'loopback') return (await import('./lobby-loopback')).loopback;
  const loaded = (globalThis as { lobby?: LobbySdk }).lobby;
  if (loaded) return loaded;
  await loadScript(`${LOBBY_URL}/lobby.min.js`);
  const lobby = (globalThis as { lobby?: LobbySdk }).lobby;
  if (!lobby) throw new Error("Lobby's client loaded without a LobbyClient");
  return lobby;
}

/**
 * Joins the room asked for in the address and returns its code and its list of events, ready to read. A table that is not signed in to
 * Lobby is sent there to sign in (or carry on as a guest) and comes back to the same address; the promise then never settles, since
 * the page is leaving. With `?lobby=new` a room is made first and the address is changed to its code, so that a reload, or the address
 * given to another table, opens the same room. A table launched by a Gameroom opens the room of the Gameroom's table code, and only the
 * member told to create may lay a game in it (`lays`): the others wait for that game.
 */
export async function openLobby(search: string): Promise<{ code: string; stream: SharedStream; lays: boolean }> {
  const launch = lobbyAsked(search) ? null : gameroomAsked(search);
  const asked = launch ? gameroomRoom(launch.table) : lobbyAsked(search);
  if (!asked) throw new Error('no Lobby room was asked for');
  const { LobbyClient } = await sdk(search);
  const client = new LobbyClient({ serverUrl: LOBBY_URL, baseUrl: `${location.origin}${base}`, persistSession: true });
  const signedIn = (await client.handleRedirectCallback()) || (await client.restoreSession());
  if (!signedIn) {
    await client.startRedirectAuth({ scopes: ['profile', 'rooms'] });
    return new Promise(() => {});
  }
  let code = asked;
  if (asked === 'new') {
    const made = await client.createRoom({ name: 'Team Zombie Defence', visibility: 'private' });
    if (!made.code) throw new Error('Lobby made a room without a code');
    code = made.code;
    const query = new URLSearchParams(location.search);
    query.set('lobby', code);
    history.replaceState(history.state, '', `${location.pathname}?${query}`);
  }
  const room = launch ? await roomNamed(client, code, launch.launch) : await client.joinRoom({ code });
  const state = room.defineState({ events: [] });
  await state.ready;
  return {
    code,
    lays: launch?.launch !== 'join',
    stream: {
      read: () => state.events.get(),
      watch: (changed) => state.events.on(() => changed()),
      push: (item) => state.ordered.events.push(item),
      reconnect: room.reconnect ? () => room.reconnect!() : undefined,
      leave: room.leave ? () => room.leave!() : undefined
    }
  };
}
