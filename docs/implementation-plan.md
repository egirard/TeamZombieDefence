# Team Zombie Defence implementation plan

## Objective

The complete game as a sequence of independently playable slices: a co-operative, real-time defence game in which zombies emerge from a hole in the centre of the table and players defend headquarters on its edges with generals, defenders, ditches and walls. Slices 1 to 7 are the smallest playable loop and are built first; the rest follow in the order below.

## Commit contract

See [commit-contract.md](commit-contract.md).

## Fixed technical decisions

- Local backend only: one table, one browser, no phones, no relay, no Firebase.
- One seat per edge (four), or six with two on each long edge (slice 28). All four headquarters are the same distance from the hole, so the seats on the long edges are off-centre.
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
| `game/created` | `gameId`, `seats`, `seed`, from 13 optional `waves`, from 14 optional `firstWave`, from 30 optional `research` (`off`) | 1 |
| `seat/taken` | `seat`, `uid` | 1 (raises the HQ from 2, the general from 5, the purse from 6) |
| `game/started` | `tick` (0) | 3 |
| `time/advanced` | `tick` | 3 |
| `general/ordered` | `seat`, `x`, `y`, `tick` | 5 |
| `defender/recruited` | `seat`, `kind` (`sentry`, from 12 `archer`, from 18 `netter`, from 19 `flamer`), `tick` | 6 |
| `work/started` | `seat`, `kind` (`ditch`, from 16 `wall`), `x`, `y`, `tick` | 15 (refused for ditches from 41, removed in 42) |
| `game/paused`, `game/resumed`, `game/abandoned` | `seat`, `tick` | 26 |
| `kind/learned` | `seat`, `kind` (`archer`, `ditch`, `wall`, `netter`, `flamer`), `tick` | 30 |
| `improvement/bought` | `seat`, `improvement` (an id from `IMPROVEMENTS`), `tick` | 32 |

Derived by replay, never stored: every zombie (position, heading, mood, health), every death site, every HQ's health, every general's and defender's position and every defender's health, purses, what each seat has learned, the tally of zombies defeated, the phase (`lobby`, `playing`, `lost`, `won`, `abandoned`), whether the battle is paused.

## Scenario map

```
001-app-shell-and-seats
002-headquarters
003-zombies-emerge
004-headquarters-falls
005-general-moves
006-recruit-sentry
007-sentry-defeats-zombies
008-equal-distances
009-general-strikes
010-bounty-for-every-seat
011-zombies-hunt-the-general
012-archers
013-waves-and-victory
014-runners
015-ditches
016-walls
017-sealed-works-crumble
018-net-throwers
019-flamethrowers
020-stalkers-avoid-death-sites
021-brutes-attack-defenders
022-diggers-fill-ditches
023-breakers-break-walls
024-ladder-zombies
025-drag-the-general
026-pause-and-abandon
027-reload-mid-battle
028-six-seats
029-responsive-table
030-research
031-supplies-run-out
032-improve-defenders
033-improve-works
034-hungry-zombies
035-the-table-sets-the-horde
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

### 6. A player recruits a sentry where their general stands

- Each seat shows its purse. Recruiting costs coins and posts a sentry at the general's position; the control is dimmed when it cannot be used.
- Introduces: `purses`, `defenders[]`, `defender/recruited`, the no-post zone around the hole.
- Scenario 006: purse shown, sentry posted, purse spent, control dimmed when broke and when the general is too near the hole.
- Unit tests: cost, insufficient coins, no-post zone, post position.

### 7. Sentries defeat zombies and the bounty fills every purse

- A sentry runs down zombies in his circle and kills them; shamblers that notice him flee; every kill pays every purse and adds to the tally at each seat.
- Introduces: defender behaviour, zombie health, the `flee` mood, bounty, `defeated`.
- Scenario 007: a zombie flees, the sentry catches it, purses and tally grow.
- Unit tests: guard circle, chase and return, strike cadence, flee direction, bounty to every purse.

**The smallest playable loop ends here.**

### 8. Every seat is the same distance from the hole

- Every headquarters is the same distance from the hole (650 units). The seats on the long edges are part-way along them, each to its player's left, with the headquarters and rail in line.
- Introduces: nothing new in state; `hqPosition` and `railAlong` place the headquarters and the rail.
- Scenario 008: the long-edge seats are off-centre on the empty table; four headquarters stand equally far from the hole, each in line with its seat. Every earlier scenario's baselines change, and the seeded battles of 004 and 007 run longer.
- Unit tests: positions, equal distance, rail position.

### 9. A general strikes zombies within reach

- A general fights like a sentry: a zombie within 25 units is struck for 1 damage every 5 ticks. The general does not chase; shamblers do not notice a general. A red blaze marks a general in a fight.
- Introduces: `strikesAt` on generals; `woundZombies`, shared by generals and defenders.
- Scenario 009: the general is sent towards the hole, a zombie walks into reach, two blows later it is gone and the bounty is paid.
- Unit tests: reach, strike cadence, kill and bounty, no chase, striking on the march, not noticed by shamblers.

### 10. Every seat is paid, and a seat barred by the hole says so

- With two players, every zombie defeated pays both purses, and both can recruit again. A seat whose general stands inside the ring around the hole shows a red hole-and-ring sign beside its dimmed recruit control, so a full purse that cannot be spent explains itself.
- Introduces: the `hole` icon and the sign at the seat. No new state.
- Scenario 010: two seats spend their purses, three kills pay both, both are barred by the hole with the sign showing, both step out and recruit a third sentry. Scenario 006 gains the sign in its hole step.
- Unit tests: none new (bounty to every purse is covered in slices 7 and 9; the sign is drawn from `recruitBlocked`, covered in slice 6).

### 11. Zombies hunt the general

- A shambler that notices a general within 90 units goes for them. One alone is cut down in time; one that holds on for 12 ticks carries the general back to their HQ, out of action for 100 ticks: faded, deaf to orders, unable to post anyone.
- Introduces: `outUntil` on generals, `noticedGeneral`, the `out` reason on the recruit control. Generals' constants move to `generals/rules.ts`.
- Scenario 011: the general stands on the hole, is surrounded, caught and carried home, and is back in action 10 seconds later. Scenarios 004, 006, 009 and 010 change because zombies now come for generals.
- Unit tests: notice range, approach, one zombie cut down in time, two catch the general, orders and recruiting refused while out, nearer of HQ and general.

### 12. Archers

- A second defender at each seat: an archer for 8 coins, who never leaves his post and shoots a zombie within 180 units of it, one arrow every 15 ticks. His range is a dashed circle; a dotted line shows his aim.
- Introduces: `kind: 'archer'` on `defender/recruited` and `defenders[]`, a recruit control per kind, `archerTarget`.
- Scenario 012: both defenders on offer, an archer posted, he takes aim, the zombie is shot down. Every battle baseline changes: the rail has a second recruit control.
- Unit tests: target choice, cadence, never moves, zombies still flee him, cost and refusal.

### 13. Waves and victory

- Zombies come in five waves (10, 14, 18, 22, 26 zombies, one every 40, 32, 26, 20, 14 ticks) with a lull of 200 ticks between; every seat shows the wave. When the last wave is out and no zombie stands, the battle is won: a gold frame, and each seat offers a new game.
- Introduces: `waves`, `wave`, `waveLeft` in state, the `won` phase, an optional `waves` on `game/created` (`?waves=n` opens a shorter battle), the wave marker.
- Scenario 013: a one-wave battle; the general hunts down all ten zombies; the battle is won at tick 953; a new game is a full battle. Scenario 003 now shows the second wave beginning; 004, 007 and 011 are retimed.
- Unit tests: the wave schedule, the lull, the end of the last wave, the three conditions for winning, `waves` validation.

### 14. Runners

- Tier 2: a runner moves 1.5 units a tick and notices at 140 units; its bounty is 3 coins. Every third zombie of the second wave is one, and later waves have more. It is yellow where a shambler is green.
- Introduces: `kind` on zombies, the `TIERS` table, a `mix` of kinds for each wave, an optional `firstWave` on `game/created` (`?from=n` opens a battle that begins with wave n), `firstWave` in state.
- Scenario 014: a battle from wave 2; the third zombie out is a runner; it covers 60 units while a shambler covers 48; it notices the general from more than 90 units away and is cut down for 3 coins. Scenarios 004 and 007 become battles of the first wave alone (`waves=1`) and are retimed, so that later tiers do not change them again; 011 shows a runner in its last step.
- Unit tests: the runner's numbers, the mix of each wave, emerging in order, speed, notice range, bounty, `firstWave` validation and a battle begun at a later wave.

### 15. Ditches

- A seat chooses the ditch at its rail and taps the field: for 5 coins a ditch is started from its general towards the tap, 40 to 260 units long. It is dug at 2 units a tick, shown growing from the general's end along a marked-out line, and once finished slows any zombie within 14 units of its line to 0.4 of its speed.
- Introduces: `works[]` in state (each with its two ends, `startedAt` and `doneAt`; how much is built is derived from the tick), `work/started`, the staging of a work at a seat beside the staging of a general, the reach circle, and a seat rail in two rows (what the seat has; what it can do) to make room for the controls to come.
- Scenario 015: the ditch on offer, chosen (control lit, reach circle), started (marked out, 5 coins paid), half dug, finished, and a zombie in it crawling at 0.48 a tick while one outside walks 1.2. Every baseline with a taken seat changes: the rail is in two rows and, in battle, has the ditch control.
- Unit tests: where a work ends, the built fraction, distance to a segment, the slow-down in and out of a ditch and before it is finished, `work/started` and its refusals.

### 16. Walls

- A second work at each seat: a wall for 8 coins, 40 to 200 units, raised at 1 unit a tick. No zombie crosses a finished wall: a wanderer turns away; one with a target or a threat follows the wall to the nearer end and goes round.
- Introduces: `kind: 'wall'` on works, `wallStopping` and `slideAlong` (a zombie keeps 19 units from a wall's line), the wall control and drawing.
- Scenario 016: the wall chosen (reach 200), half built, finished across the way to the headquarters; a zombie that has noticed its prey beyond the wall follows it down to the end, comes round and reaches the headquarters. Every battle baseline changes: the rail has the wall control.
- Unit tests: the wall's numbers, standing only when finished, what stops a step, sliding to the nearer end, a second wall closing the way, a wanderer turned back, going round to a headquarters, `work/started` for a wall.

### 17. Sealed works crumble

- A wall that, on the tick it is finished, leaves some headquarters out of the zombies' reach crumbles at once; its rubble lies there for 100 ticks.
- Introduces: path-finding over the walls (`cutOff`: a flood of 10-unit squares from the hole), `stepWorks` as the first part of a tick, `rubble[]` and `worksStarted` in state, the rubble drawing; a tap on a general falls through to the field while a work is being placed.
- Scenario 017: three seats each raise one side of a triangle round the hole; at tick 385 one stands, at 386 the other two are finished and the first of them crumbles, at 486 the rubble is gone.
- Unit tests: `cutOff` on an open field, behind one wall, with the hole ringed, with a wide and a narrow gap, with one headquarters boxed in against the edge; crumbling on the tick, the order when two finish together, a wall that seals nothing, rubble cleared.

### 18. Net-throwers

- A third defender for 6 coins: from his post he nets the nearest free zombie within 140 units, 30 ticks after picking it; a netted zombie neither moves nor attacks for 60 ticks and is drawn under a net.
- Introduces: `kind: 'netter'`, `heldUntil` on zombies, `netTarget`, the net-thrower's control and drawing.
- Scenario 018: a net-thrower posted, picking his mark, the zombie netted and still in the same place 59 ticks later, then free while the next is held. Every battle baseline changes: the rail has the net-thrower's control.
- Unit tests: his numbers, target choice (nearest, free, kept), the throw and the hold, a second zombie netted meanwhile, a netted zombie's attack broken off, cost.

### 19. Flamethrowers

- The fourth defender, for 12 coins (a purse starts with 10): from his post he turns to the nearest zombie within 110 units and every 8 ticks burns every zombie in a cone 30 degrees either side of it. The cone is drawn while he has a zombie to burn.
- Introduces: `kind: 'flamer'`, `inFlame` (a dot product against the cosine of the angle, so no trigonometry), the flamethrower's control and drawing.
- Scenario 019: the general earns the twelfth coin, a flamethrower is posted, a wounded zombie burns, then two in the cone are burned by one burst. Every battle baseline changes: the rail has the flamethrower's control.
- Unit tests: his numbers, who is in the cone (inside and outside the angle, behind, beyond, on the post), turning to the nearest, the burst and its cadence, a shambler caught before it runs out, cost.

### 20. Stalkers avoid death sites

- Every zombie struck down leaves a death site (a cross in a ring of 50 units) for 600 ticks. Tier 3, the stalker (1.6 units a tick, notices at 160, bounty 4, violet), will not step inside the ring: a wanderer turns, one with a target goes round. Stalkers are every third zombie of waves 3 and 4 and two in three of wave 5.
- Introduces: `graves[]` in state (written by `woundZombies`), `kind: 'stalker'`, `dreads` on a tier, `graveStopping` and `skirt`, the death site's drawing.
- Scenario 020: a battle from wave 3; the general cuts a zombie down and steps back so the death site lies in a stalker's way; the stalker comes to the ring, walks round it without once stepping inside, and is cut down. Every baseline in which a zombie has been defeated changes: its death site is drawn. A zombie other than a shambler no longer turns pale green while attacking.
- Unit tests: the death site's numbers, where and when one is left, forgetting, what stops a step, the step round, the stalker's numbers and place in the waves, a wanderer turned back, going round to a headquarters, a general out of reach on a death site.

### 21. Brutes attack defenders

- Tier 4, the brute (10 health, 1.3 units a tick, notices at 140, bounty 6, rust-red and big), walks up to a defender it notices and strikes him every 20 ticks. Defenders have health (sentry 4, flamethrower 3, archer and net-thrower 2), shown as a red ring once hurt, and are gone at 0. A full battle is now seven waves, one new tier a wave; brutes are every fourth zombie of wave 4.
- Introduces: `kind: 'brute'`, `fights` on a tier, `health` on defenders, `recruited` in state (defender ids no longer come from how many stand), waves 6 and 7, the wounds ring.
- Scenario 021: a battle from wave 4; a brute comes for a sentry, hurts him twice and is cut down for 6 coins; a second brute finishes him; the next recruit is d2. Baselines of 003, 005, 006, 009-012, 014 and 020 change: the wave marker reads `n/7`.
- Unit tests: the brute's numbers and place in the waves, approaching where a shambler runs, the reach and cadence of its blows, a defender struck down, defender before headquarters and general, the duel with a sentry and with an archer, defender health by kind, ids after a death, seven waves.

### 22. Diggers fill ditches

- Tier 5, the digger (1.3 units a tick, notices at 140, bounty 4, earth-brown), walks to a finished ditch it notices and fills it in: a spadeful every 20 ticks, three to a ditch, drawn filling from its near end. Diggers are the first zombie of wave 5 and every fourth after.
- Introduces: `kind: 'digger'`, `razes` on a tier, `health` on works, `noticedWork`, `nearestOnSegment`, the fill drawn on a ditch.
- Scenario 022: a battle from wave 5; a ditch is dug; a digger notices it, walks in, and with three spadefuls it is gone. No other baseline changes.
- Unit tests: the nearest point of a segment, which work is noticed, the digger's numbers and place in the waves, the walk to the ditch, what it ignores, the three spadefuls and the ditch gone, ditch before headquarters and defender before ditch, two diggers.

### 23. Breakers break walls

- Tier 6, the breaker (1.3 units a tick, notices at 140, bounty 4, stone-grey), walks to a standing wall it notices and breaks it down: a blow every 20 ticks, five to a wall, drawn as breaches along it; the fallen wall leaves rubble for 100 ticks. Breakers are the first zombie of wave 6 and every fifth after.
- Introduces: `kind: 'breaker'`, rubble for a wall broken down, the breaches drawn on a wall. The walk and the blows are the digger's (`razes`).
- Scenario 023: a battle from wave 6; a wall is raised; a breaker notices it, walks up, and with five blows it is rubble, cleared 100 ticks later. No other baseline changes.
- Unit tests: the breaker's numbers and place in the waves, the walk to the wall and where it stops, what it ignores, the five blows, the rubble and its clearing, walking through afterwards, keeping the wall's clearance.

### 24. Ladder zombies

- Tier 7, the ladder zombie (1.3 units a tick, notices at 140, bounty 4, dark teal), walks to a standing wall it notices and stands 20 units from it, holding a ladder over it. A zombie the wall stops on its way to a target follows the wall to the ladder, climbs over from within 30 units of it and carries on; a wanderer at the ladder wanders over. Ladder zombies are the first zombie of wave 7 and every fifth after, so every wave now brings a tier.
- Introduces: `kind: 'ladder'`, `bridges` on a tier, `laddersUp` (derived from the zombies and the standing walls each tick; nothing new in state), `crosses`, `ladderOver`, `climb`, `atLadder`, the ladder's drawing.
- Scenario 024: a battle from wave 7; a wall is raised between the general and the hole; a ladder zombie takes its place at it; a digger after the general follows the wall to the ladder, is seen on the wall, comes down the far side and is cut down. The last baseline of 023 changes: the seventh wave has just begun there, and its first zombie is now a ladder zombie.
- Unit tests: the ladder zombie's numbers and place in the waves, the walk to the wall and staying there, what it ignores, which ladders are up (walking, netted, away from a wall, another kind), segments crossing, the nearest ladder over a wall, the reach of a ladder, the step along the wall and the step onto it, climbing from both sides, the wall closed again without the ladder, wanderers at and away from the ladder.

### 25. Drag the general

- A finger put down on a general and lifted elsewhere orders them there: the same `general/ordered` as the two taps, recorded once, when the finger is lifted. A dashed line in the seat's colour runs from the general to the finger meanwhile. Lifted while still on the general (31 units), it is a tap. Each finger is followed by its own pointer id, so players drag at the same time.
- Introduces: `dragAim`, the aim line (staging, like a chosen general: not in the game), `touch-action: none` on the table so the browser never takes a touch for a scroll or a zoom. No new event.
- Scenario 025, driven with real touches (two fingers down at once): one drag in progress, two at once, one finger lifted and its general ordered while the other still drags, both arrived, a slipped tap that orders nothing, and tap-then-tap as before. No other baseline changes.
- Unit tests: `dragAim` on the general, at the edge of the ring, beyond it, rounding.

### 26. Pause and abandon

- A pause control at every taken seat. Paused, the simulation does not move, orders are refused, a pause sign lies over the field, and every seat offers carry on and a flag. The flag asks that seat alone to confirm (yes or no); yes abandons the battle, which is then over with no winner and offers a new game.
- Introduces: `game/paused`, `game/resumed`, `game/abandoned`; `paused` in state and the `abandoned` phase; `advanceTo` standing still while paused; `BattleClock.hold`; the question at a seat as staging; the pause sign and the grey field.
- Scenario 026: two seats; one pauses (the clock is asked for 50 ticks and nothing moves), the other carries on; a pause again, the flag, the question at one seat only, no, the flag again, yes, abandoned, a new game. Every baseline of a battle in progress changes: the rail has the pause control.
- Unit tests: pausing at a tick, standing still, who may pause, orders refused, sitting down while paused, resuming by another seat, the same battle as one never stopped, abandoning and its finality, the clock held across a short pause.

### 27. Reload in the middle of a battle

- The disruption scenario: a reload during a busy battle with every kind of defender and work on the field brings back exactly the same battle, running or paused.
- Introduces: nothing. The battle has been replayed from its events since slice 3; this slice is the proof that it still is, now that there are seven tiers, four defenders, two works, death sites, rubble and a pause. Had the scenario found a difference, the fix would have landed with it.
- Scenario 027: four seats, a battle from wave 6; by tick 300 a sentry, an archer (hurt), a net-thrower, a flamethrower, a ditch and a wall, 21 zombies of five kinds, four death sites, a general on the march. Reload: the whole state is equal and the field is drawn element for element as it was. On to tick 465, paused, reloaded again: paused, equal. Carried on to tick 480: the wall's breaches and the purses are those of the uninterrupted battle. What a seat had chosen but not placed is staging and is not kept.
- Unit tests: none new (`createReducer` against `reduce`, and a battle paused and resumed against one never stopped, are already pinned).

### 28. Six seats

- Before anyone sits, a control over the hole lays the table for six (a second seat on each long edge) or back for four; `?seats=6` does the same from the address. The new headquarters mirror the first on their edge, so all six are 650 units from the hole and the first four stay put. A new game keeps the layout.
- Introduces: `SIX_LAYOUT`, `layoutOf` (the table draws the seats the game was created with, not a constant), the `seats` option read when a game is created, `hqPosition` for two seats on a long edge, the `seats4` and `seats6` icons. No new event: the layout has been on `game/created` since slice 1.
- Scenario 028: the control on a table for four; tapped, six seats; all six sit and their headquarters are measured; a battle for six in which both new seats recruit from their own purses and all six rails fit; abandoned from a new seat, and the new game is for six again. The baselines of an empty table change (the first step of 001, 002 and 008, and the new game that ends 004, 013 and 026): it shows the control.
- Unit tests: the six positions and their distance from the hole, three or more seats spread evenly, `layoutOf`, a game created with six seats.

### 29. Responsive table

- A second control on the empty table says how big the screen is, 27 or 55 inches; the browser remembers it (`?diag=n` still sets it once from the address). Everything a finger must hit is 12 mm on that screen and never under 44 pixels, so on a 27 inch screen with 4K pixels the seat controls are 77 pixels where a 55 inch one has 44. The field scales with the viewport, and the table follows a resized window.
- Introduces: `DIAGONALS`, `otherDiagonal`, `writeDiagonalInches`, the `screen-small` and `screen-large` icons, `seats` and `diag` among the options taken out of the address once read.
- Scenario 029, run at 1920 by 1080 and again at 3840 by 2160 (the `table-4k` project): the 55 inch table, the control tapped for 27 inches, a battle for six with all 42 rail controls measured, and a reload that remembers the size; the fit check passes at every step of both. The baselines of an empty table change again (001, 002, 008, the new games of 004, 013 and 026, and three steps of 028): it shows the control.
- Unit tests: the two sizes and switching between them, the control size at both resolutions for both screens.
- Not done: a screen that is not 16:9 still letterboxes the field while the rails keep to the screen's edges (open question G-6).

### 30. Research

Slices 30 to 34 answer prompt 10: make the battle more balanced, challenging and fun by letting the players earn what they field.

- A seat starts with sentries alone. Archers come on offer with wave 2, ditches with wave 3, walls with wave 4, net-throwers with wave 5 and flamethrowers with wave 6; a seat learns one for coins from a research panel in front of it, which also names each kind and lists its properties. A kind's control is at the seat only once it is learned.
- Introduces: the `research` feature (`KINDS`, `LEARN`, `INFO`, `knows`, `researchBlocked`, `researchReady`, `reduceResearch`, `ResearchPanel.svelte`), event `kind/learned`, state `research` and `researchOff`, the `research` option read when a game is created, the `research` and `lock` icons.
- Scenario 030: sentries alone at the start; the panel opens on the archer, waiting for wave 2; the sentry's tab; wave 2 brings the archer on offer and the control counts it; learned for 10 coins, the archer control appears; an archer is posted.
- Scenarios 001 to 029 are about the rules they were written for, so they are battles without research (`openTable` asks for `research=off` unless told otherwise) and their baselines do not change.
- Unit tests: what a seat knows with and without research, the order kinds come on offer, every reason research is blocked or refused, that a kind cannot be recruited or built before it is learned, one seat's research being its own.

### 31. Supplies run out

- Defenders do not last for ever: besides health, each has a supply that every blow, arrow, net or burst takes one from (24, 20, 8 and 30), and leaves the field when it is spent. What is left is drawn as a pale ring about a defender who has used some, and the research panel lists each kind's supply.
- Introduces: `supply` on a defender, `SUPPLY`, `Supply.svelte`. No new event.
- Scenario 031: a net-thrower fresh (no ring), after his first net (ring, 7 left), with one net left, and gone after the eighth while its zombie is still held.
- Baselines changed where a defender who has struck, shot, thrown or burned is on screen (007, 012, 018, 019, 021, 027) and where the panel lists a supply (030). The story of 027 changed after tick 300: its archer shoots his twentieth arrow and leaves, so fewer zombies fall and three defenders stand at the end.
- Unit tests: each kind's supply going down with each use and not otherwise, the last use still counting, the defender gone after it.

### 32. Improve the defenders

- Once a seat knows a kind of defender, its panel offers improvements to it for coins: more health, a larger supply, harder or faster blows, longer range or a longer hold (ten in all, two or three a kind). Each changes one property and says from what to what; it holds at once for the seat's defenders on the field.
- Introduces: `IMPROVEMENTS`, `stat` (a kind's number as it stands for a seat), `improvementBlocked`, `describe`, `effect`, event `improvement/bought`, the `up` icon, `--text` (text sized for the screen). The panel is laid out in two columns so that it stays clear of the neighbouring seat. The defender simulation, the recruit reducer and the range, supply and wound drawings take their numbers from `stat`.
- Scenario 032: an archer posted; the archer tab lists three improvements; longbows bought, the range circle grows and he aims at a zombie more than 180 units off; full quivers bought, and the archer on the field goes from 4 arrows to 19 of 35.
- Scenario 030 changes: its control counts the improvements a fresh purse can buy, and the panel opens on the sentry.
- Unit tests: every improvement changes a number its kind has; each one's effect in the simulation; one seat's improvements not reaching another's defenders; the top-up of defenders on the field; every reason a purchase is blocked or refused.

### 33. Improve the works

- The same for ditches and walls: deep ditches (slow to a quarter), lined banks (6 spadefuls), thick walls (10 blows), long walls (300 units). Health is added to the seat's works already on the field.
- Introduces: four more entries in `IMPROVEMENTS`; `workEnd` and `paceAt` take the seat's own length and slowing; the ditch and wall drawings take the health a new one has.
- Scenario 033 (seed 42, begun at wave 5, where a lone general earns enough): the wall on offer for 15; learned, with two improvements listed; long walls bought; the reach circle 300 units wide; a wall begun that runs 300 units.
- Unit tests: each work improvement in the reducer or the simulation, the top-up of standing works, another seat's works untouched.

### 34. Hungry zombies

Slices 34 and 35 are the balance prompt 10 asked for. They were set from battles played by scripted players (`src/lib/game/balance.ts`, landed with slice 35): a careless seat that leaves its general at home and posts sentries only, and a careful one that keeps a line in front of its headquarters, learns each kind as it comes, and sends its general at raiders. Before these slices no battle ended: zombies wandered, most never met a defender, and nobody earned anything.

- A zombie wanders for 300 ticks after it comes out, then marches on the nearest standing headquarters until something in its notice range takes its attention; its eyes are amber while it marches.
- Introduces: `born` on a zombie, the mood `hunt`, `HUNGER`, `nearestHq`, the `hunger` option read when a game is created (`hungerOff` in state).
- Scenario 034 (one wave, nobody posted): all wandering at tick 309; the first hungry at 310; marching straight at 350; the whole wave marching at 670; the headquarters noticed, struck, and lost at tick 961.
- Scenarios 001 to 033 were written around seeded wanderers (22 of them follow one past its 300th tick), so they are battles without hunger (`openTable` asks for `hunger=off` unless told otherwise, G-19) and their baselines do not change.
- Unit tests: the tick a zombie is born on, the nearest standing headquarters, wandering until 300 ticks and marching after, a march drawing nothing from the wander stream, noticing a headquarters or a defender on the march, going round a wall, wandering on when no headquarters stands, and in a battle created without hunger.

### 35. The table sets the horde

- Each wave is half as large again for every seat taken after the first, and comes as much faster; a bounty is shared equally between the purses in whole coins, what does not go round being kept for the next. So each headquarters has as much to do at a full table as a lone player has, and no table is richer than another for the zombies it meets.
- Introduces: `horde`, `waveSize`, `waveEvery`, `waveSize` and `spoils` in state; the scripted battles `src/lib/game/balance.ts` (`play`), with one seed pinned by `balance.test.ts`.
- Scenario 035 (three seats, one wave, with hunger): twenty zombies, the third out at tick 50; the first bounty of 2 kept because it does not go round three purses; the second shared, 1 each and 1 kept; the third leaving nothing over; the whole wave out at tick 390 with every purse at 16.
- Scenarios changed, each a battle with more than one seat: 010 (fifteen zombies for two seats; six fall by tick 320 and their 12 coins are shared, 6 each; the bottom general stands at (740, 600), where the larger wave does not catch them), 027 (rewritten: 75 zombies for four seats; a shared bounty does not buy every kind at once, so the battle has a sentry, an archer and a net-thrower, then a flamethrower, with generals caught and defenders killed), 029 (nine zombies out at tick 100 for six seats, not three), and baselines only in 017, 025, 026 and 028 (more zombies on the field).
- Unit tests: the horde for one to six seats, a wave's size and pace, the seats counted when the battle starts and when a wave begins, the order of kinds in a larger wave; a bounty paid whole to a lone seat, shared in whole coins with the rest kept, and never lost; scripted battles lost by careless seats and won by careful ones.
- The prices, supplies and bounties were tried against the scripted battles and left as they were (docs/rules.md, Balance).

### Slice 36: Research is shared

- Player-visible: what one seat learns or improves, every seat has; research costs about three times what it did.
- Rules: RQ-28. `research` in the game state is one list for the table. A game can be created with a different starting purse (`?purse=n`, G-21).
- Scenario 036: two seats, one pays for the archer and the other for longbows, and both have both. Scenarios 030, 032 and 033 start with larger purses at the new prices.
- Unit tests: a kind learned by one seat is known and can be posted by another; an improvement reaches every seat's defenders and works; every price; the starting purse; scripted battles.

### Slice 37: Each recruit costs more

- Player-visible: a seat's second sentry costs 6 coins and its third 7, while its first archer still costs 8; the next wave brings the prices back.
- Changed by prompt 32 (RQ-64): the next wave no longer brings the prices back; they rise for the whole battle. The last step of scenario 037 now shows the sentry at 7 and the archer at 12 after wave 2 has begun (its baseline `003-next-wave-first-prices` is replaced by `003-next-wave-same-prices`). `game/created` may carry `prices: 'waves'` (`GameState.pricesFall`) for prices that fall back, which scenarios 041, 042 and 044 ask for so that their stories stand (G-29). Unit tests: the price standing across the wave and rising again after it; falling back only in a battle created so.
- Rules: RQ-29. The game state counts each seat's recruits of each kind in the current wave. A game can be created with flat prices (`?prices=flat`, G-22).
- Scenario 037: two sentries and two archers at rising prices, the other seat's prices untouched, and the first prices again at wave 2.
- Unit tests: the price of each kind as it rises, by kind and by seat; a mixed line cheaper than a line of one kind; the purse short at the risen price; the fall at the next wave; flat prices; scripted battles.

### Slice 38: The research panel keeps to its own zone

- Player-visible: with neighbours at the table, a seat's research panel lies over its own headquarters and off the other seats' rails, headquarters and panels.
- Rules: RQ-30. `src/lib/features/research/placement.ts` places the panels from the seats taken and the size of the screen.
- Scenario 038: one seat alone (panel in the middle of its rail), then four seats with all four panels open and none on another's zone.
- Unit tests: where a rail, a headquarters box and a panel lie; no move alone or with distant neighbours; the moves at a shared corner; tables of four and six clear of each other and on the screen; no move when none would clear.

### Slice 39: Waves are announced

- Player-visible: when a wave begins, a banner beside the hole names it and the zombie it introduces, with its picture, facing each side of the table that has a player.
- Rules: RQ-31. The game state records the tick the current wave began.
- Scenario 039: wave 1 and the shambler for two seated edges, the banner gone after 60 ticks, wave 2 and the runner at tick 588.
- Baselines changed: every earlier step taken in the first 60 ticks of a wave now shows the banner (35 images in scenarios 003, 005, 006, 010, 016, 023, 025, 030 to 032 and 035 to 038).
- Unit tests: the newcomer of every wave; a name for every kind; the 60 ticks of the first wave and of a later one; nothing before or after the battle; a battle begun at a later wave.

### Slice 40: Sentries and troopers

Landed in two commits.

- Player-visible (first commit): the defender who guards a post is called a sentry, in the research panel and on his controls. Nothing about him changes. The kind is `sentry` in events and state; a battle saved before this slice no longer replays its recruits. Scenario 030 names the sentry; the scenarios, baselines and tests that said swordsman say sentry.
- Player-visible (second commit): a trooper, the cheapest defender at 3 coins and known from the start, who marches on the nearest zombie wherever it is and leaves with his eighth blow.
- Rules: RQ-32. `trooper` is a kind of defender; `nearestZombie` picks his quarry.
- Scenario 040: the trooper on offer and in the research panel, recruited for 3 coins, marching 132 units in 60 ticks after a zombie that runs from him, four zombies cut down by tick 359, and gone with his eighth blow.
- Baselines changed: every image with a seat in a battle (the rail has a trooper control, and its controls are set a quarter closer so that nine fit); the research panel has seven tabs. Scenario 029 counts 48 controls for six seats.
- Unit tests: his price against the others, the nearest zombie however far, his march, reach and cadence, standing where the last one fell, turning to a nearer zombie, leaving with the eighth blow.

### Slice 41: Ditch diggers

- Player-visible: a ditch is no longer tapped onto the field. The ditch's control recruits a ditch digger for 5 coins, who walks to the nearest corner of the rings round the hole and digs a ditch along his ring, a stretch at a time, stepping out a ring where the ground ahead is dug or the circle would close, and leaving after 12 stretches or at the field's edge. Zombies do not run from him: they go for him, and two blows kill him. The rail looks as it did (same icon, price and place). Walls are still started by the general; wall builders are slice 42.
- Rules: RQ-33 to RQ-39 (the name and kind, the rings and their 24 stretches, moving outward and never closing a circle, 12 stretches for half a rotation, every zombie going for him, the unfinished stretch going with its dead digger, the ditch's improvements listed under him). `ditcher` is a kind of defender and `isBuilder` tells him from the fighters; `src/lib/features/works/rings.ts` holds the rings (`corner`, `onField`, `nearestCorner`, `wholeRing`, `stretchFree`); a defender and a work may carry a `ring` and a `sector`; `stepDitcher` is his tick, `noticedBuilder` finds him for a zombie and `withoutOrphans` clears the stretch of one struck down. In research the kind `ditch` is `ditcher`, and lined banks change the stat `fill`. `work/started` with a ditch is refused. No new event.
- Scenario 041: a ditch digger recruited, walking to his corner, his first stretch being dug and then done, a second digger who comes to dug ground and moves outward, a digger killed by a zombie and his unfinished stretch gone with him, and a digger leaving the field. Scenarios 015, 022, 027, 030 and 033 are rewritten around the troop, each keeping what it was written to show.
- Baselines changed: 041 is new (sixteen). 015: all six replaced by seven, since the steps about the chosen control and the reach circle gave way to the recruit, the marked-out stretch and an unfinished stretch that does not slow. 022: all five redrawn, two under new names (three stretches dug; one stretch filled in, leaving a gap), since the ditch is now a digger's stretches. 027: all four redrawn, since the right seat recruits a ditch digger instead of tapping a ditch and the battle goes differently from there (the flamethrower is posted at tick 365, not 350). 030 and 033 changed in words only (`ditcher` for `ditch`); their baselines are untouched. Fourteen images in 006, 009, 010, 011, 019, 020 and 035 differ in the ditch's control alone: it is a recruit control now, so it is dimmed like the others while the seat's general stands inside the ring round the hole, where nobody can be recruited.
- Unit tests:
  - `rings.test.ts`: the rings 220 units out and 70 apart with 24 stretches; corners on whole units, clockwise, coming round again; the field 20 units inside every edge; the four inner rings whole; the nearest corner, never inside the innermost ring and a ring further in where the nearest is off the field; a stretch not free where a ditch lies or is being dug, free for the other kind and whatever works are on no ring; the last open stretch of a whole ring never free, and every open stretch of a ring that leaves the field free.
  - `ditcher.test.ts`: his cost, health, supply and place on the rail; recruited at the general bound for the nearest corner, the next a coin dearer, and every reason he is not; the walk at 2.5 units a tick and the stretch begun on the tick he arrives; standing at the end of what is dug and going on from the far corner on the same tick, one stretch the poorer; 12 stretches and gone, the ditch staying; moving outward at dug ground, building and spending nothing; never closing a ring; two at one corner on one tick; leaving where the field ends ahead or outward; going on when his stretch is gone from under him; the other defenders, and a field without him, as they were.
  - `builders.test.ts`: a builder no threat and a fighter no builder; zombies walking up to him and not away; the first blow 20 ticks after reaching him, the second killing him; his unfinished stretch going with him and nothing else, and `withoutOrphans` keeping finished stretches, stretches with a builder at them and works on no ring; a zombie stepping and striking on one tick with its wind-up kept while he is in reach, and winding up again for one who got away; the nearest of a digger, a general and a headquarters; running from a fighter all the same; a brute taking him as prey from 32 units but a fighter first; a digger zombie filling a finished stretch and ignoring one being dug.
  - Changed tests: research (the ditch digger on offer from wave 3 for 30 coins, his properties, lined banks adding to every ditch dug or being dug and nothing to the diggers, deep ditches), works (walls only; an order for a ditch refused), and the defender and brute tests that list the kinds.

### Slice 42: Wall builders, and zombies find their way

- Player-visible: a wall is no longer tapped onto the field. The wall's control recruits a wall builder for 8 coins, who works the rings round the hole as the ditch digger does, raising wall at 1 unit a tick, never closing a ring, leaving after 12 stretches. Zombies go for him, and two blows kill him. Hungry zombies no longer stand at a curved wall or go round and round inside it: they walk the way out through the gap, between the rings and on to a headquarters, or over a ladder where that is shorter. A zombie does not go for a general or a builder that a wall hides. The rail looks as it did (same icon, price and place), except that the wall's control is now dimmed like the other recruit controls while the general stands inside the ring round the hole.
- Rules: RQ-40 to RQ-45 (the wall builder and what he takes over from the wall, no ring of wall ever closed and what is left to the sealed-works rule, the way-finding and its squares, line of sight, ladders as ways, the wall's improvements). `waller` is a kind of defender; `stepBuilder` (once `stepDitcher`) is the tick of both builders. `src/lib/features/works/paths.ts` is rewritten: `openSquares` (squares of 5 units, open a berth of 24 from every wall or within reach of a crossing), `distances` (a search by buckets over whole-number costs, 5 and 7), `cutOff` on the same squares, `waysOver` (kept until walls or ladders change), `wayTo` and `wayPoint`. In `zombies/sim.ts` the ways are worked out only while a wall stands; `follow` steps along them to a headquarters, and `seen` leaves out what a wall hides. In research the kind `wall` is `waller` and long walls changes the stat `supply`. Removed: the event `work/started`, `reduceWorks`, the chosen work at a seat with its reach circle, `workEnd`, and a wall's cost and lengths. No new event.
- Scenario 042: two wall builders recruited at one corner, the second moving outward, a third on the far side, the first leaving after 12 stretches, the ring left one stretch short of closed, a builder struck and killed by a runner with his unfinished stretch gone, and a hungry zombie walking out by the gap, between the two walls and across the field to the headquarters. Scenarios 016, 017, 023, 024, 027, 030 and 033 are rewritten around the troop, each keeping what it was written to show; the crumbling stretch is shown in 017.
- Baselines changed: 042 is new (ten). 016: all five replaced (the builder recruited, his stretch half built and finished, a hungry zombie rounding the end of four stretches of wall and reaching the headquarters). 017: all four replaced (two seats' builders raise an arc of the fourth ring from the top edge to the bottom; the stretch that completes it crumbles). 023: all six redrawn under their old names (the wall is a builder's stretches). 024: six replaced by five (a marching stalker comes to the ladder, climbs and goes on; the last step, the general cutting the climber down, is gone, since nobody goes for a general behind a wall). 033: all five redrawn, two under new names (a builder recruited with 18 stretches and beginning his wall, where the reach circle and a 300-unit wall were). 027: all four redrawn, since the bottom seat recruits a wall builder instead of tapping a wall and the battle goes differently from there. 030 changed in words only. Twelve images in 009, 011, 019, 020 and 035 differ in the wall's control alone: it is a recruit control now, dimmed while the seat's general stands inside the ring round the hole.
- Unit tests:
  - `paths.test.ts`: squares of 5 units and the berth of 24; the edge of the field left out; a crossing opening the squares of its own wall only; distances of 5 and 7, none where no way leads, and round a wall; a closed ring cutting every headquarters off, a ring with any one stretch open cutting off nobody, two rings with a stretch open in each; the closing stretch crumbling; the ways kept for the same walls and crossings; `wayPoint` round the end of a wall, nothing at the door or where no way leads, and off a wall first for one standing against it.
  - `waller.test.ts`: his cost, health and supply; recruited at the general bound for the nearest corner; 1 unit a tick, standing at the end of what is built; 12 stretches and gone, the wall standing; moving outward at a wall and taking no notice of a ditch; never closing a ring; a stretch the poorer for one that crumbled.
  - `ways.test.ts`: a hungry zombie out of a ring by its one open stretch and on to the headquarters; the way between two rings; marching straight while no wall stands; over a ladder out of a closed ring; no going for a general, a builder, a brute's defender or a digger's ditch behind a wall, and running from a defender all the same; a headquarters noticed through a wall; two rings of wall and sixty zombies stepped for 300 ticks within twelve times what the open field takes.
  - Changed tests: research (the wall builder on offer from wave 4, thick walls added to every stretch, long walls to every wall builder), works (no order for a work), pause, and the defender and brute tests that list the kinds. `works/reducer.test.ts` is gone with its reducer.

### Slice 43: Builders start where they are made

- Player-visible: a ditch digger or a wall builder starts building on the tick he is recruited, on the spot where the general stands, and works clockwise round the circle through that spot; the fixed rings and the walk to a corner are gone. Ground already dug (or walled) he walks for nothing. He never closes a circle: he goes 70 units outward and starts a new one, the ditch digger digging his way there, the wall builder walking. He leaves where his circle runs off the field. A ditch is a ditch as far as it is dug: it is drawn up to the digger, slows zombies and can be filled in from the first tick, and what a killed digger had dug of his stretch stays. A wall still stops nothing until its stretch is finished, and a killed wall builder's unfinished stretch still goes with him.
- Rules: RQ-46 to RQ-50 (the circle through the spot and the first tick; what counts as worked ground and the pace over it; when and how a builder moves outward and why only the digger builds the link; leaving at the edge; ditches effective at once, walls not). `src/lib/features/works/rings.ts` is rewritten: `turn` (a table of the 24 rotations, no trigonometry at run time, corners to a tenth of a unit), `outward`, `onField`, `worked`, `closes`. `src/lib/features/defenders/builder.ts` is new and holds `settle` (what a builder at a corner does, also called by the reducer on recruiting, which refuses a builder with no room) and `stepBuilder`. A builder carries `sx`, `sy`, `turned`, `lap` and `doing`; `ring` and `sector` are gone from defenders and works. In `works/rules.ts`, `builtPart` is the part of a work that counts (a ditch as far as dug, a wall when finished) and `withoutBuilders` replaces `withoutOrphans` (an abandoned ditch is cut to its dug part, an abandoned wall removed). No new event; `src/lib/game/balance.ts` and its results are untouched, since its seats recruit no builders.
- Scenario 041 and 042 are rewritten for the new rules (see the index); 015, 016, 017, 022, 023, 024, 027 and 033 are rewritten around builders who start where they are made, each keeping what it was written to show. `orderGeneral` in the e2e helpers sends a general to an exact point.
- Baselines changed: every image of the ten scenarios above that shows a builder or his work. 041: sixteen replaced by fifteen (two seats, four diggers). 042: ten replaced by fourteen (four builders). 015: seven replaced by six (the walk to the corner is gone, and the unfinished stretch that did nothing gives way to one that slows). 016, 017, 022, 023, 024 and 027: all redrawn under their old names, the builders standing and building elsewhere. 033: the last two redrawn. Untouched: 015's first image, 033's first three, and every scenario without a builder.
- Unit tests:
  - `rings.test.ts`: the 24 rotations bringing a start round again, corners to a tenth of a unit at the start's own distance from the hole; `outward`; the field 20 units inside every edge; `worked` for a ditch along the stretch, from another start, being dug, cut short, and not for the other kind; `closes` only with the other 23 worked.
  - `ditcher.test.ts` and `waller.test.ts`: the first stretch on the tick of recruiting at the general's own distance, from a tenth of a unit wherever the general was in his stride; no recruit and no cost where there is no room; worked ground walked at the building pace with the supply untouched, and built on beyond; two at one spot; moving outward at the last open stretch and after a whole lap walked, the digger's link dug for nothing and the wall builder's walked; leaving at the edge; 12 stretches of new work and gone; a digger whose stretch is filled in under him.
  - `builders.test.ts`, `works/rules.test.ts`, `diggers.test.ts`: `builtPart`; a zombie slowed in the dug part of a stretch and not beyond it; a zombie behind a digger falling behind in his trench while one behind a wall builder keeps up; a killed digger's trench staying as a finished ditch that ends where he stood, a killed wall builder's unfinished stretch going; a digger zombie noticing and filling a stretch being dug.
  - Changed tests: `ways.test.ts` and `paths.test.ts` (their circles of wall built from `turn`), research (long walls).

### Slice 44: AI players

- Player-visible: holding a seat's join control down (a tap still seats a person) offers that seat the two AI players, careless and careful, with their names facing the seat, and a cross to choose neither. An AI holds its seat as a person does and the table plays for it: its general walks, it recruits, learns and improves. Its rail shows a robot and its name, what it has, and the controls of the battle, but none to recruit or research. `/table/?ai=careful` (or `careless`, or a list such as `careful,careless,careful,careless` for the seats in order) starts a fresh game with those AIs seated and the battle running, for watching a whole battle without touching the table.
- Rules: the "AI players" section of [rules.md](rules.md), RQ-51 to RQ-54. The AIs are the scripted players of the balance: what a seat decides at a tick moved out of `play` in `src/lib/game/balance.ts` into `decide` (`src/lib/features/ai/players.ts`), which both use; the balance script prints the same tallies as before and `balance.test.ts` is untouched. `seat/taken` may carry `ai`; `SeatState` keeps it. No new event type: an AI's moves are the ordinary commands.
- How the table plays for them: `thoughts(state, upTo)` (`src/lib/features/ai/thinking.ts`) is a pure function of the recorded battle that gives the commands due at every thinking tick (every tenth) after the recorded one, in order. `Game.think` in the store appends them, one request after another; the table asks whenever the clock moves while the battle runs, and `__TABLETOP__.advance` asks before it records the clock, so a scenario's step past several thinking ticks decides at each in turn. Nothing is remembered outside the event stream, so nothing is decided twice after a reload.
- Scenario 044: the chooser at all four seats, a person seated by a tap, a careful and a careless AI seated and at work at tick 130, a reload, a pause from an AI's rail, then `?ai=careful&seed=1234&waves=1` won at tick 1250 across a reload at tick 400, and `?ai=careful,careless,careful,careless&seed=1234` lost at tick 2172 in the fourth wave.
- Baselines changed: 044 is new (ten). No other scenario changed.
- Unit tests:
  - `players.test.ts`: the careless AI (nothing at tick 0, a sentry at home from tick 10, four at most, the general never ordered); the careful AI (the order to its post at tick 0 and only once, two sentries at the post, the line of eight, learning before filling the line and never a builder, the general sent at a raider and back); nothing when paused, over or unseated; `parseAi` (one word for every seat of four and of six, lists, short lists and empty places, and everything that is no answer).
  - `thinking.test.ts`: none without AI seats; tick 0 and not twice, also when only the first command was recorded; every tenth tick after the recorded one, each stamped; seats in turn and a person's seat left alone; none while paused or over; stopping where the battle ends; the same battle whether the clock is recorded every 10 ticks, every 35 or once after 700; and a lone careful AI played this way ending exactly as `play(1234, 1, true)` does.
  - `seats/reducer.test.ts`: a seat taken by an AI (headquarters, general, purse, `ai` kept), a person's seat without it, an unknown AI refused, a taken seat refused either way, an AI seat starting the battle, `ai` forgotten when the seat is left.

### Slice 45: Packs take courage

- Player-visible: zombies are less afraid. One by itself runs only from a fighter within two thirds of its notice range and lets one further off be; one with at least two other zombies within 80 units of it does not run at all but goes for the fighter, walks up to him and strikes him as a brute does, and runs again when its numbers fall. Archers, net-throwers and flamethrowers, who stand at their posts, can now be brought down by the lower tiers.
- Rules: "Courage" in [rules.md](rules.md), RQ-55 to RQ-57. `COURAGE`, `fearRange` and `inPack` in `src/lib/features/zombies/sim.ts`; no new state on a zombie (a pack is counted afresh each tick, and only for a zombie that notices a fighter). `game/created` may carry `courage: 'off'` (`GameState.timid`) for a battle under the old rule.
- Scenario 045: the third wave at a table of four. An archer is posted beside a general four zombies are coming for; a stalker and a runner well inside their fear of him keep coming, having company; the stalker, left with one companion, runs; the runner strikes the archer at tick 318 and a second runner strikes him down at tick 400.
- Baselines changed: 045 is new (five). No other scenario changed: the scenario helper and the three scenarios that open the table by address ask for `courage=off` unless a scenario is about courage (G-25).
- Unit tests: `packs.test.ts` (what a pack is, each zombie counted by itself, a netted zombie no company; the fear ranges, a fighter beyond them let be, two zombies no pack; a pack going for a fighter, its blows, a sentry brought down, losing heart, the fighter before a headquarters and before a work, a builder no fighter, a hidden fighter; the battle without courage). Changed with the rule: the lone zombies of `defenders/sim.test.ts`, `diggers.test.ts` and `ways.test.ts` stand inside their fear; the one-sentry battle is won at tick 1173 with the headquarters untouched (it was 1474, with one blow taken); `balance.test.ts` and `thinking.test.ts` pin a lone careful seat winning seed 1234, which it used to lose.

### Slice 46: Pits

- Player-visible: a ditch is a pit. A zombie that walks into one is caught: it wanders the length of the pit, half sunk, and does nothing else, until a zombie that fell in before it is within reach to climb out over; the one stood on stays. Stretches that touch are one pit, in the rules and to the eye: the bank that was drawn across every corner is gone.
- Rules: "Pits" in [rules.md](rules.md), RQ-58 to RQ-60. `pits`, `pitAt` and `segmentDistance` in `src/lib/features/works/rules.ts`; the catching, wandering and climbing at the head of a zombie's tick in `zombies/sim.ts`. A zombie carries `fell` (the tick it fell in) and `climbed` only while it is in a pit; the mood `trapped` is new. `game/created` may carry `pits: 'off'` (`GameState.shallow`) for ditches that only slow.
- Scenario 046: one seat, the first wave. A ditch digger digs twelve stretches; a zombie following him is caught at tick 378 and by tick 605 has wandered round the corners into another stretch; two hungry ones march into the pit; a fourth walks in beside one of them at tick 981, climbs over it and is out at tick 1040, leaving three behind.
- Baselines changed: 046 is new (five). 015 (two), 022 (five), 027 (four) and 041 (ten) are redrawn where stretches of ditch meet: the bank across the corner is gone and nothing else differs. Their stories are unchanged, since the scenario helper asks for `pits=off` unless a scenario is about pits (G-26).
- Unit tests: `pits.test.ts` (`segmentDistance`; pits joining corner to corner, through a third, where they cross and as a stretch is dug, and staying apart at more than 14 units; a zombie caught and kept in, wandering the length of the pit and round a corner but not into a pit apart, doing nothing else, freed when the ditch is filled, a digger zombie not caught; climbing over an earlier zombie within reach, not out of reach, not over one in another pit or one that is itself climbing, along a joined pit, the one stood on staying, the climber free once out; shallow ditches). Changed with the rule: four tests about a ditch slowing a zombie that crosses it are played with shallow ditches, and the zombie behind a ditch digger is caught where it used to fall behind.

### Slice 47: Archers never run out

- Player-visible: an archer shoots for as long as he stands. He has no quiver and wears no ring for a supply; the research panel no longer lists his arrows. He is very slow instead: one arrow every 4.5 seconds where it was 1.5. The archer's improvements are now practice (every 3 s, 25 coins), longbows as before, and mastery (every 1.5 s, 40 coins).
- Rules: "Archers" and "Research" in [rules.md](rules.md), RQ-61 and RQ-62. `ARCHER.shootEvery` is 45 and his `supply` the 1 he keeps; `QUIVERED` in `src/lib/features/defenders/rules.ts` is the old archer. An `Improvement` may be marked `arrows: 'endless' | 'counted'`; `improvementsIn(quivers)` is the list a battle offers, and `stat`, `describe`, `improvement` and `improvementsOf` take the battle's `quivers`. Of two improvements to one number the later in the list holds. `game/created` may carry `arrows: 'counted'` (`GameState.quivers`) for a battle with the old archer.
- Scenario 047: a battle begun at the second wave with 110 coins. The panel tells the archer without arrows; one is learned and posted; his first arrow flies 45 ticks after he takes aim and takes nothing from him; practice is bought at tick 412 and his arrows come 30 ticks apart; mastery at tick 640; at tick 1025 he has loosed 21 arrows and stands at his post.
- Baselines changed: 047 is new (five). No other scenario changed: the scenario helper and the three scenarios that open the table by address (028, 029, 044) ask for `arrows=counted` unless a scenario is about the new archer (G-27).
- Unit tests: `defenders/sim.test.ts` (the first arrow at 45 ticks and the next 45 later; a hundred arrows on with nothing taken; counted arrows only in a game created with them, a recruit's quiver of 20 there and the 1 he keeps otherwise; the old pace and the emptying quiver with counted arrows; practice, mastery alone and with practice in either order; quick draw only with counted arrows). `research/reducer.test.ts` (the archer's improvements in each kind of battle and the others the same in both; his pace as improved; an improvement refused in a battle that does not offer it; what the panel tells of him). The scripted battles are unchanged in outcome and `balance.test.ts` is untouched.

### Slice 48: Zombies go for archers

- Player-visible: zombies no longer run from an archer. One that notices him walks up to him and strikes him, 1 damage every 20 ticks, as it does a builder; he has 2 health. He shoots down what comes alone and from far off and is struck down by what comes together, so he needs a guard.
- Rules: "Archers", "Courage" and "Brutes" in [rules.md](rules.md), RQ-63. `isPrey` in `src/lib/features/defenders/rules.ts` (the builders and the archer); `noticedThreat` passes prey over and `noticedBuilder` finds it, both told whether archers are feared. No new state on a zombie or a defender. `game/created` may carry `archers: 'feared'` (`GameState.fearedArchers`) for a battle under the old rule.
- Scenario 048: one seat, from the third wave. An archer posted alone; a runner notices him at 137 units and walks at him, and is shot down on the way; a stalker reaches him and strikes him at tick 843; a runner strikes him down at tick 870.
- Baselines changed: 048 is new (four). No other scenario changed: the scenario helper and the three scenarios that open the table by address ask for `archers=feared` unless a scenario is about archers as prey (G-28). Scenario 047 is among them: its zombies still run from the archer.
- Unit tests: `zombies/archers.test.ts` (what is prey; an archer no threat and gone for; a lone shambler inside its fear walking up to him; the blows at 28 units, 20 ticks apart, and his fall to the second; a lone shambler shot down having struck once, two runners striking him down; the nearest of him and a headquarters; a sentry beside him still run from; a pack and a brute going for a sentry first and for him otherwise; a wall hiding him; the battle with feared archers). Changed with the rule: `packs.test.ts` and `brutes.test.ts`, whose stand-in fighter is an archer, are played with feared archers; the fighter a digger and a hungry zombie run from is a flamethrower. The scripted battles are unchanged in outcome and `balance.test.ts` is untouched.

### Slice 49: Archers show their shots

- Player-visible: a pale ring about an archer fills as he reloads, from the moment he takes aim to the arrow, and starts again; with nothing in range he wears none. Each arrow is a red dot that flies along the dotted line of his aim for three ticks, to where it struck.
- Rules: "Archers" in [rules.md](rules.md), RQ-65. Nothing in the battle changes. A defender carries `shot` (the tick his last arrow was loosed and where it struck), set in `defenders/sim.ts`; `reloaded` and `arrowAt` in `src/lib/features/defenders/arrows.ts` say what is drawn at a tick, and `ARROW_FLIGHT` in `rules.ts` is the 3 ticks. Both are drawn by `Archer.svelte` from the state and the tick alone, so a stepped clock and a reload draw the same; under the table's own clock the dot and the ring glide between ticks.
- Scenario 049: the battle of scenario 047. An archer with nothing in range wears no ring; he takes aim at tick 209 and at tick 231 the ring is half full; at tick 254 the arrow strikes and the dot is a quarter of the way along the line, the ring empty again; at tick 256 the dot is three quarters along; at tick 257 it is gone.
- Baselines changed: 049 is new (five). Redrawn with the ring, and the dot where an arrow had just flown: 012 (two), 032 (one), 045 (three), 047 (four) and 048 (three); nothing else in them differs (G-30).
- Unit tests: `defenders/sim.test.ts` (the reload from nothing at taking aim to 44 of 45 the tick before the arrow and nothing again, a quicker hand, no more than full, none without a mark; the shot remembered, the dot a quarter, a half and three quarters of the way and then gone, and flying still when the arrow brought its mark down).

### Slice 50: Sentries keep out of pits

- Player-visible: a sentry after a zombie caught in a pit no longer walks into the trench. He runs to the lip across from it, keeps beside it as it wanders, and strikes it down from there.
- Rules: "Sentries" and "Pits" in [rules.md](rules.md), RQ-66. `LIP` (2), `LIP_REACH` (30), `lipBeside` and `wayToLip` in `src/lib/features/works/rules.ts`; the sentry's tick in `defenders/sim.ts` takes the lip for a quarry that is caught (`fell` and not `climbed`), working out the pits once a tick and only then. No new state. Battles with shallow ditches (`pits=off`) are untouched.
- Scenario 050: the battle of scenario 046. A sentry is posted at tick 400 across the ditch from the zombie caught at tick 378; at tick 416 he is at the lip, 16 units from the line of the ditch and more than 25 from the zombie; his blows land at ticks 421 and 426; he is unhurt and walks back to his post.
- Baselines changed: 050 is new (five). No other scenario changed: none has a sentry after a caught zombie.
- Unit tests: `defenders/lip.test.ts` (the lip 2 units outside the edge on his side, across from the end of a trench, within 30 units of any zombie in it, on the other side at a corner and nowhere between three trenches; the way to it straight out first for one nearer the line; a sentry coming along the line of a trench never in it while the zombie lives, and in it with shallow ditches; his stand 16 units from the line and his blows 5 ticks apart at more than 25 units; keeping beside a wandering zombie; unhurt by a caught brute; a climbed zombie gone for as on open ground). The scripted battles are unchanged in outcome and `balance.test.ts` is untouched.

### Slice 51: Troopers keep out of pits

- Player-visible: a trooper whose nearest zombie is caught in a pit no longer marches into the trench after it. He goes to the lip across from it and strikes it down from there, as a sentry does.
- Rules: "Troopers" and "Pits" in [rules.md](rules.md), RQ-67. `fromLip` in `defenders/sim.ts` is the sentry's rule of slice 50, now shared by the trooper with his own pace. No new state.
- Scenario 051: the battle of scenarios 046 and 050 with a trooper recruited at tick 400. He is at the lip at tick 417, 16 units from the line of the ditch and more than 25 from the zombie; his blows land at ticks 422 and 427.
- Baselines changed: 051 is new (four). No other scenario changed.
- Unit tests: `defenders/lip.test.ts` (a trooper coming along the line of a trench never in it while the zombie lives, two of his eight blows spent, and in it with shallow ditches; his stand 16 units from the line, his eight blows 5 ticks apart at more than 25 units, and his leaving with the last; a climbed zombie marched on into the trench). The scripted battles are unchanged in outcome.
- Also: [zombies.md](zombies.md), a listing of the seven zombies, the waves and the fourteen improvements as they are, for deciding on more levels and upgrades.

### Slice 52: Tables share a battle

- Player-visible: several tabletops play one battle. The first page offers a shared table and a box for a code; a table opened with `?lobby=new` shows its room's code in its corner, and a table that opens that room shows the same game. Seats taken, the start, orders, recruits, pauses and research at one table happen at all of them.
- Rules: "Tables that share a battle" in [rules.md](rules.md), RQ-68; the backend in [state-and-persistence.md](state-and-persistence.md). `lobby-open.ts`, `lobby-repository.ts` and `lobby-loopback.ts` in `src/lib/repository`; `selectBackend` chooses Lobby when a room is asked for; `openGame` opens the room before anything else and gives the game its code (`Game.shared`). In `reduce.ts` an event stamped with a tick already passed happens now, and a stale `time/advanced` is passed over, where both were refused. An AI seat's thinking is done by the table whose `seat/taken` seated it.
- Scenario 052: two tables in one room. The first makes the room and lays the game; the second joins and finds it; a seat is taken at each and both show both; the battle is started at the second and its clock run at the first; a sentry and orders from both; the first is reloaded and is where it was.
- Baselines changed: 052 is new (five).
- Unit tests: `lobby-repository.test.ts` (one record for two tables in the room's order, replayed to one battle; a table's events numbered on after a reload; what is no event and second copies passed over; the copy kept and put back, and not into another room; a tab's name; the address; the backend chosen). `clock/reducer.test.ts` (a slower clock's record passed over, a late order given now and equal to the same order stamped now, a late order to a paused battle still refused) in place of the test that a stale tick is refused.

### Slice 53: A QR code to join a shared table

- Player-visible: a shared table shows, above its room's code, a QR code of the address another table opens to join. It is put away while the battle runs.
- Rules: "Tables that share a battle" in [rules.md](rules.md), RQ-69. `joinAddress` in `lobby-open.ts`; the picture is drawn by the `qrcode` package in the table page.
- Scenario 052, extended (steps 1 to 3): the QR code is scanned from its own pixels (`jsqr`) and reads the room's address; the second table opens the address read; both tables show it until the battle runs and neither while it does.
- Baselines changed: 052's first two (the QR code in the corner before the battle).
- Unit tests: `lobby-repository.test.ts` (the address is the table's page with the code and nothing else, and asks for that room).

### Slice 54: A Gameroom launches the game

- Player-visible: the addresses a Gameroom opens for its members (`?table=<code>&launch=create|join&name=<name>`) all land in one game. A member told to join who is there first sees a sign that the table is waiting, and the seats once the member told to create has laid the game.
- Rules: "Tables that share a battle" in [rules.md](rules.md), RQ-70; G-32 in [open-questions.md](open-questions.md). `gameroomAsked`, `gameroomRoom` and `roomNamed` in `lobby-open.ts`; `openLobby` says whether this table may lay a game (`lays`) and `openGame` obeys; the first page hands a launch on to the table; `static/gameroom-launch.json`.
- Scenario 053: the member told to join opens first and waits; the member told to create lays the game and both have it; a seat each and a battle to tick 100 at both; both addresses opened again, and there is still one game.
- Baselines changed: 053 is new (four).
- Unit tests: `lobby-repository.test.ts` (a launch read from the address, what is no launch, the room of a table code, the backend chosen).
- Not done: it does not yet work inside a Gameroom's frame (G-32). Names at seats, closing the Gameroom's view from the game (`gameroom:close`), an entry in the Gameroom's catalogue.

### Slice 55: A Gameroom's games are kept in Firebase

- Player-visible: a member a Gameroom sends is in the game without passing through a sign-in page, so the launch works inside the Gameroom's frame (once the project is configured), and a game reopened days later is still there.
- Rules: RQ-71 in [rules.md](rules.md), G-33 in [open-questions.md](open-questions.md); the backend in [state-and-persistence.md](state-and-persistence.md). `gameroom.ts` (the launch), `firebase-config.ts` (the project), `firebase-open.ts` (the SDK loaded on demand, anonymous sign-in, the emulators), `firebase-repository.ts` (the `GameRepository` over `games/<id>/events`), `firestore.rules`, `firebase.json`. `selectBackend` sends a Gameroom launch to Firebase when there is a project. The Lobby route for these launches (slice 54: `roomNamed`, a room with a chosen code) is taken out again.
- Scenario 053, the same story, now through the Firebase emulators instead of the stand-in for Lobby. Its pictures did not change.
- Unit tests: `gameroom.test.ts` (the launch, the backend chosen with and without a project, the project a build was given), `firebase-repository.test.ts` (the record in the server's order from any order read, ties by id, what the server has not taken left out, what is no event passed over, replayed to the game; the number of the next event).
- Rules tests (`tests/rules`, `bun run test:rules`): an event taken under one's own uid with the server's time and read by another; nobody unsigned; no false uid, time, or extra field; nothing changed or removed; nothing but a Gameroom's games.
- Not done: the real project (the user makes it; its configuration goes in `firebase-config.ts` and the rules are published from `firestore.rules`), names at seats, `gameroom:close`, a catalogue entry.

### Slice 56: Zombies wander in turns

- Player-visible: a wandering zombie keeps to its way. At the end of a leg it turns up to 60 degrees to either side of the heading it had, where it used to take a fresh one; at the edge of the field, a wall or a death site it stops and sets off in any direction. The horde spreads further and faster from the hole.
- Rules: Tier 1 (Wander) in [rules.md](rules.md), RQ-72; G-34 in [open-questions.md](open-questions.md). `newLeg`, `turned` and `TURN` in `src/lib/features/zombies/sim.ts`; a zombie stopped at a limit has no heading (`dx` and `dy` both 0). `aimless` in the state, from `wander: 'aimless'` on `game/created` (`?wander=aimless`), is the old wandering.
- Scenario 054: the first zombie of a quiet battle walks its first leg, turns 58 degrees, then 8.7, 35.8, 27.4 and 3.6, comes to the top edge, stops there with no heading, and sets off 147 degrees round from the way it came.
- Unit tests (`zombies/sim.test.ts`): a heading turned through an angle; no turn of more than 60 degrees in 1500 ticks of a quiet wave; a stop at the edge with no heading and any heading after it; further from the hole than aimless wanderers; the option. The seeded battles are pinned again: an undefended one-wave battle is lost at tick 893 (961 with aimless wandering, which is pinned too).
- Balance: the careful seats win 27 of the 30 scripted battles, where they won all (see Balance in rules.md). Left as it is: the waves change next.
- The 53 earlier scenarios ask for aimless wandering through the scenario helper and did not change.

### Slice 57: Packs move together

- Player-visible: when one zombie of a pack notices a fighter, the whole pack turns on him, those far out of their own notice range too. A pack is every zombie joined to the others through zombies within 80 units of one another, from three up, so a chain from the hole is one pack; none of it is afraid.
- Rules: Courage in [rules.md](rules.md), RQ-73; G-35 in [open-questions.md](open-questions.md). `packsOf` in `src/lib/features/zombies/sim.ts` (the packs, found through a grid of squares 80 units wide), and in `stepZombies` the fighter each pack is after, worked out only while a fighter is on the field. `loosePacks` in the state, from `packs: 'loose'` on `game/created` (`?packs=loose`), is the old pack: courage for each zombie by itself.
- Scenario 055: at a table of four a sentry is posted 215 units from the hole, where one shambler of a pack of nine notices him; all nine go for him, the furthest 305 units off; he cuts down seven and is struck down at tick 310, and the pack wanders again.
- Unit tests (`zombies/packs.test.ts`): what a pack is (a line, a gap, two packs and what joins them, a netted zombie); all of it going for a fighter one notices; no zombie of it afraid; one fighter of two; a brute going with it; a fighter hidden from them all; the one left behind; the option, and loose packs as they were.
- Balance: the careful seats win 23 of the 30 scripted battles (4 of 10 at a table of four). Left as it is: the waves change next.
- The earlier scenarios ask for loose packs through the scenario helper, or on their own addresses, and did not change.

### Slice 58: Levels

- Player-visible: a battle is nine levels (shamblers; shamblers twice as fast; stalkers; shamblers and stalkers; with brutes; stalkers and brutes; brutes; three times the shamblers; three times the brutes) in place of seven waves by tiers. A level of the first seven is played again with ladder zombies and then with breakers when a wall is on the field, and with diggers when a ditch is, each once in a battle; the count of waves at every seat grows as it does. A wave that brings nothing new is announced by pictures of what it is made of.
- Rules: Emerging in [rules.md](rules.md), RQ-74; G-36 in [open-questions.md](open-questions.md); [zombies.md](zombies.md). `LEVELS`, `CLIMB`, `ANSWERS`, `repeatDue`, `waveOut`, `kindOf`, `newcomers` and `kindsOut` in `src/lib/features/zombies/sim.ts`; `level`, `extra` and `met` in the state, and `waves` grows with each level played again. `tiered`, from `programme: 'tiers'` on `game/created` (`?programme=tiers`), is the battle of seven waves (`TIER_WAVES`).
- Scenario 056: a lone seat sets a wall builder and a ditch digger to work at the start; the first level is played again with ladder zombies (2/10), with breakers (3/11) and with diggers (4/12), each announced, and the fifth wave is the second level, twenty shamblers one every 20 ticks, announced by a shambler and no name.
- Unit tests (`zombies/sim.test.ts`, `seats/reducer.test.ts`): the nine levels and their numbers; in order with nothing built; what each announces; the answers and their order; no repeat after the seventh or by tiers; the mix of a level played again; a wall and a ditch through a battle; a short battle not won before its repeats are out; the option. The tests of the tiers read `TIER_WAVES`.
- Balance: the careful seats win 14 of the 30 scripted battles (2 of 10 alone). Not retuned (see Balance in rules.md).
- Not done, and said in the prompt to be coming: changed characteristics, more kinds, upgraded versions of kinds.

### Slice 59: The deployed game's Firebase project

- Player-visible: a Gameroom's launch of the deployed game opens a game kept in Firestore, in the project `team-zombie-defence`, where before it opened a table of that browser's own.
- `PROJECT` in `src/lib/repository/firebase-config.ts` is the web configuration the user gave (prompt 45). These values are public.
- Scenario: none new. Scenario 053 covers the launch against the emulators, with a configuration of its build's own; a real project cannot be used by a scenario (G-33).
- Unit tests (`repository/gameroom.test.ts`): the deployed project is the one named, and a launch with no other configuration goes to Firebase.
- Checked by hand against the project: anonymous sign-in is accepted; reading `games/GR-…/events` is refused, so `firestore.rules` is not yet published there.
- Since then the user published the rules, and they were checked against the project (G-33). Not done: the game in a real Gameroom's frame.

### Slice 60: Icons

- Player-visible: a browser tab, a bookmark and a home screen show the game's badge (a zombie's head on a shield) in place of the drawn circle; a larger picture of the game is at `icons/icon-1024.jpg` for a catalogue.
- The user's three pictures are kept in `art/`, not deployed (7 MB as given). The icons in `static/` are made from them; how is in [assets.md](assets.md). `static/icons/app.svg` is gone.
- Scenario 057: the table names its icons, each is there at its size, and so is the larger icon.
- Not done: the splash screen (slice 61).

### Slice 61: Splash screen

- Player-visible: before a game starts, the first page is the game's picture with its title (the user's second version, spelt "Defence"), filling the page whatever its shape and keeping the title in view; the controls that open a table sit over it near the bottom, each on the table's dark green. The larger icon is the user's second version too.
- `src/routes/+page.svelte` (`background-size: cover`, `background-position: center 15%`); `static/splash.jpg`; [assets.md](assets.md).
- Scenario 058: the first page's background is the picture and its controls are shown; the table it opens is unchanged. The helper pictures only the table, so the first page was looked at by hand at 1920 by 1080, 1200 by 1200 and 2560 by 1080.
- Not done: a picture on the table itself before the battle starts (the request may have meant that; see the reply to prompt 49).

### Slice 62: The table grows, and seats swap

- Player-visible: a table opens with four seats and no control to choose a number; taking a seat on a long edge opens a second place on each long edge (six seats); before the battle a player on a long edge with a free place beside them can swap to it. With no seats control, the screen-size control is at the hole by itself.
- Rules: Seats in [rules.md](rules.md), RQ-75. `grow` and `other` in `src/lib/features/seats/reducer.ts`; the event `seat/swapped`; `fixedSeats` and `grown` in the state; `table: 'fixed'` on `game/created` (`?seats=4`).
- Scenario 059: four seats; a short edge taken, still four; the top edge taken, six; the swap, there and offered back; the place left taken by another, no swap; a battle begun, no swap.
- The scenarios before this one open a fixed table of four (`seats=4` in `openTable` and in the addresses of 001, 002, 008, 044, 052, 053), so their baselines are unchanged. The baselines of 057 and 058 change: a plain table has no seats control.
- Unit tests (`seats/reducer.test.ts`): stays at four on the short edges; grows on a long edge with nobody moved; the new places; no second place before; the fixed table; the swap with headquarters, general and purse; there and back; every refusal.
- Not done: leaving a seat from the table, and a swap during the battle.

### Slice 63: A smaller payout for a larger table

- Player-visible: a table of two is paid 80% of every bounty between its purses, three 70%, four 60%, five and six half. A lone player is paid as before.
- Rules: Bounty in [rules.md](rules.md), RQ-76, Balance. `payout` in `src/lib/features/zombies/sim.ts`; `dust` (tenths of a coin carried) and `fullPayout` in the state; `payout: 'full'` on `game/created` (`?payout=full`).
- Scenario 060: the battle of scenario 010 without full payouts; six shamblers pay each of two purses 4 coins where they paid 6.
- The scenarios before this one ask for full payouts (`openTable`, and the addresses of 028, 029, 044, 052, 053), so their baselines are unchanged.
- Unit tests: the shares; tenths carried at two seats; a table of four waiting for a coin each; full payouts as before; the option. The balance pins change: the careful seats at four now lose on both seeds.
- Balance: careful seats win 2 of 10 alone and none at two or four seats. Not retuned.

## Definition of complete

Every slice above has landed with its scenario; four players can fight a full set of waves to a win or a loss on a 27" and a 55" table; every zombie tier, defender and work in [rules.md](rules.md) is implemented and none is marked planned; a reload at any moment restores the same battle.
