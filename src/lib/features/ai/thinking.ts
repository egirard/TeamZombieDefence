// The table plays for the seats that AI players hold. Which commands it appends follows from the
// recorded battle alone, so each thought is had once, however often the table is drawn or reloaded.
import { REDUCER_VERSION, SCHEMA_VERSION } from '$lib/game/events';
import { reduceOne } from '$lib/game/reduce';
import { advanceTo } from '$lib/game/sim';
import type { GameState } from '$lib/game/state';
import { decide, THINK_TICKS, type Command } from './players';

/**
 * The commands the AI seats give between the tick the record stands at and `upTo`: for every tick they think on
 * after the recorded one and no later than `upTo`, in order, what each AI seat decides there, seat by seat, each
 * seeing what the seats before it did. Every command is stamped with its tick, so appending the first brings the
 * record to that tick and the thought is never had again. At tick 0 they also think while the record still
 * stands there (a careful seat sends its general out); that thought comes to nothing once it has been acted on.
 * Nothing while the battle is paused or over, and nothing for a seat a person holds.
 */
export function thoughts(state: GameState, upTo: number): Command[] {
  const ais = state.seats.filter((s) => s.ai);
  if (ais.length === 0 || state.phase !== 'playing' || state.paused) return [];
  const commands: Command[] = [];
  let s = state;
  for (let tick = s.tick === 0 ? 0 : (Math.floor(s.tick / THINK_TICKS) + 1) * THINK_TICKS; tick <= upTo; tick += THINK_TICKS) {
    s = advanceTo(s, tick);
    // The battle ended on the way.
    if (s.phase !== 'playing' || s.tick !== tick) break;
    for (const seat of ais) {
      for (const command of decide(s, seat.id, seat.ai!)) {
        commands.push(command);
        s = reduceOne(s, { id: `thought-${commands.length}`, ...command, actorUid: 'ai', clientSeq: commands.length, createdAtMillis: 0, schemaVersion: SCHEMA_VERSION, reducerVersion: REDUCER_VERSION });
      }
    }
  }
  return commands;
}
