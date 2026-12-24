# 002: Taking a seat raises a headquarters

## User story
> As a player at the table, I can see my headquarters rise in front of me when I sit down, so that I know what I am defending and where the zombies will come from.

## Acceptance criteria
- [ ] The zombie hole is drawn in the centre of the field from the moment the table opens.
- [ ] Taking a seat raises one headquarters on the field in front of that seat, 150 units in from the edge.
- [ ] The headquarters and the seat's rail share that seat's colour; every seat has its own.
- [ ] The headquarters shows full health (20) as a complete ring.

## Design
### Screen
The hole at (800, 450). An HQ is a keep seen from above inside a health ring; both are radially symmetric so every seat reads them.
### Events (only those this slice observes)
| Event | Payload | Introduced or extended |
|---|---|---|
| `seat/taken` | `seat`, `uid` | extended: raises the seat's HQ |
### State (only what the UI reads)
`hqs[] { seat, x, y, health }`
### Test IDs
`hole`, `hole-mouth`, `hq-<seat>` (with `data-health`)

## Unit tests
- `hqPosition`: each edge; two seats on an edge, mirrored on the far side
- `raiseHq` through the seat reducer: none before a seat, one per seat, not twice, not for a rejected seat
- `seatColour`: distinct per seat

## E2E scenario 002-headquarters (new)
| Step id | Action | Verifications |
|---|---|---|
| hole-in-the-centre | goto `/table/?new=1&gameId=ABCDE&seed=1234` | hole at the screen centre; no HQ |
| bottom-hq-raised | tap `seat-join-bottom-1` | one HQ, health 20; state (800, 750); drawn between hole and rail |
| second-hq-raised | tap `seat-join-right-1` | two HQs; right one at (1450, 450); colours differ and match their rails |

## Documentation
- `tests/e2e/README.md`, `docs/open-questions.md` (G-8)

## Dependencies
- 001

## Labels
`slice`, `hq`
