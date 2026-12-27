// Plays whole battles with scripted players and prints how they end, for setting prices,
// supplies and waves (docs/rules.md, "Balance"). Run it with:
//   nix develop --command bunx vite-node src/lib/game/balance.ts
// A careful seat keeps its general out in front of its headquarters with two sentries, learns
// every kind of defender as it comes on offer (it builds no works, so it pays for none), fills its line there, buys improvements with what is left,
// and sends its general at any zombie that gets to its headquarters. A careless seat leaves its
// general at home and posts sentries only.
import { createReducer } from '$lib/game/reduce';
import { eventId, REDUCER_VERSION, SCHEMA_VERSION, type GameEvent, type GameEventType } from '$lib/game/events';
import type { DefenderKind, GameState } from '$lib/game/state';
import { COST, recruitBlocked } from '$features/defenders/rules';
import { HOLE } from '$features/map/world';
import { IMPROVEMENTS, improvementBlocked, KINDS, knows, researchBlocked } from '$features/research/rules';

const isWork = (kind: string) => kind === 'ditcher' || kind === 'waller';
const SEATS = ['bottom-1', 'top-1', 'left-1', 'right-1'];
const LIMIT = 9000;

export function play(seed: number, players: number, careful: boolean) {
  let seq = 0;
  const events: GameEvent[] = [];
  const reduce = createReducer();
  let state: GameState = reduce(events);
  const add = (type: GameEventType, payload: Record<string, unknown>) => {
    seq += 1;
    events.push({ id: eventId('bot', seq), type, payload, actorUid: 'bot', clientSeq: seq, createdAtMillis: seq, schemaVersion: SCHEMA_VERSION, reducerVersion: REDUCER_VERSION });
    state = reduce(events);
  };
  add('game/created', { gameId: 'BOTS', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed });
  const seats = SEATS.slice(0, players);
  for (const seat of seats) add('seat/taken', { seat, uid: `bot:${seat}` });
  add('game/started', { seat: seats[0], tick: 0 });
  // A careful seat's post: out towards the hole, 230 units in front of its headquarters.
  const posts = new Map<string, { x: number; y: number }>(state.hqs.map((hq) => {
    const d = Math.hypot(HOLE.x - hq.x, HOLE.y - hq.y);
    return [hq.seat as string, { x: Math.round(hq.x + ((HOLE.x - hq.x) / d) * 230), y: Math.round(hq.y + ((HOLE.y - hq.y) / d) * 230) }] as const;
  }));
  if (careful) for (const [seat, post] of posts) add('general/ordered', { seat, ...post, tick: 0 });
  for (let tick = 10; tick <= LIMIT && state.phase === 'playing'; tick += 10) {
    add('time/advanced', { tick });
    for (const seat of seats) {
      if (state.phase !== 'playing') break;
      const mine = state.defenders.filter((d) => d.seat === seat);
      const count = (kind: DefenderKind) => mine.filter((d) => d.kind === kind).length;
      // A careful seat first keeps two sentries out, then learns what is on offer, then fills its line, then improves it.
      const post = (wanted: DefenderKind[]) => {
        const have = { trooper: 0, sentry: 0, archer: 0, netter: 0, flamer: 0, ditcher: 0, waller: 0 };
        const next = wanted.find((k) => knows(state, seat, k) && ++have[k] > count(k));
        if (next && recruitBlocked(state, seat, next) === null) add('defender/recruited', { seat, kind: next, tick });
        return next !== undefined;
      };
      if (!careful) {
        post(['sentry', 'sentry', 'sentry', 'sentry']);
        continue;
      }
      // It sends its general at a zombie that has got to its headquarters, and back to the post afterwards; it recruits only at the post.
      const hq = state.hqs.find((h) => h.seat === seat)!;
      const general = state.generals.find((g) => g.seat === seat)!;
      const home = posts.get(seat)!;
      const raider = state.zombies.find((z) => Math.hypot(z.x - hq.x, z.y - hq.y) < 150);
      const to = raider ? { x: Math.round(raider.x), y: Math.round(raider.y) } : home;
      if (general.outUntil === 0 && (general.tx !== to.x || general.ty !== to.y)) add('general/ordered', { seat, ...to, tick });
      if (general.x !== home.x || general.y !== home.y) continue;
      if (post(['sentry', 'sentry'])) continue;
      // It builds no works, so it learns none.
      const kind = KINDS.find((k) => !isWork(k) && researchBlocked(state, seat, k) === null);
      if (kind) {
        add('kind/learned', { seat, kind, tick });
        continue;
      }
      if (post(['sentry', 'archer', 'sentry', 'archer', 'netter', 'flamer', 'archer', 'sentry'])) continue;
      const better = IMPROVEMENTS.find((i) => !isWork(i.kind) && improvementBlocked(state, seat, i) === null && (state.purses[seat] ?? 0) >= i.cost + COST.sentry);
      if (better) add('improvement/bought', { seat, improvement: better.id, tick });
    }
  }
  return { phase: state.phase, tick: state.tick, wave: state.wave, defeated: state.defeated, left: state.zombies.length, purse: Math.round(Object.values(state.purses).reduce((a, b) => a + b, 0) / players), rejected: state.diagnostics.length, hq: Math.min(...state.hqs.map((h) => h.health)) };
}

// Run as a script (not under the unit tests), it plays ten seeds at each size of table and prints a line for each kind of player.
if (!process.env.VITEST) {
  const seeds = [1234, 7, 42, 99, 2024, 31337, 5, 11, 77, 404];
  for (const players of [1, 2, 4]) {
    for (const careful of [false, true]) {
      const results = seeds.map((seed) => play(seed, players, careful));
      const tally = (phase: string) => results.filter((r) => r.phase === phase).length;
      const mean = (f: (r: (typeof results)[number]) => number) => Math.round(results.reduce((a, r) => a + f(r), 0) / results.length);
      console.log(`${players} ${careful ? 'careful ' : 'careless'}: won ${tally('won')} lost ${tally('lost')} unfinished ${tally('playing')} of ${seeds.length} | wave ${mean((r) => r.wave)} tick ${mean((r) => r.tick)} defeated ${mean((r) => r.defeated)} left ${mean((r) => r.left)} purse ${mean((r) => r.purse)} weakest hq ${mean((r) => r.hq)} rejected ${mean((r) => r.rejected)}`);
    }
  }
}
