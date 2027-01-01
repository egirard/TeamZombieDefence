# Prompts

## 1

Record all prompts I give you for this project in PROMPTS.md for later reference, verbatim and without commentary. At the conclusion of each prompt, insert a terse summary of the outcome (generally limited to 1 or 2 lines) that is flagged (using inline code). I also want to use a lightweight prompting so that I can ask unimportant questions (what port is the server on, for example) without cluttering up prompt.md. When I want to give a lightweight prompt, I will prefix it with "OTR: ", and you will not add it to prompts.md and not add the summary result. I also want to have a "ASSIST:" prefix that asks you to not record the rest of the prompt but instead take it as a prototype for a future prompt; you will review that proposed prompt and make recommendations to improve it so that it's more effective given your knowledge of the problem space, the code, and general approaches to sw development.  You will make one or more recommendations and prompt me for a choice (1, 2, 3, or none) which will then result in your improved prompt being taken as a normal prompt (including being added to prompts.md).

`OUTCOME: Created PROMPTS.md (this log) and CLAUDE.md with the logging rules and the OTR: / ASSIST: prefix conventions.`

## 2

Create a public GitHub repository named TeamZombieDefence for a game called Team Zombie Defence, built from the contents of https://github.com/egirard/TabletopTemplate (copy it; it is not a GitHub template repo, and I accept its contents becoming public). Follow that repo's AGENTS.md and docs exactly, including the commit contract. Keep this project's existing PROMPTS.md and CLAUDE.md prompt-logging rules in place of the template's PROMPTS.md.

The game is a co-operative, real-time defence game for a tabletop screen. Each player has an HQ at the map perimeter by their seat; a zombie entrance hole is at the centre. Zombies emerge, move around the map, and attack HQs they reach. Early zombies wander slowly and aimlessly, notice things only at very short range, avoid threats and approach targets. Later tiers notice further, move slightly faster, avoid places where zombies died, attack defences, fill ditches, break walls, or form ladders for others to climb walls. Each player has a general who moves around the map and starts building or recruiting; the build/recruit controls live in that player's HQ. Budget starts small and grows as zombies are defeated. It buys ditches, walls and defenders (swordsmen, archers, net-throwers, flamethrowers). Walls and ditches are built gradually, and on completion disappear if they would fully block the zombies' path to any HQ.

Because this is real-time, model it as a seeded, deterministic fixed-tick simulation: player commands are events stamped with a tick, and E2E tests step ticks explicitly rather than waiting on wall-clock time.

First write docs/vision.md, docs/rules.md and docs/implementation-plan.md covering the whole game as thin slices. Where the rules above are silent (player count, win/lose, shared or per-player budget, grid or free movement, how touch steers the general), choose a sensible default and list it under "Open decisions" in rules.md. Then implement slices only up to the smallest playable loop: seats and HQs, tier-1 zombies emerging and wandering, HQ damage and game over, moving the general, budget, and one defender type. Stop there and report what is playable and what the plan defers.

`OUTCOME: Public repo egirard/TeamZombieDefence created from the template; vision, rules (12 open decisions) and a 26-slice plan written; slices 001-007 landed with unit tests and E2E scenarios: seats and HQs, zombies emerging and wandering, HQ damage and defeat, generals, purse, swordsmen and bounty. Slices 008-026 deferred.`

## 3

both players built their first defender (swordsman) but only the leftmost player was able to place more than one.  I think the incoming credit always went to the left player; for multiple players, position them at equal distances from the hole (so top and bottom would be part-way along their edges and not at the center).  the general should be able to attack zombies as well, like a swordsman

`OUTCOME: Slices 008-010 committed locally (not pushed): all four HQs and seats now 650 units from the hole; generals strike zombies in reach like a swordsman (no chasing); two-seat scenario proves the bounty reaches every purse. No bounty fault found; likely cause was the no-post ring by the old top/bottom seats, now signposted at the seat.`

## 4

please start the next phases, and continue until the plan is complete

## 5

continue

`OUTCOME: Slices 014-018 committed locally (not pushed): runners and ?from=n, ditches (rail now in two rows), walls, sealed walls crumble, net-throwers; 201 unit tests and 18 scenarios pass. Stopped at low context with slices 019-029 still to do.`

## 6

Continue

`OUTCOME: Slices 019-023 committed locally (not pushed): flamethrowers, death sites and stalkers, brutes and defender health, diggers, breakers; a full battle is now seven waves, one new tier each; 244 unit tests and 23 scenarios pass. Stopped at low context with slices 024-029 (ladder zombies, drag, pause/abandon, reload, six seats, responsive) still to do.`

## 7

continue

`OUTCOME: Slices 024-029 committed locally (not pushed), completing the plan: ladder zombies, dragging a general, pause and abandon, the reload scenario, six seats, and the screen-size setting with a 4K run; 282 unit tests and 29 scenarios (30 runs) pass. Left open: screens that are not 16:9 (G-17).`

## 8

please commit and push, and outline what you think our next steps should be

`OUTCOME: Pushed main to origin (slices 007-029 plus this log entry) and outlined next steps: play-test on the real table, balance, non-16:9 screens, six-seat polish.`

## 9

clean up tmp-explore.ts

`OUTCOME: Deleted the git-excluded scratch file tmp-explore.ts from the repo root; no tracked files changed besides this log.`

## 10

we need to make the game more balanced, challenging, and fun.  To do so, let's introduce build upgrades one at a time.  First you can get swordsmen, then archers, then ditch diggers then wall builders, then each of the remaining types (I don't even know what those are.  Upgrades become available during play, and the players can choose them while the game is in play.  In some cases we unlock new unit types (as described above) and at other times we unlock upgrades to those units - more hp, better attacks, better range or accuracy, more ammunition.  In the upgrade screen we can include more information on what the unit does (name, properties, etc).  Most units should have a reasonably limited life (hit points, ammunition, etc).

`OUTCOME: Slices 030-033 committed: research per seat (a kind on offer with each wave), supplies that run out, ten improvements to defenders and four to works, all from a panel at the seat. Slice 034 (balance) not landed: a bot harness (src/lib/game/balance.ts, untracked) shows early waves put no pressure on, zombies wander so nobody wins, and research is priced too high for small teams.`

## 11

let's do 1

`OUTCOME: Pushed main to origin with slices 030-033. Slice 034 (balance) is left for a fresh session.`

## 12

continue

`OUTCOME: Slices 034-035 committed locally (not pushed), finishing the balance work: hungry zombies march on the nearest headquarters (earlier scenarios run with ?hunger=off, G-19), waves grow with the seats taken and bounties are shared between purses; scripted bots (src/lib/game/balance.ts) now lose when careless and win 9-10 of 10 when careful at 1, 2 and 4 seats. Prices and bounties were tested and left unchanged; 336 unit tests and 36 scenario runs pass.`

## 13

commit and push

`OUTCOME: Nothing was left uncommitted; logged this prompt and pushed main to origin with slices 034-035.`

## 14

the last deploy seems to have failed.  see https://github.com/egirard/TeamZombieDefence/actions/runs/51879545951#artifacts

`OUTCOME: CI failed on scenarios 030, 032 and 033 since slice 030: the research panel wrote an arrow the bundled Latin font lacks, so CI drew it in another system font. The arrow is now a drawn icon (G-20); baselines of 030, 032, 033 regenerated, pushed.`

## 15

update the actions to node 24

`OUTCOME: Workflows moved to actions that run on Node.js 24: checkout v7, upload-artifact v7, sticky-pull-request-comment v4; the other actions already did. Pushed; CI verify and deploy pass without the Node 20 warning.`

## 16

upgrades can be bought by any player, but are applied to all of them.  upgrades need to be quite expensive. purchasing units needs to scale up the cost for each purchase of the same type, to promote multiple types to be purchased.  The tech upgrade dialog shouldn't overlap other player's zones of play, but should overlap the player's own zone.

`OUTCOME: Slices 036-038 committed locally: research (kinds and improvements) is the whole table's whoever pays, at about three times the old prices; each recruit of a kind costs a fifth more than the last until the next wave; the research panel is moved along its edge so it covers its own headquarters and no other seat's rail, headquarters or panel. Scripted careful seats win 8-9 of 10, careless ones lose. New options ?purse=n and ?prices=flat keep the older scenarios' stories.`

## 17

also, let's make the waves distinct, and when a new wave starts show "wave 3: Introducing the axe zombie <icon>", so that players know what the zombies are called.

`OUTCOME: Slice 039 committed locally: for the first six seconds of every wave a banner beside the hole, one facing each seated side, names the wave and the zombie it introduces with its picture (shambler, runner, stalker, brute, digger, breaker, ladder zombie). 35 earlier baselines now show it. The order of kinds within a wave was left as it was.`

## 18

push and commit

`OUTCOME: Nothing was uncommitted but this entry; committed it and pushed main (slices 036-039) to origin.`

## 19

Let's change digging to be a digger troop. When the general makes one it will start to dig a circle around the center pit. When it reaches a location where the circle would be closed it moves outward and continues an enclosing circle, leaving a spiral path between the trenches. We'll do the same thing for wall builders. They are both initially vulnerable to attacks and can only build for a limited time.... About a half of a rotation.
Also, let's rename the swordsman to sentry and introduce a new cheapest unit called a trooper. Troopers march to the nearest zombie and engage.

`OUTCOME: Slices 040-043 committed. The swordsman is the sentry; a trooper (3 coins, the cheapest, known from the start) marches on the nearest zombie and leaves with his eighth blow; ditches and walls are made only by a ditch digger and a wall builder, recruited at the general, building clockwise round the hole for 12 stretches (half a rotation), moving outward rather than close a circle, and killed by any zombie in two blows. Zombies now find a real way round walls to a headquarters. Tap-to-place works are gone.`

## 20

Let's allow for ai players in the tabletop game. I think you currently have two models of ai. These should be available on a long press of the join button at each player location. Also, please add a canned url to start a fresh game with a set of ai players so we can quickly verify a run.

`OUTCOME: Slice 044 committed: holding a seat's join control opens a chooser of the two scripted players, Careless and Careful; the table plays for an AI seat with ordinary recorded events. /table/?ai=careful (or careless, or a comma list for the seats in order) starts a fresh battle with AIs seated.`

## 21

When all of this has landed, please push and commit and provide a url to test both of the ai players.

`OUTCOME: Pushed main with slices 040-044; links to a battle with both AI players given in the reply.`

## 22

Diggers should start digging immediately when created. Their dig should be effective immediately so they will make progress even if killed. Digging in a place that was already dug should happen without exhausting the diggers capacity.

`OUTCOME: In slice 043: a ditch slows and can be filled as far as it is dug, a killed digger's trench stays, and ground already dug is walked without spending capacity. Starting at once was settled by prompt 23.`

## 23

Both ditch diggers and wall builders start when created, but immediately start a new circle at the current radius.

`OUTCOME: Slice 043 committed: both builders build from the tick and spot they are recruited on, round the circle through that spot at whatever radius; worked ground is free; 70 units outward rather than close a circle. Part-built walls do not block (RQ-46 to RQ-50).`

## 24

Continue

`OUTCOME: The simulation speed-up left in progress was finished and committed as 0e9a4ae (not pushed): distance scans skip far-off units, a battle steps in under half the time, every tick unchanged. The scripted-battle tests can still time out in a loaded parallel unit run.`

## 25

Why are the tests taking so long. Could we restructure the tests to ensure shorter runtimes?

`OUTCOME: Answered, nothing changed: the unit suite is 6-12 s and the browser scenarios 2.1-2.3 min on one worker; the timeouts come from 37 test files starting at once and from battles replayed inside single tests. Proposed playing each scripted battle once, one per test, and trying parallel scenario workers.`

## 26

yes

`OUTCOME: Committed: each scripted battle is played once, one to a test (slowest unit test now under 0.9 s in five full runs), and the browser scenarios run on four workers locally (about 40 s instead of 2.1 min), one in CI (G-24). No time limit raised, no baseline changed.`

## 27

yes - commit and push

`OUTCOME: Pushed main with 0e9a4ae (simulation speed-up), d75d96f (battles played once, four scenario workers) and this prompt log.`

## 28

let's make the zombies less afraid, especially if they're in a group.  in that case they should move to attack a threat when they have numbers. when a zombie is in a pit, they can't get out until there is another zombie to stand on and instead they will wander around the extent of the pit.  please make adjacent pits join together.

`OUTCOME: Slices 045 and 046 committed. A zombie by itself runs only from a fighter within two thirds of its notice range; with two others within 80 units it goes for him and strikes as a brute does. A ditch is a pit: a zombie in it is caught and wanders its length until it can climb out over one that fell in earlier; touching stretches are one pit, drawn as one trench. Old scenarios keep the old rules by ?courage=off and ?pits=off. Careful scripted seats now win every battle (RQ-57).`

## 29

archers should not run out of arrows, but instead have a reload rate that starts very slow; they are vulnerable to attack

`OUTCOME: Slices 047 and 048 committed under prompt 31. An archer never runs out: he shoots every 4.5 s, 3 s with practice (25 coins) and 1.5 s with mastery (40), which replace full quivers and quick draw. Zombies no longer run from him but go for him and strike him as they do a builder. Old scenarios keep the old archer by ?arrows=counted and ?archers=feared (RQ-61 to RQ-63).`

## 30

push

`OUTCOME: Pushed main with slices 045 (packs take courage) and 046 (pits) and this prompt log. Prompt 29 (archers) is not started.`

## 31

give me a breakdown and description of each zombie's capabilities; and then start prompt 29

`OUTCOME: Breakdown of the seven tiers given in the session, nothing changed for it. Prompt 29 done as slices 047 (f81b415) and 048 (5d88705), committed and not pushed; the scripted battles came out as before.`

## 32

keep the cost for each category growing and do not reset at the start of each wave

`OUTCOME: Committed as 5772ae6 (not pushed): a seat's price for each kind rises for the whole battle; scenario 037's last step retold, 041, 042 and 044 keep falling prices by ?prices=waves. Careful scripted seats still win all 30; a lone careless seat now wins 1 of 10 (RQ-64).`

## 33

please push and commit so I can test the deployed version

`OUTCOME: Pushed main with slices 047 (archers never run out), 048 (zombies go for archers), the price change (5772ae6) and this prompt log.`

## 34

for archers, lets add some more informational animations: first, show a red "firing" dot move along the yellow dotted line when a shot is fired. second, add a reload cycle around the archer to show how soon they reload.

`OUTCOME: Slice 049 committed (not pushed): a pale ring about an aiming archer fills over his reload, and each arrow is a red dot flying along his line of aim for 3 ticks. Drawing only, no rule changed (RQ-65); pictures of 012, 032, 045, 047 and 048 redrawn.`

## 35

zombies in ditches can't attack folks outside, so sentrys should stay just outside where they are safe but can still attack the ditched zombies.

`OUTCOME: Slice 050 committed (not pushed): a sentry after a zombie caught in a pit runs to the lip, 2 units outside the trench, and strikes it from there (reach 30 across the trench); he no longer walks in. Sentries only; troopers unchanged (RQ-66). Scripted battles end as before.`

## 36

please push and commit

`OUTCOME: Pushed main with slices 049 (archers show their reload and arrows), 050 (sentries keep out of pits) and this prompt log.`

## 37

troopers should stay out of pits too; let's introduce more levels for the zombies, and increase the number of upgrades.  please list the current set of zombies to a documentation file, and I'll advise on how we can improve them

`OUTCOME: Slice 051 committed (not pushed): troopers strike a caught zombie from the lip of the pit as sentries do (RQ-67). docs/zombies.md lists the seven zombies, the waves and the fourteen upgrades as they are. New zombie levels and more upgrades wait for the advice asked for.`

## 38

please adapt the game to use lobby to enable multiple tabletops to connect to the same game state

`OUTCOME: Slice 052 committed (not pushed): a table opened with ?lobby=new or ?lobby=<code> shares its game through a Lobby room, and every table in the room replays one record. Late orders now happen at the current tick instead of being refused (RQ-68). Scenario 052 uses a stand-in for Lobby; the hosted service was checked by hand with two guest browsers.`

## 39

push and commit

`OUTCOME: Nothing was left uncommitted. Slices 051 and 052 and this entry pushed to origin/main.`

## 40

what url should the second table use?

`OUTCOME: Answered: the second table opens the first table's address after it has changed to ?lobby=<code>, or types the code on the first page. No code changed.`

## 41

the lobby=new doesn't set the code.  please add an on-screen qr code in the corner to join the table (with the proper url encoded.)

`OUTCOME: Slice 053 committed (not pushed): a shared table shows a QR code of its join address above the room code, put away while the battle runs (RQ-69); scenario 052 scans it and joins from what it reads. The ?lobby=new fault could not be reproduced on the deployed site (five tries each got a code); nothing changed there.`

## 42

please configure this game to support https://github.com/anicolao/gameroom - specifically, when launched by a gameroom we will accept additional url's for players that will connect.  on our end we will ensure all of those players land in the same game

`OUTCOME: Slice 054 committed (not pushed): the game takes Gameroom's launch addresses (?table=<code>&launch=create|join&name=) and every member lands in one game, through the Lobby room GR-<code> (RQ-70, scenario 053). Not working yet inside a Gameroom's frame: the hosted Lobby's sign-in is refused in a frame on another site (G-32); a decision is needed.`

## 43

let's use a firebase backend and create the adaptor.  please let me know what I need to do to create the project in fb console

`OUTCOME: Slice 055 committed (not pushed): the games a Gameroom launches are kept in Firestore with anonymous sign-in (adapter, rules, emulator-backed scenario 053 and rules tests; RQ-71). Lobby stays for tables sharing by code. Not live until the user makes the Firebase project: its web configuration goes in firebase-config.ts and firestore.rules is published. Steps for the console given in the reply.`

## 44

we're going to change zombie characteristics, and probably add more types and/or upgraded versions of existing types so we can have more than 7 rounds of game.  First. let's convert the "wander aimlessly" to be "wander in a given direction, then make a random turn from -60 to +60 degrees from the previous direction; stopping when they hit a limit and moving in a different arbitrary direction.  Next, let's introduce packs that move together towards a target (not just a single zombie getting brave, but instead all of them move towards the target.
First level is shamblers; second level is shamblers at twice the rate of the first; next we get a pure stalker level, then shamblers and stalkers, then shamblers stalkers and brutes, then stalkers and brutes, then just brutes.  at any point in that, if there are walls then we will introduce a repeat level including ladders, then another repeat with breakers; if there are ditches, then we repeat the current level adding diggers.  After all of these are exhausted, a triple number of shamblers (allows for gaining cash) followed by a triple round of brutes.

`OUTCOME: Three slices committed (not pushed). 056: wanderers turn up to 60 degrees from their way at the end of a leg, stop at a limit and set off in any direction (RQ-72). 057: a pack is a chain of zombies within 80 units and goes for one fighter together (RQ-73). 058: nine levels, with a level played again for ladder zombies, breakers (walls) and diggers (ditches), then triple shamblers and triple brutes (RQ-74). Old behaviour kept as options for the 53 earlier scenarios. Not retuned: careful scripted seats now win 14 of 30 battles. New kinds and upgraded versions not started.`

## 45

// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCJdBg1FXEN2T_zaGWuMtUAavVpzAx9OXw",
  authDomain: "team-zombie-defence.firebaseapp.com",
  projectId: "team-zombie-defence",
  storageBucket: "team-zombie-defence.firebasestorage.app",
  messagingSenderId: "645617089522",
  appId: "1:645617089522:web:928e7f239c047c8a72c96b"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

`OUTCOME: Slice 059 committed (not pushed): the configuration is PROJECT in firebase-config.ts, so a Gameroom launch of the deployed game is kept in the project team-zombie-defence. Checked against it: anonymous sign-in is accepted, reading a game is refused, so firestore.rules is still to be published by the user.`

## 46

I updated the firestore.rules - please verify

`OUTCOME: Verified against the project: signed in anonymously, a GR- game is read and a valid event added; reads without sign-in, other paths, another uid, unknown fields, updates and deletes are all refused. One test event is left in games/GR-RULESCHECK. G-33 updated; committed, not pushed.`

## 47

push and commit and give me the url that the gameroom expects to use

`OUTCOME: Pushed 053 to 059 to origin/main. The address for the Gameroom catalogue is https://egirard.github.io/TeamZombieDefence/ (Gameroom adds table, launch and name).`

## 48

we need to have an icon and a favicon.  please review the three files in static and determine if these can be used for a splash screen (a background before the game starts), a favicon, and the larger icon will simply be deployed so we can access it via web

`OUTCOME: Slice 060 committed (not pushed): the favicon picture, cut out of its white ground, is the favicon, home-screen and manifest icon; the larger icon is deployed at icons/icon-1024.jpg; originals moved to art/. The splash picture is usable but not wired in: its title is spelt "Defense", and its cone and football zombies are close to another game's. Awaiting the user's word.`

## 49

Added splashscreen2 - thanks for catching the typo.  also changed the imagery used.  please evaluate

`OUTCOME: Both new pictures are good: the title reads "Defence" and the cone and football zombies are gone. Slice 061 committed (not pushed): the second splash picture is the background of the first page, with the controls over it near the bottom, and the second larger icon replaces the first at icons/icon-1024.jpg. Originals in art/.`

## 50

push and commit

`OUTCOME: Pushed 060 and 061 to origin/main.`

## 51

let's make the game startup less confusing.  start with the four seat mode, and when a player joins on one of the long axes switch to the six player layout.  for the players on the sides, give them a "swap" to switch to the other location on that side (in case they are closer to that position.)  Also, what is the second button near the centre supposed to do?

`OUTCOME: Slice 062 committed (not pushed): a table opens with four seats and no seats control; a seat taken on a long edge makes it six; a player on a long edge swaps to the free place on that side before the battle (RQ-75). The second button near the centre says how big the screen is (27 or 55 inches) so controls are fingertip-sized; it now sits at the hole alone. Earlier scenarios open a fixed table of four (?seats=4).`

## 52

are we able to play in lobby OR firebase mode at this point?  If so, then we should prefer lobby and use that for multi-player unless the game was launched from gameroom.

`OUTCOME: Yes, both work, and that is already how a table is chosen: a table that shares a battle (the first page's shared-table control, a code, or the QR code) goes through Lobby; Firebase is used only for a Gameroom launch. Nothing changed.`

## 53

let's reduce the payout for multiple players to about 80% for 2, 70% for 3, 60% for 4, 50% for 5+

`OUTCOME: Slice 063 committed (not pushed): each bounty is cut to 80/70/60/50% at 2/3/4/5+ seats before it is shared (the user chose this reading when asked; RQ-76). ?payout=full keeps whole bounties for the earlier scenarios. Not retuned: careful scripted seats now win no battle at two or four seats (they won 7 and 5 of 10).`

## 54

push and commit

`OUTCOME: Pushed 062 and 063 to origin/main.`
