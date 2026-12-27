# E2E scenarios

Each directory is one numbered scenario: a spec, committed baseline screenshots, and a generated `README.md` walkthrough. See [`docs/e2e-test-guidelines.md`](../../docs/e2e-test-guidelines.md).

| # | Scenario | Proves |
|---|---|---|
| 001 | [App shell and seats](001-app-shell-and-seats/README.md) | The table loads with a seat per edge; a player takes the bottom seat; it survives a reload |
| 002 | [Headquarters](002-headquarters/README.md) | The hole is in the centre; taking a seat raises that player's headquarters in front of them in their colour, 650 units from the hole |
| 003 | [Zombies emerge](003-zombies-emerge/README.md) | A seated player starts the battle; zombies emerge from the hole on schedule and wander; a reload replays the same battle |
| 004 | [Headquarters falls](004-headquarters-falls/README.md) | In a one-wave battle a zombie notices an undefended headquarters, attacks it until it falls, the battle is lost, and a new game clears the table |
| 005 | [General moves](005-general-moves/README.md) | A player chooses their general with a tap and sends it across the field with another |
| 006 | [Recruit a swordsman](006-recruit-swordsman/README.md) | A seat shows its purse; recruiting posts a swordsman at the general for 5 coins; the control is dimmed near the hole (with a sign saying so) and when the purse is short |
| 007 | [Swordsman defeats zombies](007-swordsman-defeats-zombies/README.md) | A swordsman chases down zombies in his circle; they flee; each kill pays every purse and adds to the tally; the defended headquarters holds |
| 008 | [Equal distances](008-equal-distances/README.md) | The seats on the long edges are part-way along them, so all four headquarters are the same distance from the hole, each in line with its seat |
| 009 | [General strikes](009-general-strikes/README.md) | A general sent among the zombies strikes one that comes within reach and cuts it down in two blows; the kill pays the bounty and counts on the tally |
| 010 | [Bounty for every seat](010-bounty-for-every-seat/README.md) | Two players empty their purses; every bounty is shared between the two; a general inside the ring around the hole bars recruiting and a sign at the seat says so; both step out and recruit again |
| 011 | [Zombies hunt the general](011-zombies-hunt-the-general/README.md) | A general standing in the horde is surrounded, caught, carried back to the headquarters and out of action for 10 seconds, then returns |
| 012 | [Archers](012-archers/README.md) | A seat offers swordsmen and archers; an archer posted near the hole takes aim at a zombie in range and shoots it down without leaving his post |
| 013 | [Waves and victory](013-waves-and-victory/README.md) | Zombies come in numbered waves shown at every seat; a one-wave battle is hunted down to the last zombie and won, and a new game is offered |
| 014 | [Runners](014-runners/README.md) | A battle begun at the second wave lets out runners: yellow, faster than shamblers, noticing the general from further away, and worth 3 coins |
| 015 | [Ditches](015-ditches/README.md) | A seat chooses the ditch and taps the field; the ditch is dug gradually from the general towards the tap for 5 coins and, once finished, slows the zombies in it |
| 016 | [Walls](016-walls/README.md) | A wall is raised gradually for 8 coins; a zombie making for the headquarters cannot cross it, follows it to its end and comes round |
| 017 | [Sealed works crumble](017-sealed-works-crumble/README.md) | Three players wall in the hole; the wall that would close the ring crumbles on the tick it is finished and its rubble is cleared 10 seconds later |
| 018 | [Net-throwers](018-net-throwers/README.md) | A net-thrower posted for 6 coins nets a zombie in range; it stands where it was caught for 60 ticks, then walks again while the next is held |
| 019 | [Flamethrowers](019-flamethrowers/README.md) | A flamethrower costs 12 coins, more than a fresh purse; once posted he burns a wounded zombie, then two zombies in his cone with one burst |
| 020 | [Stalkers avoid death sites](020-stalkers-avoid-death-sites/README.md) | A zombie cut down leaves a death site; a stalker coming for the general stops at its ring, walks round without stepping inside, and is cut down in its turn |
| 021 | [Brutes attack defenders](021-brutes-attack-defenders/README.md) | A brute walks up to a swordsman instead of running; he is hurt (a red ring), cuts it down for 6 coins, and falls to the next brute; a full battle has seven waves |
| 022 | [Diggers fill ditches](022-diggers-fill-ditches/README.md) | A digger notices a finished ditch, walks into it and fills it in with three spadefuls, 20 ticks apart; the ditch is gone and the coins with it |
| 023 | [Breakers break walls](023-breakers-break-walls/README.md) | A breaker notices a standing wall, walks up to it and brings it down with five blows, 20 ticks apart; its rubble is cleared 100 ticks later |
| 024 | [Ladder zombies](024-ladder-zombies/README.md) | A ladder zombie takes its place at a standing wall and holds a ladder over it; a zombie after the general follows the wall to the ladder, climbs over and is cut down on the far side |
| 025 | [Drag the general](025-drag-the-general/README.md) | A finger dragged from a general sends it where the finger is lifted; two players drag at the same time; a touch that stays on the general is still a tap, and tap-then-tap works as before |
| 026 | [Pause and abandon](026-pause-and-abandon/README.md) | Any seat pauses the battle: nothing moves and no orders are taken until a seat carries on; giving the battle up is asked again at the seat that tapped the flag, and yes ends it with no winner |
| 027 | [Reload in the middle of a battle](027-reload-mid-battle/README.md) | A four-player battle with defenders, both works, death sites and generals caught and on the march is reloaded twice, once running and once paused: the whole state and the drawn field are exactly as they were, and it carries on as the uninterrupted battle does |
| 028 | [Six seats](028-six-seats/README.md) | A control on the empty table lays it for six, two on each long edge; all six headquarters are 650 units from the hole; the new seats fight with their own purses and rails, and a new game is for six again |
| 029 | [Responsive table](029-responsive-table/README.md) | At 1920 by 1080 and at 4K, on a 27 inch and a 55 inch screen: a control sets the screen size, seat controls stay 12 mm wide (never under 44 pixels), a battle for six fits at every step, and the size is remembered across a reload |
| 030 | [Research](030-research/README.md) | A seat starts with swordsmen alone; its research panel names every kind and what it does; wave 2 brings the archer on offer, the seat learns him for 30 coins, his control appears and an archer is posted |
| 031 | [Supplies run out](031-supplies-run-out/README.md) | A net-thrower carries eight nets; a pale ring about him runs down as he throws them, and with the last he leaves the field while the zombie it caught is still held |
| 032 | [Improve the defenders](032-improve-defenders/README.md) | The archer tab lists three improvements with what each changes; longbows make the posted archer's range circle grow at once and he aims beyond 180 units; full quivers add 15 arrows to what he has left |
| 033 | [Improve the works](033-improve-works/README.md) | A seat learns the wall and its panel offers thick and long walls; with long walls bought the reach circle is 300 units wide and a wall is begun that runs the full 300 |
| 034 | [Hungry zombies](034-hungry-zombies/README.md) | A zombie wanders for 300 ticks, then marches amber-eyed on the nearest headquarters; the whole first wave closes on an undefended one and brings it down at tick 961 |
| 035 | [The table sets the horde](035-the-table-sets-the-horde/README.md) | Three seats bring a first wave of twenty zombies, one every 20 ticks; each bounty is shared between the three purses in whole coins, the idle seat paid like the two that fight, and what does not go round is kept for the next |
| 036 | [Research is shared](036-research-is-shared/README.md) | One seat pays 30 coins to learn the archer and both seats get his control; the other pays for longbows and both archers' range circles grow |
| 037 | [Each recruit costs more](037-each-recruit-costs-more/README.md) | A seat's swordsmen cost 5, 6 and then 7 coins and its archers 8, 10 and then 12, while the other seat still pays 5; when wave 2 begins every price is back to the first |
