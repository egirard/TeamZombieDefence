# 013: Waves and victory

## User story
> As a team, we can see which wave we are facing and win by clearing the last one, so that a battle has an end worth playing for.

## Acceptance criteria
- [ ] Five waves of 10, 14, 18, 22 and 26 zombies, one every 40, 32, 26, 20 and 14 ticks; the first zombie at tick 10; 200 ticks between the last zombie of a wave and the first of the next.
- [ ] Every taken seat shows `wave/waves`.
- [ ] When the last wave is out of the hole and no zombie is left, the phase is `won`, the simulation stops, the field is framed in gold, each seat offers a new game and nothing else.
- [ ] `game/created` may carry `waves` (1 to 5) for a shorter battle; the table passes `?waves=n` through.

## Design
### Events
`game/created` gains optional `waves`.
### State (only what the UI reads)
`waves`, `wave`, `waveLeft`; phase `won`
### Test IDs
`seat-wave-<seat>`, `victory`

## Unit tests
- first wave timing; lull; nothing due after the last wave; won only when the last wave is out and the field is clear; `waves` validation

## E2E scenario 013-waves-and-victory (new)
| Step id | Action | Verifications |
|---|---|---|
| first-wave-out | open with `waves=1`, sit, start, send the general to the hole, advance to 100 | marker 1/1; 3 emerged, 7 to come |
| one-zombie-left | 13 orders from the hunt list, advance to 950 | 10 emerged, nothing due; tally 9; one zombie; playing |
| battle-won | advance until won, then 100 more | won at tick 953 and stays there; no zombies; tally 10; gold frame; new-game control; no recruit controls; joins disabled |
| new-game | tap `seat-again-bottom-1` | four free seats; lobby; five waves |

## Documentation
- `docs/rules.md` (zombies emerging, losing and winning, RQ-3), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 012
