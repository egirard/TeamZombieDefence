// Plays whole battles with scripted players and prints how they end, for setting prices,
// supplies and waves (docs/rules.md, "Balance"). Run it with:
//   nix develop --command bunx vite-node src/lib/game/balance.ts
// A careful seat keeps its general out in front of its headquarters with two sentries, learns
// every kind of defender as it comes on offer (it builds no works, so it pays for none), fills its line there, buys improvements with what is left,
// and sends its general at any zombie that gets to its headquarters. A careless seat leaves its
// general at home and posts sentries only. What each decides is `decide` in src/lib/features/ai/players.ts,
// the same players that can hold a seat at the table.
import { createReducer } from '$lib/game/reduce';
import { eventId, REDUCER_VERSION, SCHEMA_VERSION, type GameEvent, type GameEventType } from '$lib/game/events';
import type { GameState } from '$lib/game/state';
import { decide, THINK_TICKS } from '$features/ai/players';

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
  // Each seat thinks at the start and then every ten ticks, in turn, each seeing what the seats before it did.
  const model = careful ? 'careful' : 'careless';
  const think = () => {
    for (const seat of seats) {
      if (state.phase !== 'playing') break;
      for (const command of decide(state, seat, model)) add(command.type, command.payload);
    }
  };
  think();
  for (let tick = THINK_TICKS; tick <= LIMIT && state.phase === 'playing'; tick += THINK_TICKS) {
    add('time/advanced', { tick });
    think();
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
