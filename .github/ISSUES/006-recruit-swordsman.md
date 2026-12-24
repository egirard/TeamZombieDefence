# 006: A player recruits a swordsman where their general stands

## User story
> As a seated player, I can see my purse and spend it at my seat to post a swordsman where my general is standing, so that I can choose what to defend.

## Acceptance criteria
- [ ] Each taken seat shows its purse (10 coins to start), facing its player.
- [ ] During the battle the seat has a recruit control showing the price (5).
- [ ] Tapping it posts a swordsman in the seat's colour at the general's position and takes 5 coins from that seat only.
- [ ] The control is dimmed and does nothing when the purse is short (the purse turns red) or the general is within 200 units of the hole (a dotted ring marks that zone).

## Design
### Events (only those this slice observes)
| Event | Payload | Introduced or extended |
|---|---|---|
| `defender/recruited` | `seat`, `kind` (`swordsman`), `tick` | introduced |
| `seat/taken` | | extended: also fills the purse |
### State (only what the UI reads)
`purses { <seat>: coins }`, `defenders[] { id, seat, kind, px, py }`
### Test IDs
`seat-purse-<seat>`, `seat-recruit-swordsman-<seat>` (`aria-disabled`, `data-blocked` = `coins` or `hole`), `defender-<id>` (`data-seat`), `no-post-zone`

## Unit tests
- purse per seat; `tooNearHole` boundary
- recruit: cost and post; post follows the general; refused without coins, near the hole, before the battle, for an empty seat, for an unknown kind; only the recruiting seat pays

## E2E scenario 006-recruit-swordsman (new)
| Step id | Action | Verifications |
|---|---|---|
| purse-shown | sit | purse 10; no recruit control |
| swordsman-posted | start; tap recruit | `d1` at (800, 660); purse 5; control usable |
| too-near-the-hole | general to (800, 560); tap recruit | blocked by `hole`; still one swordsman, 5 coins |
| purse-empty | general to (500, 600); tap recruit twice; general steps aside | `d2` at (500, 600); purse 0 and red; blocked by `coins`; no diagnostics |

## Dependencies
- 005

## Labels
`slice`, `defenders`, `budget`
