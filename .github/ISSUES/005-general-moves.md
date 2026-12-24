# 005: A player sends their general across the field

## User story
> As a seated player, I can tap my general and then tap the field so that the general walks to where I want to build or recruit.

## Acceptance criteria
- [ ] Taking a seat puts a general in the seat's colour 90 units in front of the headquarters.
- [ ] During the battle, tapping the general marks it as chosen; tapping it again un-chooses it.
- [ ] Tapping the field orders the most recently chosen general there; a marker shows the destination until it arrives.
- [ ] The general walks 3 units a tick in a straight line and stops exactly at the point.
- [ ] Before the battle and after a loss the general cannot be chosen.

## Design
### Events (only those this slice observes)
| Event | Payload | Introduced or extended |
|---|---|---|
| `general/ordered` | `seat`, `x`, `y`, `tick` | introduced |
| `seat/taken` | | extended: also places the general |
### State (only what the UI reads)
`generals[] { seat, x, y, tx, ty }`. Which generals are chosen is UI staging, not game state.
### Test IDs
`general-<seat>` (`data-chosen`), `general-destination-<seat>`

## Unit tests
- `generalStart` per edge; `insideField`
- movement: speed, diagonal, exact arrival, re-ordering on the way, clamped to the field
- rejections: before the battle, empty seat, no point, after a loss

## E2E scenario 005-general-moves (new)
| Step id | Action | Verifications |
|---|---|---|
| general-beside-hq | sit | general at (800, 660); cannot be chosen yet |
| general-chosen | start; tap the general | chosen ring; no event recorded |
| general-ordered | tap the field at (1100, 500) | `general/ordered` at tick 0; marker; not chosen; not moved |
| general-on-the-way | advance 50 | 150 units along the line; marker shown |
| general-arrived | advance 70 | exactly at (1100, 500); marker gone; no diagnostics |

## Dependencies
- 004

## Labels
`slice`, `generals`
