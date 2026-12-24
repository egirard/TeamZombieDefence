# Team Zombie Defence implementation plan

## Objective

The complete game as a sequence of independently playable slices: a co-operative, real-time defence game in which zombies emerge from a hole in the centre of the table and players defend headquarters on its edges with generals, defenders, ditches and walls. Slices 1 to 7 are the smallest playable loop and are built first; the rest follow in the order below.

## Commit contract

See [commit-contract.md](commit-contract.md).

## Fixed technical decisions

- Local backend only: one table, one browser, no phones, no relay, no Firebase.
- One seat per edge (four) until the six-seat slice. All four headquarters are the same distance from the hole, so the seats on the long edges are off-centre.
- The battle is a **seeded, deterministic fixed-tick simulation** (10 ticks per second, 1600 × 900 world units, free movement). See [rules.md](rules.md).
- Player commands are events stamped with a tick; `time/advanced` events record the clock between them. The reducer advances the simulation to an event's tick before applying it. Nothing the simulation produces is stored.
- Game logic never reads a clock. The table's clock driver is the only place that does, and scenarios replace it: `?clock=manual` plus `window.__TABLETOP__.advance(n)`.
- Randomness: named PRNG streams (`spawn`, `wander`, …) derived from the seed in `game/created`, their positions carried in state. No trigonometry in the simulation (directions are sampled and normalised with `sqrt`) so results do not depend on a maths library.
- The field is drawn as SVG in the DOM (one element per unit, each with a `data-testid`), not on a canvas, so scenarios can assert on it.
- The UI font is bundled (`static/fonts`), per the lesson in [ci-and-deployment.md](ci-and-deployment.md).
- Screens: 1920 × 1080 is the primary project (27" and 55" tables are both 16:9); 4K only in the responsive scenario.

## Event and state model (initial vocabulary)

| Event | Payload | Slice |
|---|---|---|
| `game/created` | `gameId`, `seats`, `seed` | 1 |
| `seat/taken` | `seat`, `uid` | 1 (raises the HQ from 2, the general from 5, the purse from 6) |
| `game/started` | `tick` (0) | 3 |
| `time/advanced` | `tick` | 3 |
| `general/ordered` | `seat`, `x`, `y`, `tick` | 5 |
| `defender/recruited` | `seat`, `kind`, `tick` | 6 |

Derived by replay, never stored: every zombie (position, heading, mood, health), every HQ's health, every general's and defender's position, purses, the tally of zombies defeated, the phase (`lobby`, `playing`, `lost`).

## Scenario map

```
001-app-shell-and-seats
002-headquarters
003-zombies-emerge
004-headquarters-falls
005-general-moves
006-recruit-swordsman
007-swordsman-defeats-zombies
008-equal-distances
009-general-strikes
— planned —
010-zombies-hunt-the-general
011-archers
012-waves-and-victory
013-runners
014-ditches
015-walls
016-sealed-works-crumble
017-net-throwers
018-flamethrowers
019-stalkers-avoid-death-sites
020-brutes-attack-defenders
021-diggers-fill-ditches
022-breakers-break-walls
023-ladder-zombies
024-drag-the-general
025-pause-and-abandon
026-reload-mid-battle
027-six-seats
028-responsive-table
```

## Slice sequence

### 1. The table shows a seat on each edge

- The field fills the screen; each edge has a seat a player can take; the sync status and build marker sit in a corner.
- Introduces: the shell from the template without phones or relay, the bundled font, the world rectangle.
- Scenario 001: empty table, bottom seat taken, survives a reload.
- Unit tests: seats, seat reducer, local repository, room codes, screen sizing (from the template).

### 2. Taking a seat raises a headquarters

- The zombie hole is in the centre. Taking a seat raises that player's HQ in front of them, in their colour, with a full ring of health.
- Introduces: seat colours, `hqs[]` in state, HQ placement geometry.
- Scenario 002: hole visible, bottom HQ rises, a second HQ rises on another edge in another colour.
- Unit tests: HQ position per edge, HQ raised once per seat.

### 3. The battle starts and shamblers emerge and wander

- A seated player taps start. Zombies climb out of the hole and wander.
- Introduces: `game/started`, `time/advanced`, the tick simulation and its clock driver, the manual clock for scenarios, PRNG streams in state, the emergence schedule, wandering.
- Scenario 003: start, first zombie at tick 10, a wandering crowd later, identical after a reload.
- Unit tests: emergence schedule, wandering stays in the field, determinism (same seed, same battle; one long advance equals many short ones), stale ticks rejected.

### 4. Shamblers attack a headquarters and its fall ends the game

- A shambler that notices an HQ walks to it and attacks; the HQ's ring empties; at zero the game is lost and each seat offers a new game.
- Introduces: notice range and moods (`wander`, `approach`, `attack`), HQ damage, the `lost` phase.
- Scenario 004: a zombie approaches, the HQ is damaged, the HQ falls and the battle stops, new game returns to an empty table.
- Unit tests: nearest target inside notice range only, attack cadence, loss stops the simulation.

### 5. A player sends their general across the field

- Each HQ has a general. Tap the general, tap the field; the general walks there.
- Introduces: `generals[]`, `general/ordered`, per-general staging in the UI.
- Scenario 005: general chosen, ordered, on the way, arrived.
- Unit tests: movement per tick, arrival, orders outside the field or for an empty seat rejected.

### 6. A player recruits a swordsman where their general stands

- Each seat shows its purse. Recruiting costs coins and posts a swordsman at the general's position; the control is dimmed when it cannot be used.
- Introduces: `purses`, `defenders[]`, `defender/recruited`, the no-post zone around the hole.
- Scenario 006: purse shown, swordsman posted, purse spent, control dimmed when broke and when the general is too near the hole.
- Unit tests: cost, insufficient coins, no-post zone, post position.

### 7. Swordsmen defeat zombies and the bounty fills every purse

- A swordsman runs down zombies in his circle and kills them; shamblers that notice him flee; every kill pays every purse and adds to the tally at each seat.
- Introduces: defender behaviour, zombie health, the `flee` mood, bounty, `defeated`.
- Scenario 007: a zombie flees, the swordsman catches it, purses and tally grow.
- Unit tests: guard circle, chase and return, strike cadence, flee direction, bounty to every purse.

**The smallest playable loop ends here.**

### 8. Every seat is the same distance from the hole

- Every headquarters is the same distance from the hole (650 units). The seats on the long edges are part-way along them, each to its player's left, with the headquarters and rail in line.
- Introduces: nothing new in state; `hqPosition` and `railAlong` place the headquarters and the rail.
- Scenario 008: the long-edge seats are off-centre on the empty table; four headquarters stand equally far from the hole, each in line with its seat. Every earlier scenario's baselines change, and the seeded battles of 004 and 007 run longer.
- Unit tests: positions, equal distance, rail position.

### 9. A general strikes zombies within reach

- A general fights like a swordsman: a zombie within 25 units is struck for 1 damage every 5 ticks. The general does not chase; shamblers do not notice a general. A red blaze marks a general in a fight.
- Introduces: `strikesAt` on generals; `woundZombies`, shared by generals and defenders.
- Scenario 009: the general is sent towards the hole, a zombie walks into reach, two blows later it is gone and the bounty is paid.
- Unit tests: reach, strike cadence, kill and bounty, no chase, striking on the march, not noticed by shamblers.

### 10. Zombies hunt the general

- A general inside a zombie's notice range is a target; a caught general is carried back to the HQ and is out for a while.

### 11. Archers

- A second defender: shoots zombies at range, slowly.

### 12. Waves and victory

- Zombies arrive in numbered waves with a lull between; a wave marker at every seat; clearing the last wave wins.

### 13. Runners

- Tier 2: notice further, move slightly faster. Appear from a given wave.

### 14. Ditches

- The general starts a ditch between two points; it is dug gradually; zombies crossing it are slowed.

### 15. Walls

- As ditches, but zombies cannot cross and must go around.

### 16. Sealed works crumble

- A finished work that leaves no path from the hole to some HQ disappears. Introduces path-finding over the works.

### 17. Net-throwers

- Hold a zombie in place for a time.

### 18. Flamethrowers

- Burn everything in a short cone; expensive.

### 19. Stalkers avoid death sites

- Tier 3: remember where zombies died and route around those places.

### 20. Brutes attack defenders

- Tier 4: defenders gain health and can be killed.

### 21. Diggers fill ditches

### 22. Breakers break walls

### 23. Ladder zombies

- Stand at a wall; other zombies climb over them.

### 24. Drag the general

- Dragging from a general is a shortcut for tap-then-tap.

### 25. Pause and abandon

- A pause control at every seat; abandoning a battle asks for confirmation at that seat.

### 26. Reload in the middle of a battle

- The disruption scenario: reload during a busy battle with every kind of unit and work on the field.

### 27. Six seats

- Two seats on each long edge.

### 28. Responsive table

- 27", 55" and 4K with the fit check at every step; the screen-size setting.

## Definition of complete

Every slice above has landed with its scenario; four players can fight a full set of waves to a win or a loss on a 27" and a 55" table; every zombie tier, defender and work in [rules.md](rules.md) is implemented and none is marked planned; a reload at any moment restores the same battle.
