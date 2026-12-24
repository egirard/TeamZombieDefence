# 004: Shamblers attack a headquarters and its fall ends the game

## User story
> As a player, I can see zombies that come near my headquarters turn on it and wear it down, so that I know what I stand to lose; when one falls the team has lost and I can clear the table.

## Acceptance criteria
- [ ] A shambler within 90 units of a headquarters' walls walks to it (red eyes), then strikes for 1 every 20 ticks.
- [ ] The headquarters' ring shortens with its health.
- [ ] At 0 health the battle is lost: the simulation stops, the field darkens, the fallen HQ is marked.
- [ ] After a loss each seated player has a new-game control and empty seats cannot be taken.
- [ ] A new game is a fresh table.

## Design
### Events (only those this slice observes)
| Event | Payload | Introduced or extended |
|---|---|---|
| `time/advanced` | `tick` | extended: legal as the record of the tick the battle was lost on |
### State (only what the UI reads)
`zombies[].mood` (`wander`, `approach`, `attack`), `zombies[].strikesAt`, `hqs[].health` now falls, `phase: 'lost'`
### Test IDs
`zombie-<id>` gains `data-mood`; `hq-<seat>` gains `data-fallen`; `defeat`; `seat-again-<seat>`. The room code is no longer shown (the game has no phones to join with).

## Unit tests
- `noticedHq`: range to the walls, nearest, ignores fallen
- approach speed and direction; stop at the walls; first strike after 20 ticks, then every 20; loss stops the simulation; the seeded undefended battle is lost at tick 858
- the clock event that runs into the loss records it; nothing moves after; no restart

## E2E scenario 004-headquarters-falls (new)
| Step id | Action | Verifications |
|---|---|---|
| zombie-notices-hq | sit, start, advance 520 | one zombie approaching, within range; HQ 20 |
| hq-under-attack | advance 80 | one attacking, touching the walls; HQ 19; still playing |
| hq-falls | advance 400, then 100 more | lost at tick 858 and stays there; HQ 0, fallen, field dark; new-game control; joins disabled |
| new-game | tap `seat-again-bottom-1` | four free seats, no HQ; a different game in the lobby |

## Documentation
- `docs/rules.md` (strike cadence, notice range measured to the walls), `tests/e2e/README.md`

## Dependencies
- 003

## Labels
`slice`, `zombies`, `hq`
