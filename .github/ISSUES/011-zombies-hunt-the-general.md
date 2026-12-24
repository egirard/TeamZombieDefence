# 011: Zombies hunt the general

## User story
> As a player, I risk my general when I send them among the zombies, so that fighting with the general is a choice and not a free win.

## Acceptance criteria
- [ ] A shambler within 90 units of a general in action goes for them (or for a headquarters whose walls are nearer).
- [ ] A shambler that has had a general within 25 units for 12 ticks carries them off.
- [ ] A caught general is put back beside their headquarters and is out of action for 100 ticks: faded, cannot be chosen or ordered, cannot recruit (`data-blocked="out"`), is not hunted.
- [ ] One shambler alone is cut down (10 ticks) before it can take hold.

## Design
### Events
None new. `general/ordered` and `defender/recruited` are rejected while the general is out.
### State (only what the UI reads)
`generals[]` gain `outUntil`
### Test IDs
`general-<seat>` gains `data-out`; `seat-recruit-swordsman-<seat>` may carry `data-blocked="out"`

## Unit tests
- `noticedGeneral`; approach; alone cut down; two catch; out for 100 ticks; orders and recruiting refused while out; nearer target wins

## E2E scenario 011-zombies-hunt-the-general (new)
| Step id | Action | Verifications |
|---|---|---|
| general-in-the-horde | sit, start, advance 300, send the general to (800, 450), advance 235 | on the hole, fighting; tally 2; more than one zombie has hold |
| general-caught | advance 6, tap the general and the recruit control | at (223, 660), out until 640, faded; cannot be chosen; recruit blocked `out`; no zombie attacking |
| back-in-action | advance 99, recruit, tap the general | not faded, chosen; swordsman posted; no diagnostics |

## Documentation
- `docs/rules.md` (zombies, generals, RQ-10, RQ-13, RQ-14), `docs/implementation-plan.md`, `tests/e2e/README.md`

## Dependencies
- 010
