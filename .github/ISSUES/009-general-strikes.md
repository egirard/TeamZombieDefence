# 009: A general strikes zombies within reach

## User story
> As a player, I can send my general in among the zombies and have them cut down, so that I can defend before I can afford swordsmen.

## Acceptance criteria
- [ ] A zombie within 25 units of a general is struck for 1 damage every 5 ticks, the first blow 5 ticks after it comes into reach.
- [ ] The general strikes standing or walking, and never leaves the place or the path the player chose.
- [ ] A general in a fight shows a red blaze.
- [ ] The kill pays the bounty into every purse and adds to the tally.
- [ ] Shamblers do not notice a general.

## Design
### Events
None new: all of this is simulation.
### State (only what the UI reads)
`generals[]` gain `strikesAt`
### Test IDs
`general-<seat>` gains `data-striking`

## Unit tests
- `inReach`: nearest within 25, none beyond
- first blow after 5 ticks, again 5 later, the zombie gone and counted; bounty to every purse
- a zombie out of reach is left alone and not chased
- striking on the march
- a shambler beside a general goes on wandering

## E2E scenario 009-general-strikes (new)
| Step id | Action | Verifications |
|---|---|---|
| general-sent-to-meet-them | sit, start, advance 100, tap the general, tap (668, 563) | orders recorded; not fighting; tally 0, purse 10 |
| general-fights | advance 200 | general at (668, 563) with the blaze; zombie z5 in reach, unhurt, wandering; first blow due at 301 |
| zombie-cut-down | advance 7 | z5 gone; tally 1; purse 12; general not fighting and not moved; no diagnostics |

## Documentation
- `docs/rules.md` (generals, RQ-10, RQ-13), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 008
