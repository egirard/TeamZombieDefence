# 012: Archers

## User story
> As a player, I can post an archer who shoots zombies from where he stands, so that I can cover ground a swordsman cannot reach.

## Acceptance criteria
- [ ] Each seat offers a swordsman (5) and an archer (8); each control is dimmed when it cannot be used.
- [ ] An archer is posted where the general stands and never moves.
- [ ] He aims at the nearest zombie within 180 units of his post and keeps to it while it is in range; one arrow (1 damage) every 15 ticks, the first 15 after taking aim.
- [ ] His range is drawn as a dashed circle and his aim as a dotted line.

## Design
### Events
`defender/recruited` accepts `kind: 'archer'`.
### State (only what the UI reads)
`defenders[].kind` may be `archer`; `quarry` and `strikesAt` are his mark and next arrow.
### Test IDs
`seat-recruit-archer-<seat>`, `range-<id>`, `aim-<id>`, `defender-<id>` gains `data-kind` and `data-aiming` for archers

## Unit tests
- `archerTarget`; cadence; stays at post; fled from; idle when nothing is in range; cost 8; refused when short

## E2E scenario 012-archers (new)
| Step id | Action | Verifications |
|---|---|---|
| archer-on-offer | sit, start, send the general to (620, 640), advance 140 | both controls priced and usable |
| archer-posted | recruit an archer, send the general home | archer at (620, 640) with range; purse 2, both controls blocked by coins |
| archer-takes-aim | advance 40 | aim line; mark in range, unhurt; first arrow due at 186 |
| zombie-shot-down | advance 22 | tally 1, purse 4; archer at post, not aiming; no diagnostics |

## Documentation
- `docs/rules.md` (defenders), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 011
