# 007: Swordsmen defeat zombies and the bounty fills every purse

## User story
> As a player, I can watch my swordsman run down zombies near his post and see every kill pay the whole team, so that defending is worth paying for.

## Acceptance criteria
- [ ] A swordsman's guard circle (150 units) is drawn around his post.
- [ ] He runs at the nearest zombie in the circle, follows it up to 220 units from his post, strikes within 25 units for 1 every 5 ticks, and walks back when there is nothing to chase.
- [ ] A shambler within 90 units of a defender flees straight away from him (white eyes), before anything else.
- [ ] A shambler has 2 health; at 0 it is removed.
- [ ] Each kill pays 2 coins into every purse and adds 1 to the tally shown at every taken seat.

## Design
### Events
None new: all of this is simulation.
### State (only what the UI reads)
`defenders[]` gain `x`, `y`, `strikesAt`, `quarry`; `zombies[]` gain `health` and the `flee` mood; `defeated`
### Test IDs
`guard-<id>`, `defender-<id>` gains `data-away`, `seat-tally-<seat>`

## Unit tests
- `guardTarget`, `quarryOf` (leash)
- chase speed, stopping at reach, strike cadence, kill, return to post
- bounty to every purse
- flee direction, notice range, flee before approaching an HQ, wander again afterwards
- the seeded battle with one swordsman is still standing at tick 900

## E2E scenario 007-swordsman-defeats-zombies (new)
| Step id | Action | Verifications |
|---|---|---|
| swordsman-gives-chase | sit, start, recruit, advance 230 | swordsman away from post; his quarry flees; tally 0, purse 5 |
| zombie-defeated | advance 223 | tally 1; purse 7; 12 emerged, 11 on the field |
| swordsman-back-at-post | advance 77 | exactly on his post, no quarry |
| headquarters-holds | advance 370 | playing at tick 900; HQ 20; tally 3; purse 11; no diagnostics |

## Documentation
- `docs/rules.md` (leash, first blow, tally), `tests/e2e/README.md`

## Dependencies
- 006

## Labels
`slice`, `defenders`, `zombies`, `budget`
