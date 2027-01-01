import { beforeEach, describe, expect, it } from 'vitest';
import type { GameEvent } from '$lib/game/events';
import { play } from '$lib/game/balance';
import { createReducer, reduce } from '$lib/game/reduce';
import { created, event, resetSequence } from '$lib/game/test-fixtures';
import { postOf } from './players';
import { thoughts } from './thinking';

beforeEach(resetSequence);

type Sitter = [seat: string, ai?: 'careless' | 'careful'];
const table = (sitters: Sitter[], options: Record<string, unknown> = {}) => [
  created('ABCDE', { bottom: 1, top: 1, left: 1, right: 1 }, options),
  ...sitters.map(([seat, ai]) => event('seat/taken', { seat, uid: `${ai ? 'ai' : 'table'}:${seat}`, ...(ai ? { ai } : {}) })),
  event('game/started', { seat: sitters[0][0], tick: 0 })
];
/** Plays as the table does: every `step` ticks it appends what the AI seats have decided on the way, then records the clock. */
function run(events: GameEvent[], until: number, step: number) {
  const reducer = createReducer();
  let state = reducer(events);
  const add = (e: GameEvent) => {
    events.push(e);
    state = reducer(events);
  };
  const think = (upTo: number) => thoughts(state, upTo).forEach((c) => add(event(c.type, c.payload)));
  think(0);
  for (let tick = step; tick <= until && state.phase === 'playing'; tick += step) {
    think(tick);
    add(event('time/advanced', { tick }));
  }
  return state;
}

describe('thoughts', () => {
  it('are none at a table without AI players', () => {
    const s = reduce(table([['bottom-1'], ['top-1']]));
    expect(thoughts(s, 0)).toEqual([]);
    expect(thoughts(s, 500)).toEqual([]);
  });
  it('begin at tick 0, where each careful AI sends its general out, and are not had twice', () => {
    const events = table([['bottom-1', 'careful'], ['top-1', 'careful']]);
    const s = reduce(events);
    const first = thoughts(s, 0);
    expect(first).toEqual([
      { type: 'general/ordered', payload: { seat: 'bottom-1', ...postOf(s.hqs[0]), tick: 0 } },
      { type: 'general/ordered', payload: { seat: 'top-1', ...postOf(s.hqs[1]), tick: 0 } }
    ]);
    // Asked again of the same record they are the same; once appended, there is nothing left to say at tick 0.
    expect(thoughts(s, 0)).toEqual(first);
    const after = reduce([...events, ...first.map((c) => event(c.type, c.payload))]);
    expect(thoughts(after, 0)).toEqual([]);
    expect(thoughts(after, 9)).toEqual([]);
    // Nor after only the first of them was appended: the seat that has not acted yet still does.
    const half = reduce([...events, event(first[0].type, first[0].payload)]);
    expect(thoughts(half, 0)).toEqual([first[1]]);
  });
  it('are had at every tenth tick after the recorded one, in order, each stamped with its tick', () => {
    const s = reduce(table([['bottom-1', 'careless']], { purse: 100 }));
    expect(thoughts(s, 9)).toEqual([]);
    expect(thoughts(s, 45).map((c) => [c.type, c.payload.tick])).toEqual([10, 20, 30, 40].map((tick) => ['defender/recruited', tick]));
    // A record that stands at a thinking tick has had that thought: the next is ten ticks on.
    const at20 = reduce([...table([['bottom-1', 'careless']], { purse: 100 }), event('time/advanced', { tick: 20 })]);
    expect(thoughts(at20, 20)).toEqual([]);
    expect(thoughts(at20, 29)).toEqual([]);
    expect(thoughts(at20, 30).map((c) => c.payload.tick)).toEqual([30]);
    const at25 = reduce([...table([['bottom-1', 'careless']], { purse: 100 }), event('time/advanced', { tick: 25 })]);
    expect(thoughts(at25, 30).map((c) => c.payload.tick)).toEqual([30]);
  });
  it('let each seat see what the seats before it did, and leave a seat a person holds alone', () => {
    const s = reduce(table([['bottom-1'], ['right-1', 'careless'], ['top-1', 'careless']], { purse: 100 }));
    const commands = thoughts(s, 20);
    expect(commands.map((c) => [c.payload.seat, c.payload.tick])).toEqual([['right-1', 10], ['top-1', 10], ['right-1', 20], ['top-1', 20]]);
    const after = reduce([...table([['bottom-1'], ['right-1', 'careless'], ['top-1', 'careless']], { purse: 100 }), ...commands.map((c) => event(c.type, c.payload))]);
    expect(after.diagnostics).toEqual([]);
    expect(after.defenders.map((d) => d.seat)).toEqual(['right-1', 'top-1', 'right-1', 'top-1']);
  });
  it('are none while the battle is paused, and none once it is over', () => {
    const events = [...table([['bottom-1', 'careless']], { purse: 100 }), event('game/paused', { seat: 'bottom-1', tick: 15 })];
    expect(thoughts(reduce(events), 500)).toEqual([]);
    const resumed = reduce([...events, event('game/resumed', { seat: 'bottom-1', tick: 15 })]);
    expect(thoughts(resumed, 20).map((c) => c.payload.tick)).toEqual([20]);
    const over = reduce([...events, event('game/abandoned', { seat: 'bottom-1', tick: 15 })]);
    expect(thoughts(over, 500)).toEqual([]);
  });
  it('stop where the battle ends on the way', () => {
    // Alone and careless in a one-wave battle with hunger, the seat is overrun: nothing is decided after the tick it is lost on.
    const lost = run(table([['bottom-1', 'careless']], { hunger: undefined, waves: 1, purse: 0 }), 3000, 3000);
    expect(lost.phase).toBe('lost');
    expect(lost.diagnostics).toEqual([]);
  });
  it('give the same battle whether the clock is recorded every tick they think on or in jumps past several', () => {
    const sitters: Sitter[] = [['bottom-1', 'careful'], ['right-1', 'careless'], ['top-1', 'careful'], ['left-1']];
    const options = { research: undefined, hunger: undefined };
    const stepped = run(table(sitters, options), 700, 10);
    resetSequence();
    const jumped = run(table(sitters, options), 700, 35);
    resetSequence();
    const once = run(table(sitters, options), 700, 700);
    expect(stepped.diagnostics).toEqual([]);
    expect(stepped.defenders.length).toBeGreaterThan(4);
    expect(jumped).toEqual(stepped);
    expect(once).toEqual(stepped);
  });
  it('play the battle the scripted players of the balance play: a lone careful seat on seed 7, won', () => {
    const events = [event('game/created', { gameId: 'ABCDE', seats: { bottom: 1, top: 1, left: 1, right: 1 }, seed: 7 }), event('seat/taken', { seat: 'bottom-1', uid: 'ai:bottom-1', ai: 'careful' }), event('game/started', { seat: 'bottom-1', tick: 0 })];
    const s = run(events, 9000, 50);
    const scripted = play(7, 1, true);
    expect({ phase: s.phase, tick: s.tick, wave: s.wave, defeated: s.defeated, left: s.zombies.length, rejected: s.diagnostics.length, hq: Math.min(...s.hqs.map((h) => h.health)) }).toEqual({ phase: scripted.phase, tick: scripted.tick, wave: scripted.wave, defeated: scripted.defeated, left: scripted.left, rejected: 0, hq: scripted.hq });
    expect(s).toMatchObject({ phase: 'won', wave: 9 });
    // Two whole battles of nine levels: a few seconds by themselves, and more than the usual five when the other test files run beside it.
  }, 20_000);
});
