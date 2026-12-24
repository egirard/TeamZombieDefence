# 008: Every seat is the same distance from the hole

## User story
> As a player on a long edge of the table, I sit as far from the zombie hole as the players on the short edges, so that nobody's headquarters is the easy target.

## Acceptance criteria
- [ ] All four headquarters are 650 units from the hole, to within a unit.
- [ ] The bottom seat and headquarters are towards the left of their edge (223, 750) and the top ones towards the right (1377, 150); the side ones stay at the middle.
- [ ] Each rail is in line with its headquarters and stays wholly on the screen.
- [ ] Positions do not depend on how many seats are taken.

## Design
### Events
None new.
### State (only what the UI reads)
None new: `hqs[]` and `generals[]` are raised at the new positions.
### Test IDs
None new.

## Unit tests
- `hqPosition`: the four positions; all within a unit of 650 from the hole
- `railAlong`: the rail's place along its edge
- positions and seeded timings in the general, defender, zombie and clock tests follow the move (the undefended seeded battle is lost at tick 2032, not 858)

## E2E scenario 008-equal-distances (new)
| Step id | Action | Verifications |
|---|---|---|
| long-edge-seats-off-centre | goto `/table/?new=1&gameId=ABCDE&seed=1234` | bottom seat at 268 px, top at 1652 px; side seats half-way down |
| four-headquarters-equally-far | tap all four `seat-join-*` | each HQ within a unit of 650 from the hole; bottom and top opposite; each HQ in line with its rail; generals 90 units in front |

Scenarios 001 to 007 keep their steps; their baselines change, and 004 to 007 use the new positions and ticks.

## Documentation
- `docs/rules.md` (seats and headquarters, RQ-12), `docs/open-questions.md` (G-11), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 007
