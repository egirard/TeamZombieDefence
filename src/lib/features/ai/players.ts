// The AI players: the two scripted players the balance was set against (src/lib/game/balance.ts),
// which can also hold a seat at the table (docs/rules.md, "AI players"). What one of them does is a
// pure function of the battle as it stands; the table appends what it decides as ordinary events.
import type { GameEventType } from '$lib/game/events';
import type { AiModel, DefenderKind, GameState } from '$lib/game/state';
import { COST, recruitBlocked } from '$features/defenders/rules';
import { HOLE } from '$features/map/world';
import { improvementBlocked, improvementsIn, KINDS, knows, researchBlocked } from '$features/research/rules';

export type { AiModel };
export const AI_MODELS: readonly AiModel[] = ['careless', 'careful'];
export const isAiModel = (value: unknown): value is AiModel => AI_MODELS.includes(value as AiModel);

/** An AI player thinks once every this many ticks: at tick 0, 10, 20 and so on. */
export const THINK_TICKS = 10;
/** A careful seat's post: this far out from its headquarters, towards the hole. */
export const POST_OUT = 230;

/** Something a seat tells its troops, as the table would append it. */
export interface Command {
  type: GameEventType;
  payload: Record<string, unknown>;
}

const isWork = (kind: string) => kind === 'ditcher' || kind === 'waller';

/** Where a careful seat keeps its general: out towards the hole, in front of its headquarters. */
export function postOf(hq: { x: number; y: number }): { x: number; y: number } {
  const d = Math.hypot(HOLE.x - hq.x, HOLE.y - hq.y);
  return { x: Math.round(hq.x + ((HOLE.x - hq.x) / d) * POST_OUT), y: Math.round(hq.y + ((HOLE.y - hq.y) / d) * POST_OUT) };
}

/**
 * What `seat`, played by `model`, tells its troops at this tick of the battle: nothing, one command or two (an order to
 * its general, and something bought). A careless seat leaves its general at home and posts four sentries there.
 * A careful seat keeps its general out in front of its headquarters with two sentries, learns every kind of
 * defender as it comes on offer (it builds no works, so it pays for none), fills its line there, buys
 * improvements with what is left, and sends its general at any zombie that gets to its headquarters.
 */
export function decide(state: GameState, seat: string, model: AiModel): Command[] {
  const hq = state.hqs.find((h) => h.seat === seat);
  const general = state.generals.find((g) => g.seat === seat);
  if (state.phase !== 'playing' || state.paused || !hq || !general) return [];
  const tick = state.tick;
  const commands: Command[] = [];
  const mine = state.defenders.filter((d) => d.seat === seat);
  const count = (kind: DefenderKind) => mine.filter((d) => d.kind === kind).length;
  // The first of the wanted line that is known and missing is recruited, if it can be. True while one is missing.
  const post = (wanted: DefenderKind[]) => {
    const have = { trooper: 0, sentry: 0, archer: 0, netter: 0, flamer: 0, ditcher: 0, waller: 0 };
    const next = wanted.find((k) => knows(state, seat, k) && ++have[k] > count(k));
    if (next && recruitBlocked(state, seat, next) === null) commands.push({ type: 'defender/recruited', payload: { seat, kind: next, tick } });
    return next !== undefined;
  };
  if (model === 'careless') {
    // It recruits from its first thought after the start.
    if (tick > 0) post(['sentry', 'sentry', 'sentry', 'sentry']);
    return commands;
  }
  // It sends its general at a zombie that has got to its headquarters, and back to the post afterwards; it recruits only at the post.
  const home = postOf(hq);
  const raider = state.zombies.find((z) => Math.hypot(z.x - hq.x, z.y - hq.y) < 150);
  const to = raider ? { x: Math.round(raider.x), y: Math.round(raider.y) } : home;
  if (general.outUntil === 0 && (general.tx !== to.x || general.ty !== to.y)) commands.push({ type: 'general/ordered', payload: { seat, ...to, tick } });
  if (general.x !== home.x || general.y !== home.y) return commands;
  // First two sentries out, then what is on offer to learn, then the rest of the line, then improvements.
  if (post(['sentry', 'sentry'])) return commands;
  // It builds no works, so it learns none.
  const kind = KINDS.find((k) => !isWork(k) && researchBlocked(state, seat, k) === null);
  if (kind) {
    commands.push({ type: 'kind/learned', payload: { seat, kind, tick } });
    return commands;
  }
  if (post(['sentry', 'archer', 'sentry', 'archer', 'netter', 'flamer', 'archer', 'sentry'])) return commands;
  const better = improvementsIn(state.quivers).find((i) => !isWork(i.kind) && improvementBlocked(state, seat, i) === null && (state.purses[seat] ?? 0) >= i.cost + COST.sentry);
  if (better) commands.push({ type: 'improvement/bought', payload: { seat, improvement: better.id, tick } });
  return commands;
}

/**
 * Reads the `ai` parameter of the table's address for a table with these seats: which AI player, if any, takes each seat.
 * One word seats that player at every seat; a comma list seats them in the order of the seats, and an empty
 * place (or a list that stops short) leaves that seat for a person. Anything else is not an answer: null.
 */
export function parseAi(raw: string | null, seats: readonly string[]): (AiModel | null)[] | null {
  if (raw === null) return null;
  const words = raw.split(',').map((w) => w.trim().toLowerCase());
  if (words.length > seats.length || !words.every((w) => w === '' || isAiModel(w)) || !words.some(isAiModel)) return null;
  if (words.length === 1) return seats.map(() => words[0] as AiModel);
  return seats.map((_, i) => (isAiModel(words[i]) ? (words[i] as AiModel) : null));
}
