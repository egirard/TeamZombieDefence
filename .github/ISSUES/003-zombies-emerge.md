# 003: The battle starts and shamblers emerge and wander

## User story
> As a seated player, I can start the battle and watch zombies climb out of the hole and wander the field, so that there is something to defend against.

## Acceptance criteria
- [ ] A seated player's rail offers a start control until the battle starts; empty seats do not.
- [ ] From tick 10 a zombie emerges from the hole every 40 ticks (fewer as the minutes pass).
- [ ] Each zombie wanders: a random heading held for 40 to 120 ticks, turning at the edge of the field.
- [ ] The same seed gives the same battle, and a reload replays it exactly.
- [ ] The table's clock moves the battle at 10 ticks a second; with `?clock=manual` (dev and E2E builds) only `window.__TABLETOP__.advance(n)` does.

## Design
### Screen
Zombies are small green faces on the field. `data-phase` and `data-tick` on the table root.
### Events (only those this slice observes)
| Event | Payload | Introduced or extended |
|---|---|---|
| `game/created` | `seed` is now required | extended |
| `game/started` | `seat`, `tick` (0) | introduced |
| `time/advanced` | `tick` | introduced |
| any event | optional `tick`: the simulation runs to it before the event applies | extended |
### State (only what the UI reads)
`phase`, `tick`, `zombies[] { id, x, y, dx, dy, legEnds }`; to produce them: `seed`, `rng.wander`, `emerged`, `nextEmergence`
### Test IDs
`seat-start-<seat>`, `zombie-<id>`

## Unit tests
- `emergenceInterval`, `randomHeading`, emergence times, wandering speed, leg length, staying in the field, spreading out
- determinism: same seed, different seed, one long advance equals many short ones, replay from events
- `game/started`, `time/advanced`, tick stamps (stale, malformed, rejected event does not move time, seat taken mid-battle)
- `createReducer`: incremental equals all at once; restarts on a different stream
- `BattleClock`: tick rate, resume, heartbeat, pause across a silence
- `draw`, `streamStart`

## E2E scenario 003-zombies-emerge (new)
| Step id | Action | Verifications |
|---|---|---|
| ready-to-start | open with `clock=manual`; tap `seat-join-bottom-1` | one start control; lobby; no zombies |
| battle-started | tap `seat-start-bottom-1` | playing, tick 0; start control gone; no zombies |
| first-zombie-emerges | advance 10 ticks | one zombie, `z1`, at the hole |
| zombies-wander | advance 590 ticks | 15 zombies; all in the field; spread on both sides |
| same-battle-after-reload | reload | tick 600, playing; zombies identical; only commands and clock records stored |

## Documentation
- `docs/open-questions.md`, `tests/e2e/README.md`

## Dependencies
- 002

## Labels
`slice`, `zombies`, `clock`
