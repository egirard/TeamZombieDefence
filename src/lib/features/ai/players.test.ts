import { beforeEach, describe, expect, it } from 'vitest';
import { reduceOne } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import type { GameState } from '$lib/game/state';
import { battle, event, resetSequence } from '$lib/game/test-fixtures';
import { decide, parseAi, postOf, type Command } from './players';

beforeEach(resetSequence);

const apply = (state: GameState, commands: Command[]) => commands.reduce((s, c) => reduceOne(s, event(c.type, c.payload)), state);
/** Lets the seat think every ten ticks up to `until`, doing what it decides. */
function playTo(state: GameState, seat: string, model: 'careless' | 'careful', until: number) {
  let s = apply(state, decide(state, seat, model));
  for (let tick = s.tick + 10; tick <= until; tick += 10) {
    s = advanceTo(s, tick);
    s = apply(s, decide(s, seat, model));
  }
  return s;
}

describe('the careless AI player', () => {
  it('does nothing at the start, then recruits a sentry where its general stands, at home', () => {
    const start = battle();
    expect(decide(start, 'bottom-1', 'careless')).toEqual([]);
    const s = advanceTo(start, 10);
    expect(decide(s, 'bottom-1', 'careless')).toEqual([{ type: 'defender/recruited', payload: { seat: 'bottom-1', kind: 'sentry', tick: 10 } }]);
    const general = s.generals[0];
    expect([general.x, general.y]).toEqual([start.generals[0].x, start.generals[0].y]);
  });
  it('recruits when it has the coins, up to four sentries, and never moves its general', () => {
    const rich = playTo(battle(1234, ['bottom-1'], { purse: 100 }), 'bottom-1', 'careless', 100);
    expect(rich.defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry', 'sentry', 'sentry']);
    expect(rich.diagnostics).toEqual([]);
    expect(decide(rich, 'bottom-1', 'careless')).toEqual([]);
    expect(rich.generals[0]).toMatchObject({ tx: rich.generals[0].x, ty: rich.generals[0].y });
    // With the usual purse of 10 it can pay for two at the flat price of 5, and waits for more.
    const poor = playTo(battle(1234, ['bottom-1'], { prices: 'flat' }), 'bottom-1', 'careless', 50);
    expect(poor.defenders).toHaveLength(2);
    expect(decide(poor, 'bottom-1', 'careless')).toEqual([]);
  });
});

describe('the careful AI player', () => {
  it('sends its general to a post 230 units in front of its headquarters at the start, once', () => {
    const start = battle();
    const post = postOf(start.hqs[0]);
    expect(Math.round(Math.hypot(post.x - start.hqs[0].x, post.y - start.hqs[0].y))).toBe(230);
    const first = decide(start, 'bottom-1', 'careful');
    expect(first).toEqual([{ type: 'general/ordered', payload: { seat: 'bottom-1', ...post, tick: 0 } }]);
    // Ordered, it has nothing more to say until the general is there.
    const ordered = apply(start, first);
    expect(decide(ordered, 'bottom-1', 'careful')).toEqual([]);
    expect(decide(advanceTo(ordered, 10), 'bottom-1', 'careful')).toEqual([]);
  });
  it('recruits only at its post: two sentries first', () => {
    const start = battle(1234, ['bottom-1'], { purse: 100 });
    const post = postOf(start.hqs[0]);
    const s = playTo(start, 'bottom-1', 'careful', 200);
    expect(s.generals[0]).toMatchObject(post);
    expect(s.defenders.slice(0, 2).map((d) => [d.kind, d.px, d.py])).toEqual([['sentry', post.x, post.y], ['sentry', post.x, post.y]]);
    expect(s.diagnostics).toEqual([]);
  });
  it('then fills a line of eight with the kinds it knows', () => {
    const s = playTo(battle(1234, ['bottom-1'], { purse: 500, prices: 'flat' }), 'bottom-1', 'careful', 300);
    expect(s.defenders.map((d) => d.kind).sort()).toEqual(['archer', 'archer', 'archer', 'flamer', 'netter', 'sentry', 'sentry', 'sentry']);
    expect(s.diagnostics).toEqual([]);
  });
  it('learns a kind that is on offer before it fills its line, and never a builder', () => {
    // With research, the second wave brings the archer on offer.
    const start = battle(1234, ['bottom-1'], { research: undefined, purse: 500, from: undefined, firstWave: 2 });
    const s = playTo(start, 'bottom-1', 'careful', 300);
    expect(s.diagnostics).toEqual([]);
    expect(s.defenders.some((d) => d.kind === 'archer')).toBe(true);
    expect(s.defenders.some((d) => d.kind === 'ditcher' || d.kind === 'waller')).toBe(false);
  });
  it('sends its general at a zombie within 150 units of its headquarters, and back to the post when it is gone', () => {
    const start = battle();
    const post = postOf(start.hqs[0]);
    const posted = playTo(start, 'bottom-1', 'careful', 150);
    const hq = posted.hqs[0];
    const zombie = { ...advanceTo(battle(), 30).zombies[0], id: 'z-raider', x: hq.x + 40.4, y: hq.y - 90.6 };
    const raided = { ...posted, zombies: [zombie] };
    const order = decide(raided, 'bottom-1', 'careful')[0];
    expect(order).toEqual({ type: 'general/ordered', payload: { seat: 'bottom-1', x: Math.round(zombie.x), y: Math.round(zombie.y), tick: 150 } });
    const away = { ...apply(raided, [order]), zombies: [] };
    expect(decide(away, 'bottom-1', 'careful')).toEqual([{ type: 'general/ordered', payload: { seat: 'bottom-1', ...post, tick: 150 } }]);
  });
});

describe('an AI player', () => {
  it('decides nothing while the battle is paused, before it starts, or for a seat nobody holds', () => {
    const start = battle();
    expect(decide({ ...start, paused: true }, 'bottom-1', 'careful')).toEqual([]);
    expect(decide({ ...start, phase: 'lobby' }, 'bottom-1', 'careful')).toEqual([]);
    expect(decide({ ...start, phase: 'won' }, 'bottom-1', 'careless')).toEqual([]);
    expect(decide(advanceTo(start, 10), 'top-1', 'careless')).toEqual([]);
  });
});

describe('parseAi', () => {
  const four = ['bottom-1', 'right-1', 'top-1', 'left-1'];
  it('seats one word at every seat', () => {
    expect(parseAi('careful', four)).toEqual(['careful', 'careful', 'careful', 'careful']);
    expect(parseAi('careless', [...four, 'bottom-2', 'top-2'])).toEqual(Array(6).fill('careless'));
    expect(parseAi(' Careful ', four)).toEqual(['careful', 'careful', 'careful', 'careful']);
  });
  it('seats a list in the order of the seats, leaving the rest, and any empty place, for people', () => {
    expect(parseAi('careful,careless,careful,careless', four)).toEqual(['careful', 'careless', 'careful', 'careless']);
    expect(parseAi('careful,careless', four)).toEqual(['careful', 'careless', null, null]);
    expect(parseAi(',careless,,careful', four)).toEqual([null, 'careless', null, 'careful']);
    expect(parseAi('careful,', four)).toEqual(['careful', null, null, null]);
  });
  it('takes nothing else for an answer', () => {
    expect(parseAi(null, four)).toBeNull();
    expect(parseAi('', four)).toBeNull();
    expect(parseAi(',,', four)).toBeNull();
    expect(parseAi('clever', four)).toBeNull();
    expect(parseAi('careful,clever', four)).toBeNull();
    expect(parseAi('1', four)).toBeNull();
    expect(parseAi('careful,careful,careful,careful,careful', four)).toBeNull();
  });
});
