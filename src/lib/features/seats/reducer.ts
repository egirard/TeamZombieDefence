import { STARTING_PURSE } from '$features/defenders/rules';
import type { GameEvent } from '$lib/game/events';
import type { GameState, SeatState } from '$lib/game/state';
import { parseSeatId, seatsFor, SIX_LAYOUT, type SeatId, type SeatLayout } from '$lib/tabletop/seats';
import { hqPosition } from '$features/hq/placement';
import { generalStart } from '$features/generals/rules';
import { raiseHq } from '$features/hq/reducer';
import { programme } from '$features/zombies/sim';
import { isAiModel } from '$features/ai/players';

// A reducer step returns the new state, a string diagnostic, or null to say "not mine".
export function reduceSeats(state: GameState, event: GameEvent): GameState | string | null {
  switch (event.type) {
    case 'game/created': {
      if (state.gameId) return 'game already created';
      const { gameId, seats, seed, waves, firstWave, research, hunger, purse, prices, courage, pits, arrows, archers, wander, packs, programme: asked, table, payout } = event.payload as { table?: string; payout?: string; gameId?: string; seats?: SeatLayout; seed?: number; waves?: number; firstWave?: number; research?: string; hunger?: string; purse?: number; prices?: string; courage?: string; pits?: string; arrows?: string; archers?: string; wander?: string; packs?: string; programme?: string };
      if (!gameId || !seats) return 'game/created needs gameId and seats';
      if (!Number.isInteger(seed) || seed! <= 0) return 'game/created needs a positive integer seed';
      // A table of four becomes one of six when a long edge is sat at, unless the game was created with a fixed table.
      // A larger table is paid less of each bounty unless the game was created with full payouts.
      if (payout !== undefined && payout !== 'full') return 'a larger table is paid less of each bounty unless payouts are full';
      if (table !== undefined && table !== 'fixed') return 'a table of four grows unless it is fixed';
      // A battle goes through the levels unless the game was created as one by tiers.
      if (asked !== undefined && asked !== 'tiers') return 'a battle goes through the levels unless it is one by tiers';
      const all = programme(asked === 'tiers').length;
      // And it is all of them unless the game was created as a shorter one.
      if (waves !== undefined && (!Number.isInteger(waves) || waves < 1 || waves > all)) return `a battle has 1 to ${all} waves`;
      // And it begins with the first wave unless it was created to begin with a later one.
      if (firstWave !== undefined && (!Number.isInteger(firstWave) || firstWave < 1 || firstWave > (waves ?? all))) return 'a battle begins with one of its own waves';
      // Research is part of a battle unless the game was created without it.
      if (research !== undefined && research !== 'off') return 'research is on unless it is off';
      // And so is hunger.
      if (hunger !== undefined && hunger !== 'off') return 'zombies get hungry unless hunger is off';
      // And so is the courage zombies take from one another.
      if (courage !== undefined && courage !== 'off') return 'zombies take courage from a pack unless courage is off';
      // A ditch is a pit that catches zombies unless the game was created with ditches that only slow them.
      if (pits !== undefined && pits !== 'off') return 'a ditch is a pit unless pits are off';
      // An archer never runs out of arrows unless the game was created with counted ones.
      if (arrows !== undefined && arrows !== 'counted') return 'archers never run out unless arrows are counted';
      // And zombies go for an archer unless the game was created with archers they run from.
      if (archers !== undefined && archers !== 'feared') return 'zombies go for archers unless archers are feared';
      // A wanderer turns from the way it was going unless the game was created with aimless wandering.
      if (wander !== undefined && wander !== 'aimless') return 'zombies wander in turns unless wandering is aimless';
      // A pack goes for one fighter together unless the game was created with loose packs.
      if (packs !== undefined && packs !== 'loose') return 'a pack moves together unless packs are loose';
      // Every seat starts with 10 coins unless the game was created with a different purse.
      if (purse !== undefined && (!Number.isInteger(purse) || purse < 0 || purse > 999)) return 'a seat starts with 0 to 999 coins';
      // Each recruit of a kind makes the next dearer unless the game was created with flat prices.
      if (prices !== undefined && prices !== 'flat' && prices !== 'waves') return 'prices rise with each recruit unless they are flat, or fall back with the waves';
      const seatStates: SeatState[] = seatsFor(seats).map((s) => ({ id: s.id, uid: null, name: null }));
      return { ...state, gameId, hostUid: event.actorUid, seed: seed!, seats: seatStates, waves: waves ?? all, firstWave: firstWave ?? 1, researchOff: research === 'off', hungerOff: hunger === 'off', startingPurse: purse ?? STARTING_PURSE, flatPrices: prices === 'flat', pricesFall: prices === 'waves', timid: courage === 'off', shallow: pits === 'off', quivers: arrows === 'counted', fearedArchers: archers === 'feared', aimless: wander === 'aimless', loosePacks: packs === 'loose', tiered: asked === 'tiers', fixedSeats: table === 'fixed', fullPayout: payout === 'full' };
    }
    // The occupant is `payload.uid` when the host appends on behalf of a table tap or a phone
    // intent, and the actor otherwise (a client that appends its own events, e.g. Firebase).
    // With `ai` the seat is held by that AI player: a seat like any other, which the table plays for.
    case 'seat/taken': {
      const { seat, name, uid, ai } = event.payload as { seat?: string; name?: string; uid?: string; ai?: unknown };
      if (ai !== undefined && !isAiModel(ai)) return `no such AI player ${String(ai)}`;
      const occupant = uid ?? event.actorUid;
      const parsed = seat ? parseSeatId(seat) : null;
      if (!parsed) return 'seat/taken needs a valid seat id';
      const target = state.seats.find((s) => s.id === parsed.id);
      if (!target) return `no such seat ${parsed.id}`;
      if (target.uid && target.uid !== occupant) return `seat ${parsed.id} is taken`;
      if (state.seats.some((s) => s.uid === occupant && s.id !== parsed.id)) return 'occupant already seated';
      const seated = {
        ...state,
        seats: state.seats.map((s) => (s.id === parsed.id ? { ...s, uid: occupant, name: name ?? null, ...(ai ? { ai } : {}) } : s))
      };
      return grow(raiseHq(seated, parsed.id), parsed.edge);
    }
    // A player on a long edge moves to the other place on that edge, before the battle: headquarters, general and purse go along.
    // `uid` is who sits there afterwards, when the table names its players after their seats.
    case 'seat/swapped': {
      const { seat, uid } = event.payload as { seat?: string; uid?: string };
      const from = seat ? parseSeatId(seat) : null;
      if (!from) return 'seat/swapped needs a valid seat id';
      if (state.phase !== 'lobby') return 'seats are swapped before the battle';
      const mine = state.seats.find((s) => s.id === from.id);
      if (!mine?.uid) return `nobody sits at ${from.id}`;
      const to = other(from.id);
      const there = to ? state.seats.find((s) => s.id === to) : null;
      if (!to || !there) return `no other place on the edge of ${from.id}`;
      if (there.uid) return `seat ${to} is taken`;
      const occupant = uid ?? mine.uid;
      if (state.seats.some((s) => s.uid === occupant && s.id !== from.id)) return 'occupant already seated';
      const parsed = parseSeatId(to)!;
      const at = hqPosition({ ...parsed, count: 2 });
      const g = generalStart(parsed.edge, at);
      const { [from.id]: coins, ...purses } = state.purses;
      return {
        ...state,
        seats: state.seats.map((s) => (s.id === from.id ? { id: s.id, uid: null, name: null } : s.id === to ? { ...mine, id: to, uid: occupant } : s)),
        hqs: state.hqs.map((h) => (h.seat === from.id ? { ...h, seat: to, x: at.x, y: at.y } : h)),
        generals: state.generals.map((general) => (general.seat === from.id ? { ...general, seat: to, x: g.x, y: g.y, tx: g.x, ty: g.y } : general)),
        purses: coins === undefined ? purses : { ...purses, [to]: coins }
      };
    }
    case 'seat/left': {
      const { uid } = event.payload as { uid?: string };
      const occupant = uid ?? event.actorUid;
      const target = state.seats.find((s) => s.uid === occupant);
      if (!target) return 'occupant is not seated';
      return { ...state, seats: state.seats.map((s) => (s.id === target.id ? { id: s.id, uid: null, name: null } : s)) };
    }
    default:
      return null;
  }
}

/** The other place on a long edge of a table of six: `bottom-1` and `bottom-2`, `top-1` and `top-2`. */
export function other(seat: SeatId): SeatId | null {
  const parsed = parseSeatId(seat);
  if (!parsed || (parsed.edge !== 'bottom' && parsed.edge !== 'top') || parsed.index > 2) return null;
  return `${parsed.edge}-${parsed.index === 1 ? 2 : 1}`;
}

/** A table of four becomes one of six when a seat on a long edge is taken: a second place opens on each long edge. Nobody moves. */
function grow(state: GameState, edge: string): GameState {
  if (state.fixedSeats || (edge !== 'bottom' && edge !== 'top')) return state;
  if (state.seats.some((s) => s.id === 'bottom-2' || s.id === 'top-2')) return state;
  const seats: SeatState[] = seatsFor(SIX_LAYOUT).map((s) => state.seats.find((had) => had.id === s.id) ?? { id: s.id, uid: null, name: null });
  return { ...state, seats, grown: true };
}
