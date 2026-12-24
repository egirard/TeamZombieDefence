# 010: Every seat is paid, and a seat barred by the hole says so

## User story
> As one of several players, I can see that every kill pays my purse too, and when I cannot recruit although I have the coins I can see why, so that I do not think the game has short-changed me.

## Acceptance criteria
- [ ] With two seats taken, each zombie defeated adds the same bounty to both purses, whoever struck it.
- [ ] A seat whose general is inside the 200-unit ring shows a red hole-and-ring sign beside its dimmed recruit control; its purse is not red.
- [ ] A seat that is short of coins shows the red purse and no sign.
- [ ] Out of the ring, with the coins, both seats recruit.

## Design
### Events
None new.
### State (only what the UI reads)
None new.
### Test IDs
`seat-recruit-barred-<seat>`

## Unit tests
None new: bounty to every purse (defenders and generals) and `recruitBlocked` are already covered.

## E2E scenario 010-bounty-for-every-seat (new)
| Step id | Action | Verifications |
|---|---|---|
| both-purses-spent | bottom and left sit, start, each recruits twice | two swordsmen each; both purses 0 and red; both controls blocked by coins |
| bounty-in-both-purses | send the generals to (760, 560) and (690, 450), advance 500 | 3 defeated on both tallies; both purses 6, not red; both generals in the ring, controls blocked by the hole with the sign |
| both-recruit-again | send them to (620, 640) and (560, 380), advance 70, each recruits | signs gone; three swordsmen each; each purse 5 less and equal; no diagnostics |

Scenario 006 (extended: step too-near-the-hole asserts the sign; step purse-empty asserts its absence).

## Documentation
- `docs/rules.md` (defenders), `docs/open-questions.md` (G-12), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 009
