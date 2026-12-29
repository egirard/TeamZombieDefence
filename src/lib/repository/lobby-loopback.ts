// A stand-in for Lobby's client, for development and scenarios only (`?lobbySdk=loopback`): rooms that join the tabs of one browser,
// with no network. It has the shape of the part of Lobby's client this project uses, so the same code opens either. The room's ordered
// list is kept in localStorage, appended to under a lock so that two tabs cannot write at once, and announced on a BroadcastChannel.
import type { LobbyClientLike, LobbyNodeLike, LobbyRoomLike, LobbySdk } from './lobby-open';

const ROOMS = 'teamzd:loopback:rooms';
const listKey = (code: string) => `teamzd:loopback:${code}:events`;
const readJson = <T>(key: string, empty: T): T => {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? empty;
  } catch {
    return empty;
  }
};

class LoopbackRoom implements LobbyRoomLike {
  private channel: BroadcastChannel;
  private listeners = new Set<() => void>();
  constructor(private code: string) {
    this.channel = new BroadcastChannel(`teamzd-loopback-${code}`);
    this.channel.onmessage = () => this.listeners.forEach((changed) => changed());
  }
  defineState() {
    const node: LobbyNodeLike = {
      get: () => readJson<unknown[]>(listKey(this.code), []),
      on: (changed) => {
        this.listeners.add(changed);
        return () => this.listeners.delete(changed);
      },
      push: (item) =>
        navigator.locks.request(`teamzd-loopback-${this.code}`, () => {
          localStorage.setItem(listKey(this.code), JSON.stringify([...readJson<unknown[]>(listKey(this.code), []), item]));
          this.channel.postMessage('changed');
          this.listeners.forEach((changed) => changed());
        })
    };
    return { ready: Promise.resolve(), events: node, ordered: { events: node } };
  }
  async leave() {
    this.channel.close();
  }
}

class LoopbackClient implements LobbyClientLike {
  async handleRedirectCallback() {
    return null;
  }
  async restoreSession() {
    return { user: { alias: 'loopback' } };
  }
  async startRedirectAuth() {}
  async createRoom(options?: { code?: string }) {
    const rooms = readJson<string[]>(ROOMS, []);
    if (options?.code) {
      // A code the maker chose: refused when the room is there already, as the hosted service refuses it.
      if (rooms.includes(options.code)) throw new Error('Room code already exists for this base_url');
      localStorage.setItem(ROOMS, JSON.stringify([...rooms, options.code]));
      return { code: options.code };
    }
    // Codes are given out in order (LOOPAA, LOOPAB, …) so that a scenario knows the one it will be shown.
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let n = rooms.length;
    let code: string;
    do {
      code = `LOOP${letters[Math.floor(n / 26) % 26]}${letters[n % 26]}`;
      n += 1;
    } while (rooms.includes(code));
    localStorage.setItem(ROOMS, JSON.stringify([...rooms, code]));
    return { code };
  }
  async joinRoom({ code }: { code: string }) {
    const rooms = readJson<string[]>(ROOMS, []);
    // A Gameroom's room is there only once somebody has made it, as at the hosted service.
    if (code.startsWith('GR-') && !rooms.includes(code)) throw new Error('Room not found');
    // Otherwise a scenario names its own room: joining one nobody made makes it.
    if (!rooms.includes(code)) localStorage.setItem(ROOMS, JSON.stringify([...rooms, code]));
    return new LoopbackRoom(code);
  }
}

export const loopback: LobbySdk = { LobbyClient: LoopbackClient };
