# Rules

An implementation-oriented summary of Team Zombie Defence. Sections marked **(planned)** describe rules that no slice has implemented yet; everything else is in the code and pinned by tests. The numbers were first chosen for a playable loop; what has been set since from scripted battles is under Balance.

## The model: a tick simulation

- The battlefield is a rectangle of **1600 × 900 world units**. Everything moves freely in it (no grid).
- Time advances in **ticks of 100 ms** (10 per second). The simulation is a pure function `stepTick(state) → state`; randomness comes only from seeded PRNG streams carried in the state.
- Nothing about the simulation is stored. The event stream holds only what players did and how far the clock has run:
  - every command carries the `tick` it happened on;
  - `time/advanced { tick }` records that the clock reached a tick with nothing else happening (the table appends one every 5 seconds of play, so a reload loses at most that much).
- To apply an event stamped `tick`, the reducer first runs the simulation forward to that tick, then applies the command. An event stamped earlier than the current tick is stale and is rejected.
- The battle only runs while the table is open; closing the table pauses it. Players can also pause it themselves (see Pausing and abandoning).

## Seats and headquarters

- The table offers one seat on each edge (four in all), or **six**: a second seat on each long edge. Before anyone has sat down, a control in the middle of the table (over the hole) lays it for the other number; that clears the table, so it is gone once a seat is taken. `?seats=6` on the table's address opens a table for six directly. A new game after a battle is laid as the last one was.
- A player takes a seat by tapping it, at any time, including during a battle. Holding the same control down seats an AI player there instead (see [AI players](#ai-players)).
- Beneath that control, also only while nobody is seated, is the **screen-size** control: it says whether the table is a 27 inch or a 55 inch screen, so that every control is at least 12 mm wide on it. It changes nothing about the battle.
- Taking a seat raises that player's **headquarters (HQ)** on the field in front of the seat, 150 units in from the edge. An HQ has **20 health**.
- Every HQ is **650 units from the hole** (to the nearest unit). The field is wider than it is tall, so the seats on the long edges are not at the middle: the bottom seat and its HQ are towards the left (223, 750) and the top ones towards the right (1377, 150), each to its own player's left and opposite each other across the hole. The side HQs are at the middle of their edges (150, 450) and (1450, 450). On a table for six the second seat of each long edge mirrors the first across the middle of the edge: bottom-2 at (1377, 750) and top-2 at (223, 150), so the first four do not move and all six are 650 units from the hole.
- The **zombie hole** is at the centre of the field (800, 450).

## Starting

- Any seated player starts the battle from their seat. The battle begins at tick 0. A seat an AI player holds has the same control, so a table of AI players alone can be started by hand.

## Zombies

### Emerging

- Zombies come in **seven waves**, each bringing a new tier. The first zombie emerges at tick 10. For one seat:

| Wave | Zombies | One every |
|---|---|---|
| 1 | 10 | 40 ticks |
| 2 | 14 | 32 ticks |
| 3 | 18 | 26 ticks |
| 4 | 22 | 20 ticks |
| 5 | 26 | 14 ticks |
| 6 | 30 | 12 ticks |
| 7 | 34 | 10 ticks |

- **The table sets the horde.** A wave is **half as large again for every seat taken after the first** (the number above times 1.5 for two seats, 2 for three, 2.5 for four, 3.5 for six, to the nearest zombie) and comes out as much faster, so that it lasts as long as it does for one seat (the ticks between zombies are the wave's whole time divided by its size, to the nearest tick). The first wave is 10 every 40 ticks for one seat, 15 every 27 for two, 25 every 16 for four and 35 every 11 for six. A wave is sized for the seats taken when it begins: a player who sits down in the middle of one makes the next larger (RQ-27).
- Between the last zombie of one wave and the first of the next there is a **lull of 200 ticks**, whether or not the earlier wave has been cleared.
- Every seat shows the wave that is out and how many there are (`2/7`).
- A game can be created as a shorter battle of the first *n* waves (`?waves=n` on the table's address), or as one that begins with wave *n* (`?from=n`), for practice against the later tiers.
- Every wave **brings one kind no wave before it had**, and is **announced** by it: for the first 60 ticks of a wave (from the start of the battle for the first, from the end of the lull for the others) a banner beside the hole reads "Wave 3: introducing the stalker", with the newcomer drawn as it is on the field. The kinds are called shambler, runner, stalker, brute, digger, breaker and ladder zombie. There is one banner for each edge of the table that has a player, facing that player, inside the ring where nobody can be posted; taps go through it (RQ-31).
- Each wave is made of the kinds below in a fixed, repeating order from its first zombie: wave 1 is all shamblers; wave 2 is shambler, shambler, runner; wave 3 is shambler, runner, stalker; wave 4 is shambler, runner, stalker, brute; wave 5 is digger, runner, stalker, brute; wave 6 is breaker, runner, stalker, brute, digger; wave 7 is ladder zombie, stalker, brute, digger, breaker. A larger wave repeats the same order for longer.

### Hunger

- A zombie wanders for **300 ticks** (half a minute) after it comes out of the hole. Then it is **hungry**: whenever it has nothing in its notice range to run from or go for, it **marches straight on the nearest standing headquarters** instead of wandering, at its own speed, however far off that is. Its eyes turn amber.
- A hungry zombie is otherwise what it was. It still runs from a defender it notices and comes back when he is out of sight; it goes for a general, a builder, a ditch or a wall as its tier does; and once the headquarters is inside its notice range it goes for it like any other. On the march it finds its way round the walls or over a ladder (see How zombies find their way) and, a stalker, round death sites.
- A game can be created **without hunger** (`?hunger=off` on the table's address): its zombies wander for as long as nothing takes their attention, for a quiet field to practise on. A new game after such a battle is without hunger too.
- This holds for every tier. So the horde spreads out from the hole for half a minute and then closes on the table's edges, each zombie on the headquarters nearest to where it has got to: nobody's edge is quiet for long, and the last zombies of a battle come to the players (RQ-26).

### Tier 1: shamblers

- Speed 1.2 units per tick. Health 2.
- **Wander:** a shambler picks a random direction and walks it for 40 to 120 ticks, then picks another. One that reaches the edge of the field turns to a new direction. After 300 ticks it is hungry and wanders no more (see Hunger).
- **Notice range 90 units**, measured to a headquarters' walls (its centre is 45 further). A shambler acts only on what is inside that range:
  - a **threat** (a defender, unless he is a builder, a ditch digger or a wall builder, who is no threat to anybody): what it does about him depends on how near he is and on whether it has numbers (see Courage). By itself it walks directly away from one within 60 units, and goes back to wandering once none is within its 90; in a pack it goes for him;
  - otherwise a **target**: a headquarters, or a general in action or a builder within 90 units that no standing wall hides (see Line of sight). It goes for whichever is nearest (a headquarters measured to its walls). At a headquarters it attacks for **1 damage every 20 ticks**; a general it has had within 25 units for **12 ticks** it carries off (see Generals); a builder it walks up to and strikes for **1 damage every 20 ticks** (see Ditch diggers);
  - otherwise it wanders, or, once it is hungry, marches on the nearest headquarters.

### Courage

- A zombie is **less afraid of a fighter than it is quick to notice him**. One by itself runs only from a fighter within **two thirds of its notice range**, to the nearest unit: 60 units for a shambler, 93 for a runner, a digger, a breaker or a ladder zombie, 107 for a stalker. A fighter further off than that it lets be, and goes on with what it was doing: wandering, marching, or going for a headquarters, a general or a builder.
- Once it is running it **keeps running until he is out of its notice range**; then it turns back to what it was at. So a lone zombie with something to go for beyond a fighter comes on to the edge of its fear, runs back out of sight of him, and comes on again.
- A zombie **in a pack is not afraid at all**. It is in a pack while at least **two other zombies are within 80 units of it** (three or more together); a zombie caught in a net is no company. Each zombie counts for itself, so the one at the end of a straggling line may have no pack where the one in the middle has.
- A zombie in a pack **goes for the nearest fighter in its notice range** that no standing wall hides, before a work it would undo, a headquarters, a general or a builder. It walks up to him (its body and his: 28 units for a shambler) and strikes him for **1 damage every 20 ticks**, the first blow 20 ticks after getting there, exactly as a brute does. A sentry takes 4 blows, a flamethrower 3, a trooper, an archer and a net-thrower 2.
- When its numbers fall, because the others are struck down, netted or have walked off, it **loses heart**: it is a zombie by itself again, and runs if the fighter is within its fear.
- A brute needs no pack: it goes for a fighter whatever its numbers (see Brutes).
- A game can be created **without courage** (`?courage=off` on the table's address): its zombies run from every fighter in their notice range, pack or no pack, as they did before this rule. A new game after such a battle is without courage too (RQ-55, RQ-56).

### Tier 2: runners

- A runner is a shambler that moves **1.5 units per tick** and has a **notice range of 140 units**, for threats and targets alike. It is drawn yellow with a pale rim.
- Its bounty is **3 coins**.

### Death sites

- Every zombie that is struck down, of whatever tier and by whatever hand, leaves a **death site** where it fell: a pale cross in a dotted ring. It is remembered for **600 ticks** (a minute), then cleared away.
- Death sites mean nothing to shamblers and runners. Only stalkers heed them.

### Tier 3: stalkers

- A stalker is a shambler that moves **1.6 units per tick** and has a **notice range of 160 units**. It is drawn violet with a dark rim. Its bounty is **4 coins**.
- A stalker **avoids places where zombies have died**: its centre comes no nearer than **50 units** to a death site. A step that would bring it nearer is not taken:
  - a wandering stalker stops and takes a new heading on its next tick;
  - a stalker going for a target, or running from a threat, takes a step round the death site instead, at right angles to the line from it, on whichever side leads on. If that step is stopped too (by a second death site or a wall) it stands still.
- A stalker that finds itself inside the ring (a zombie died beside it) can move round or away, never nearer.
- So a target that is itself within reach of a death site is safe from stalkers while the site is remembered: a headquarters where zombies have just been cut down, or a general standing among the fallen (RQ-19).
- Stalkers come with wave 3, every third zombie of it, and with every wave after.

### Tier 4: brutes

- A brute is big (radius 16) and hard to bring down: **10 health**. It moves **1.3 units per tick** and notices at **140 units**. It is drawn rust-red with a heavy black rim. Its bounty is **6 coins**.
- A brute **attacks defenders instead of avoiding them**. A defender within its notice range comes before any other target: it walks up to the nearest one (to 32 units, its body and his) and strikes him for **1 damage every 20 ticks**, the first blow 20 ticks after getting there. With no defender in sight it goes for a headquarters or a general like any zombie.
- A **ditch digger** is not a defender to a brute in this sense: he is prey to it as to every zombie. A brute with a fighter in sight goes for the fighter first; with none it goes for the nearest of a ditch digger, a general and a headquarters, and strikes the digger from 32 units as the others do from theirs.
- Brutes come with wave 4, every fourth zombie of it, and with every wave after.

### Tier 5: diggers

- A digger is a shambler that moves **1.3 units per tick** and notices at **140 units**. It is drawn earth-brown with a pale rim. Its bounty is **4 coins**.
- The digger is the zombie. The troop who digs ditches is the **ditch digger** (see Defenders).
- A digger **fills ditches**. A ditch whose dug line is within its notice range, finished or still being dug, comes before a headquarters, a general or a ditch digger: it walks to the nearest point of the ditch, into it (within 14 units of its line), and throws in **one spadeful every 20 ticks**, the first 20 ticks after getting there. Every stretch a ditch digger has dug is a ditch of its own, and the digger fills the one it went for: a stretch takes **3 spadefuls**; several diggers fill it faster. It is drawn filling up from its near end, a third at a time, and after the third it is gone, and the stretches beside it are as they were. It slows zombies until then. Of a stretch that is still being dug only the dug part is noticed and walked into; filling it takes the same 3 spadefuls, and the stretch is then gone from under its ditch digger.
- A digger runs from a defender it notices like the lower tiers, ditch or no ditch. A ditch digger is no such defender: with no ditch in sight the digger goes for him as any zombie does.
- Diggers come with wave 5, its first zombie and every fourth after, and with the waves after it.

### Tier 6: breakers

- A breaker is a shambler that moves **1.3 units per tick** and notices at **140 units**. It is drawn stone-grey with a white rim. Its bounty is **4 coins**.
- A breaker **breaks walls**. A standing wall whose line is within its notice range comes before a headquarters or a general: it walks to the nearest point of the wall, stops 20 units from its line, and lands **one blow every 20 ticks**, the first 20 ticks after getting there. A wall takes **5 blows**; several breakers bring it down faster. Black breaches are drawn along it, closer together with every blow. It stops zombies until the last blow; then it is gone, its **rubble lies for 100 ticks** as when a wall crumbles, and zombies walk through. The coins are not given back.
- A breaker runs from a defender it notices like the lower tiers, wall or no wall.
- Breakers come with wave 6, its first zombie and every fifth after, and with wave 7, every fifth of it.

### Tier 7: ladder zombies

- A ladder zombie is a shambler that moves **1.3 units per tick** and notices at **140 units**. It is drawn dark teal with a rim the colour of its ladder. Its bounty is **4 coins**.
- A ladder zombie **makes a way over walls**. A standing wall whose line is within its notice range comes before a headquarters or a general: it walks to the nearest point of the wall, stops 20 units from its line, and stays, holding a **ladder** over the wall there. It does the wall no harm.
- While the ladder is up, **a zombie the wall stops on its way to a target, or as it runs from a threat, uses the ladder** if its way lies across the wall: it follows the wall towards the ladder instead of towards an end, and from within **30 units** of where the ladder crosses it walks straight over and carries on. Zombies climb from either side. A wanderer that comes to the wall within 30 units of the ladder wanders over; anywhere else it turns away as before.
- The ladder is down the moment its zombie is cut down, netted, or leaves: a ladder zombie runs from a defender it notices like the lower tiers. A zombie on the wall when the ladder goes can step off either side (RQ-21).
- A stalker will not climb a ladder that leads it into a death site.
- **A ladder is a way.** A zombie finding its way to a headquarters counts the ground within 30 units of a standing ladder as open, so its way may lead over the wall there instead of round the end, whichever is shorter; it walks over the wall within 35 units of the ladder.
- The search that makes a sealing wall crumble takes no account of ladders.
- Ladder zombies come with wave 7, its first zombie and every fifth after.

## Losing and winning

- The team **loses** the moment any one headquarters reaches 0 health. The simulation stops.
- The team **wins** the moment the last wave is out of the hole and no zombie is left on the field. The simulation stops.
- After a loss or a win any seated player can start a new game from their seat; it is a fresh table (seats are taken again).

## Pausing and abandoning

- During the battle every taken seat has a **pause** control. Any seated player may pause; the pause is recorded at the tick it happened on.
- While the battle is paused **nothing moves and no orders are taken**: the clock does not run, generals cannot be chosen or dragged, and the seats offer no recruits or works. A pause sign lies over the dimmed field. A player can still sit down.
- Every taken seat, not only the one that paused, then offers two things: **carry on**, which lets the battle run again from the same tick, and a **flag**, to give the battle up.
- Giving up must be **confirmed at the seat that asked**: tapping the flag puts a question at that seat alone (the flag, a yes and a no); the other seats are not asked and can still carry on. Yes abandons the battle; no withdraws the question, and so does carrying on from any seat.
- An **abandoned** battle is over where it stands, neither won nor lost: the field goes grey and every seat offers a new game.

## Generals

- Each seated player has a **general**, who starts beside their HQ.
- During the battle a player orders their general to a point on the field; the general walks there in a straight line at 3 units per tick.
- The order is given with two taps (the general, then the field) or, as a shortcut, by **dragging**: a finger put down on the general and lifted somewhere else sends them there. While the finger is down a dashed line runs from the general to it. A finger lifted while still on the general (within 31 units of their centre: their body and the ring that marks them chosen) is a tap. A drag gives one order, when the finger is lifted; nothing is recorded while it moves. Every finger is followed by itself, so several players can drag at once.
- A general **fights like a sentry**: a zombie within 25 units is struck for **1 damage every 5 ticks**, the first blow 5 ticks after a zombie comes into reach, whether the general is standing or walking. The kill pays the bounty like any other. A general does not chase: the player sends them where the zombies are (RQ-13), and the zombies that notice them come closer by themselves.
- Zombies treat a general as a target. A general who is **caught** is carried back to the spot beside their HQ and is **out of action for 100 ticks**: faded, deaf to orders, unable to recruit, and ignored by zombies. A general needs 10 ticks to cut a shambler down and a shambler 12 to take hold, so one alone never succeeds; two arriving together do.

## Budget

- Each player has their own **purse**, starting at **10 coins**.
- Every zombie defeated pays its **bounty** (2 coins for a shambler, 3 for a runner, 4 for a stalker, a digger, a breaker or a ladder zombie, 6 for a brute), **shared equally between the purses** of the seats that are taken, whoever struck it. It is shared in whole coins: what does not go round is kept and shared with the next bounty, so nothing is lost. A lone player is paid it all; at a table of four a brute pays each purse 1 coin and leaves 2 for the next (RQ-4, RQ-27).
- Each seat shows the team's **tally** of zombies defeated.

## Research

- When the battle starts the table knows how to post **troopers and sentries and nothing else**. Each wave after the first brings one more kind **on offer**, from the moment its first zombie is due:

| Kind | On offer from | Costs to learn |
|---|---|---|
| Trooper | the start | nothing |
| Sentry | the start | nothing |
| Archer | wave 2 | 30 coins |
| Ditch digger | wave 3 | 30 coins |
| Wall builder | wave 4 | 45 coins |
| Net-thrower | wave 5 | 45 coins |
| Flamethrower | wave 6 | 75 coins |

- Any seat **learns** a kind that is on offer by paying for it from its own purse, at any moment of the battle. Research is **shared**: what one seat has paid for, every seat knows (RQ-28). Only then does that kind's control appear, at every seat; the cost of each defender or work is still paid every time.
- Research is **dear**: a kind costs three or more times the 10 coins a seat starts with, so a table chooses what to learn and who pays.
- Each seat has a **research control**, which counts the kinds that seat could pay for this moment. It opens a **panel** on the field in front of the seat, facing its player: a tab for every kind (known, ready to learn, or waiting for its wave), and for the tab chosen its name, what one costs, its properties, and either a tick, the control to learn it with its price, or the wave that will bring it. The panel lies **over the seat's own headquarters and nobody else's play**: where two seats share a corner of the field it is moved along its edge, away from the neighbour, so that it is on no other seat's rail, headquarters or panel (RQ-30). The battle does not stop while a panel is open. Pausing closes the panels, and nothing is learned while the battle is paused.
- Once the table knows a kind, the panel lists **improvements** to it, each bought once for coins, by any seat, for the whole table:

| Kind | Improvement | Changes | Costs |
|---|---|---|---|
| Sentry | Armour | health 4 to 7 | 25 |
| Sentry | Stamina | blows 24 to 40 | 25 |
| Sentry | Sharp blades | damage 1 to 2 a blow | 35 |
| Archer | Practice | an arrow every 45 ticks to every 30 | 25 |
| Archer | Longbows | range 180 to 240 | 30 |
| Archer | Mastery | an arrow every 45 ticks to every 15 | 40 |
| Net-thrower | More nets | nets 8 to 14 | 25 |
| Net-thrower | Heavy nets | a net holds 60 ticks to 100 | 30 |
| Flamethrower | Bigger tank | bursts 30 to 50 | 35 |
| Flamethrower | Longer flame | range 110 to 150 | 35 |
| Ditch digger | Deep ditches | zombies in a ditch move at 0.25 of their speed, not 0.4 | 25 |
| Ditch digger | Lined banks | spadefuls to fill a stretch 3 to 6 | 25 |
| Wall builder | Thick walls | blows to break a stretch 5 to 10 | 30 |
| Wall builder | Long walls | stretches 12 to 18 | 30 |

- An improvement is the table's, like the kinds it has learned, and **holds at once** for every seat's defenders already on the field as well as those posted later: a longer range is drawn and used from that tick, and more health or a larger supply is added to what each defender has left (RQ-25). It is the same for works: a deeper ditch slows more from that tick, lined banks and thick walls are added to what every ditch and wall has left (a stretch still being dug or raised included). Long walls is a larger supply like any other: six more stretches for every wall builder on the field and 18 for those recruited later. The ditch's two improvements are listed under the **ditch digger** and thick walls under the **wall builder**, who are what the table learns; they change the works and nothing about the builders. The panel gives each kind's properties as they stand for the table: for the ditch digger his health, his stretches, what his ditch slows a zombie to and the spadefuls that fill a stretch of it; for the wall builder his health, his stretches and the blows that break a stretch of his wall.
- The archer's two improvements to his hand change the same number. **Mastery holds whether or not the table practised first**, and in whichever order they were bought: practice is the cheaper step on the way, 65 coins for both against 40 for mastery alone (RQ-61).
- The research control counts improvements the seat could buy this moment along with kinds it could learn.
- A game can be created with **a different starting purse** (`?purse=60` on the table's address, 0 to 999): every seat starts with that many coins, and a new game after such a battle does too.
- A game can be created **without research** (`?research=off` on the table's address): every seat knows every kind from the start, nothing can be improved, and there is no research control. A new game after such a battle is without research too.

## Defenders

- A player recruits a defender from their HQ controls, one control for each kind the seat has learned (see Research); the defender is posted **where that player's general is standing** at that moment.
- **Each recruit costs more.** Every defender a seat recruits makes that seat's next one of the same kind dearer by a fifth of what the first cost, to the nearest coin: troopers 3, 4, 5, sentries 5, 6, 7, archers 8, 10, 12, net-throwers 6, 7, 8, flamethrowers 12, 14, 16, ditch diggers 5, 6, 7, wall builders 8, 10, 12. The other kinds and the other seats are not affected, so a line of several kinds costs less than a line of one (RQ-29). When the **next wave begins** every price falls back to the first. The recruit control shows what the next one costs, and so does the research panel. The costs given below are of the first. A game can be created with **flat prices** (`?prices=flat` on the table's address): a defender costs the same every time, and a new game after such a battle has flat prices too.
- Defenders have **health**: a sentry 4, a flamethrower 3, a trooper, an archer, a net-thrower, a ditch digger or a wall builder 2. Only a brute's blows take it, except from a builder, whom every zombie strikes (see Ditch diggers). A defender who has been hurt wears a red ring showing what is left; wounds do not heal, and at 0 he is gone for good (RQ-10).
- Defenders have a **supply**, and none but the archer lasts for ever: a trooper has **8 blows** in him, a sentry **24**, a net-thrower **8 nets**, a flamethrower **30 bursts**, a ditch digger **12 stretches** of ditch, a wall builder **12 stretches** of wall. An **archer never runs out of arrows** (see Archers). Every blow, net or burst takes one, whatever it hits, and so does every stretch dug or raised. A defender who has used some wears a pale ring close about him showing what is left (inside the red ring of his wounds, if he has any). With the last of it he **leaves the field**; that last blow, net or burst still counts. Nothing is given back, and the seat must post another (RQ-24).
- No defender may be posted within **200 units of the hole**. While a player's general stands inside that ring their recruit control is dimmed and a red hole-and-ring sign appears beside it; when it is the purse that is short, the purse turns red instead.

### Troopers

- Cost **3 coins**: the cheapest defender, and known from the start.
- A trooper has **no post**. From where he is recruited he **marches on the nearest zombie on the field**, however far off, at 2.2 units per tick (faster than any zombie), turning to another the moment it is the nearer. Within 25 units he strikes for **1 damage every 5 ticks**, the first blow 5 ticks after getting there. With no zombie on the field he stands where he is.
- He may not be recruited inside the ring around the hole, like any defender, but he walks into it after a zombie (RQ-32).
- Zombies run from him as from any defender; a brute goes for him, and two of its blows finish him.

### Sentries

- The sentry was called the swordsman until slice 40.

- Cost **5 coins**.
- A sentry guards the **150 units around his post**. He runs (2.5 units per tick) at the nearest zombie inside that circle and, once after one, follows it up to **220 units from his post**. Within 25 units he strikes for **1 damage every 5 ticks**, the first blow 5 ticks after getting there. With nothing to chase he walks back to his post.
- Against one brute he wins, with two of his four health gone; the next brute finishes him.

### Archers

- Cost **8 coins**.
- An archer never leaves his post. He aims at the nearest zombie within **180 units** of it and keeps to that one while it stays in range.
- He **never runs out of arrows**: he shoots for as long as he stands, wears no ring for a supply, and leaves the field only when he is struck down.
- What he has instead is a **slow hand**. He looses **one arrow (1 damage) every 45 ticks** (4.5 seconds), the first 45 ticks after taking aim: a shambler takes him two arrows and 9 seconds, a brute ten arrows and 45 seconds. The table makes him quicker by research: **practice** brings it to every 30 ticks and **mastery** to every 15 (see Research). An arrow he is already drawing when the table buys one flies when it was due; the next comes at the new pace.
- A game can be created **with counted arrows** (`?arrows=counted` on the table's address): its archers are as they were before this rule, with a quiver of **20 arrows** that empties (he leaves the field with the last), one arrow every **15 ticks**, and the improvements full quivers (arrows 20 to 35, 25 coins) and quick draw (every 15 ticks to every 10, 35 coins) in place of practice and mastery. A new game after such a battle has counted arrows too (RQ-61, RQ-62).
- Zombies run from an archer, or in a pack go for him, as with any fighter (see Courage).

### Net-throwers

- Cost **6 coins**.
- A net-thrower never leaves his post. He picks the nearest zombie within **140 units** of it that is not in a net and keeps to that one while it stays in range and free. **30 ticks** after picking it he throws, then looks for the next.
- A netted zombie **neither moves nor attacks for 60 ticks**, and is not hurt. Whatever it was doing is broken off: freed, it must walk up to its target and wind up its blow again.
- Zombies run from a net-thrower they notice as from any defender.

### Flamethrowers

- Cost **12 coins**: more than a purse starts with.
- A flamethrower never leaves his post. He turns to the nearest zombie within **110 units** of it and keeps to that one while it stays in reach. **Every 8 ticks**, the first 8 ticks after turning, he burns **every zombie in his cone for 1 damage**: those within 110 units of his post and no more than **30 degrees** either side of the line to the zombie he has turned to.
- The flame burns zombies only (RQ-18).
- Zombies run from a flamethrower they notice as from any defender. A shambler notices him 20 units inside his reach and is usually dead before it is out again; a runner notices him from outside it and keeps away.

### Ditch diggers

- Cost **5 coins**. A ditch digger does not fight. He is a **builder**: he digs a ditch round the hole, and what the seat pays for him is all the ditch costs. His control is the ditch's, with its icon, after the flamethrower's on the rail.
- He **starts digging where he is made**: on the spot where the general stands, on the tick he is recruited. He walks nowhere first (RQ-46).
- He digs round **his own circle**: the circle round the hole that passes through that spot, **clockwise as the table is seen**, in **stretches of 15 degrees**, 24 to the circle, each a straight line from one **corner** to the next. The corners are worked out from the spot he started on and are fixed to a tenth of a unit, so every machine digs the same ground. A general 300 units from the hole gives a circle of 300 units, with stretches 78 units long.
- He digs at **2 units a tick**, standing at the end of what is dug, and **what is dug is a ditch at once**: it slows zombies and can be filled in from the tick it is dug, as far as he has got (see Ditches).
- At the far corner the stretch is finished and he has one stretch fewer in him. There, and on the tick he is recruited, he looks at the stretch ahead:
  - if it **ends off the field** (nearer than 20 units to the edge), his work is over and he **leaves for good** (RQ-49);
  - if it is **dug already**, he **walks it**, at the pace he digs at, digging nothing and **spending nothing** (RQ-47). A stretch counts as dug when a ditch lies along it: when both its middle and its far end are within 20 units of the line of some ditch, whoever dug it and whichever circle that digger was on, a stretch still being dug counting for the whole of its marked line;
  - if it is the **last open stretch of his circle**, the other 23 being dug, he **never closes the circle** (RQ-48): he turns **outward**, digs a link **70 units** straight away from the hole (35 ticks), which costs him nothing, and starts a **new circle** at its end, 70 units further out. He does the same when he has walked a whole circle of dug ground, 24 stretches in a row. A link that is dug already he walks, at 2.5 units a tick. If the link would end off the field he leaves;
  - otherwise he **digs it**.
- So a lone digger on open ground digs half his circle and goes; a digger made on dug ground walks along it until he comes to open ground and digs on from there with all his stretches; and diggers who between them come all the way round leave one stretch open and go on outside, the ditches enclosing one another with a way left through each: a **spiral path** between them.
- He has **12 stretches** of new ditch in him, **half the way round** any circle. With the twelfth dug he leaves the field; the ditch stays. On a circle of 220 units that is 348 ticks of digging. Stretches he walked and links he dug are not counted. The pale ring about him shows the stretches he has left.
- Two diggers made on the same spot: the first digs, and the second walks behind him along the first's marked line, to dig on where the first one stops.
- A digger **cannot be recruited where his first stretch would leave the field** (or, on a circle that is all but closed, his link outward would): the control does nothing there and no coins are spent. A general standing by a headquarters is on a wide circle that soon leaves the field: a digger made there digs a few long stretches and is gone. To have the hole ringed close in, the general walks out to where the ditch should begin.
- He is **vulnerable**. Zombies **do not run from him**, and **every zombie that notices him goes for him** as it goes for a general or a headquarters, whichever of the three is nearest (a headquarters measured to its walls). It walks up to him (its body and his: 28 units for a shambler, 32 for a brute) and strikes him for **1 damage every 20 ticks**, the first blow **20 ticks after reaching him**. He moves as he digs, so the zombie keeps step with him, striking as it walks; only if he gets out of its reach must it reach him and wind up again. He has **2 health**: the second blow kills him. A zombie that comes at him **from behind is in his ditch**, and is caught there (see Pits). One that meets him from the side or ahead keeps its speed.
- What comes before him is what comes before a general: a zombie runs from a fighter it notices, digger or no digger, and a digger, a breaker or a ladder zombie goes for the work it undoes first. A brute goes for a fighter first and for him otherwise.
- **What he dug stays when he is killed** (RQ-50): on the tick he is struck down the stretch he was digging becomes a finished ditch that ends where he stood, however short. If he had dug none of it, nothing is left of it. The stretches he had finished stay too. Nothing is given back.
- He is drawn as a square with rounded corners in his seat's colour, with the trench from his control on it.

### Wall builders

- Cost **8 coins**. A wall builder is the ditch digger's fellow: a **builder** who does not fight, raises a wall round the hole, and is all the wall costs. His control is the wall's, with its icon, last on the rail.
- What is said of the ditch digger holds for him, with three differences. He too starts **where he is made, on the tick he is recruited**, on the circle through that spot, clockwise in stretches of 15 degrees; he leaves where the stretch ahead ends off the field; he **walks ground that is walled already** (a wall standing or going up along the stretch) at the pace he builds at, spending nothing; he never closes a circle but goes 70 units outward and starts a new one; he cannot be recruited where his first stretch would leave the field. He has **12 stretches** of new wall in him and **2 health**; zombies do not run from him and go for him.
- He raises wall at **1 unit a tick**, half a ditch digger's rate, standing at the end of what is built: a stretch of a circle of 220 units takes 58 ticks, and his twelve stretches of it 696 ticks.
- **A wall stops nothing until its stretch is finished** (RQ-50). Zombies walk through the part that is going up, so a zombie behind him is not held back as one behind a ditch digger is.
- **His unfinished stretch goes with him when he is killed** (RQ-50): on the tick he is struck down it is taken off the field. The stretches he had finished stand.
- **He builds no link** (RQ-48): when he goes outward he walks the 70 units, at 2.5 units a tick (28 ticks), so the way out between his inner wall and his outer one stays open.
- Walls and ditches do not get in each other's way: a wall builder builds along ground that is dug, and a ditch digger digs along a wall.
- **No circle of wall is ever closed**: the last open stretch is never built, so the zombies always have a gap to come out by, and the next wall lies outside it with the way winding out between the two.
- A stretch that **crumbles** as he finishes it (see Sealed works) has still cost him one of his twelve. He decides again at its far corner like after any other.
- He is drawn as a square with rounded corners in his seat's colour, with the courses of brick from his control on it.

## Works

- There are two works, and each is built by a troop (see Defenders): a **ditch** is dug by a ditch digger and a **wall** is raised by a wall builder. A seat has no control for a work and taps none onto the field; an old order to start one does nothing.
- A work is built **one stretch of the builder's circle at a time**, and each stretch is a work of its own.
- A ditch works as far as it is dug; a wall does nothing until the last of its stretch is built (RQ-50).

### Ditches

- A ditch has no price of its own: it is dug by a ditch digger, **one stretch of his circle at a time**, at **2 units per tick** (see Ditch diggers). A stretch is 57 units long on a circle 220 units from the hole and 112 on one of 430, and the links between circles are 70.
- **Each stretch is a ditch of its own.** It slows zombies **from the tick the first of it is dug**, as far as it is dug, whatever becomes of the stretches beside it, and a digger (tier 5) fills it by itself with **3 spadefuls**, finished or not. A stretch that has been filled is open ground again, and a ditch digger who comes to it digs it. A ditch digger whose stretch is filled in under him walks on to its far corner; it has cost him nothing.
- A zombie within **14 units of the dug part of a ditch's line** is **in the ditch**, and moves at **0.4 of its speed**, whatever it is doing. The stretch being dug is drawn as a ditch up to its digger, with its marking-out line beyond.

### Pits

- **A ditch is a pit.** A zombie that finds itself in a ditch is **caught**: it cannot get out by itself. This goes for every tier but the digger, which stands in a ditch to fill it and comes and goes as it pleases.
- **Ditches that touch are one pit.** Two dug parts are joined when their lines come within 14 units of each other (or cross), so the stretches a ditch digger digs corner to corner are one pit all the way along, and so are a link and the circles it joins. Two circles 70 units apart are two pits. A stretch still being dug is part of the pit as far as it is dug. The banks of all ditches are drawn under the trenches of all, so a pit is one trench to the eye, with no bank across a corner.
- A caught zombie **wanders the length of its pit** and does nothing else: it goes for nobody, runs from nobody, strikes nothing, and is easy prey. It takes a heading one way or the other along the stretch it is in and holds it for 40 to 120 ticks, at the pace of a zombie in a ditch; where two stretches meet it is in both and may take either, which is how it gets round a corner. A step that would take it out of the pit is not taken, and it picks again on its next tick. It is drawn half sunk, with a broken rim (mood `trapped`).
- It **gets out over another zombie**: one that fell into the same pit before it (of two that fell on the same tick, the one that came out of the hole first), is still caught there, and is within reach, its body and the other's (24 units for two shamblers). From that tick it is up on the other's back: still in the ditch and slowed, but free to do as any zombie does, and once it steps out of the ditch nothing is left of its fall. Should it walk into a pit again it is caught again.
- **The one stood on stays.** So the first zombie into a pit is there until it is struck down or the ditch is filled in, and each later one is held until it wanders within reach of an earlier one or falls in beside it.
- A ditch **filled in** under a zombie (see Diggers) sets it free. So does a net giving: a netted zombie is not caught until the net is off it.
- A zombie that comes at a ditch digger along his trench is caught in it and never reaches him.
- A game can be created **with shallow ditches** (`?pits=off` on the table's address): they slow zombies and catch none, as before this rule (RQ-58 to RQ-60).

### Walls

- A wall has no price of its own: it is raised by a wall builder, **one stretch of his circle at a time**, at **1 unit per tick** (see Wall builders). It is grey while it goes up and pale stone when it stands.
- **Each stretch is a wall of its own.** It stops zombies from the tick it is finished, a breaker (tier 6) breaks it down by itself with **5 blows**, and a ladder stands against one stretch. A stretch that has been broken down or has crumbled is open ground again, and a wall builder who comes to it builds it.
- **No zombie can cross a finished wall.** A zombie's centre comes no nearer than **19 units** to the wall's line (half the wall plus its own body). A step that would bring it nearer is not taken:
  - a wandering zombie stops and takes a new heading on its next tick;
  - a zombie going for a general or a builder, or running from a threat, takes a step along the wall instead, towards whichever end gives the shorter way round, and carries on past the end;
  - a zombie going to a headquarters does not come up against the wall at all: it follows a way round (see How zombies find their way).
- A zombie that finds itself within that distance (a wall finished beside it) can move along the wall or away from it, never nearer.
- Generals and defenders pass through walls, and archers shoot over them (RQ-16).

### How zombies find their way

- **While no wall stands, nothing here applies**: a zombie walks straight at what it is going for, as it always did.
- While any wall stands, a zombie going to a headquarters (a hungry one on the march, or one that has the headquarters in its notice range) **walks the shortest way there that is open**, round the ends of walls, out through the gap in a circle and between two circles of wall.
- The way is worked out on the field cut into **squares of 5 units**. A square can be walked if its centre is at least **24 units** from every standing wall (the 19 a zombie keeps, and a square more), or lies within 30 units of a standing ladder (see Ladder zombies). A step to a square beside costs 5 and to one cornerwise 7, and the way is the cheapest. So the gap of one stretch left in a circle 220 units from the hole (57 units) is a way through, and so is the 70 units between two circles; a gap narrower than about 48 units is not.
- The zombie makes for the furthest point of its way, up to 16 squares on, that it can walk to in a straight line over open squares, so it cuts corners and does not walk in steps. Within **62 units** of the headquarters' centre it is at the door and walks straight up as before.
- If a step on the way is stopped by a wall all the same (a stretch finished beside it), it steps along the wall as a zombie going for a general does.
- A stalker on its way still goes round death sites, and a zombie in a ditch on its way is still slowed.

### Line of sight

- While any wall stands, **a zombie does not go for what a standing wall hides**: a general in action, a builder, the defender a brute would go for, or the ditch a digger would fill, when a wall lies across the straight line from the zombie to it (for a ditch, to its nearest point).
- A **headquarters is noticed through walls**: the way to it leads round. Breakers and ladder zombies go for the wall itself.
- **Fear is not hidden**: a zombie by itself runs from a fighter within its fear, wall or no wall. A brute, which runs from nobody, takes no notice of a defender it cannot see, and neither does a pack: with the fighter hidden its zombies do not go for him, and they do not run from him either.

### Sealed works

- The zombies must always have a way from the hole to every standing headquarters. On the tick a stretch of wall is finished the field is searched over the same squares the zombies walk (ladders aside). If some headquarters can no longer be reached, **that stretch crumbles at once**; the walls finished before it stand. Nothing is given back, and the stretch has cost its builder one of his twelve.
- Builders never close a circle by themselves, so this happens where walls meet the field's edge or one another. A circle 430 units out passes 35 units from the top and bottom edges, too little for a zombie to get by, so an arc of it from top to bottom shuts off one side of the field; wider circles leave the field altogether and can do the same, and so can walls of different circles that end too near each other.
- Rubble lies along its line for **100 ticks**, then is cleared away. It stops nothing.
- When two stretches that close the way are finished on the same tick, the one started first is checked first and falls.
- A ditch only slows zombies, so a ditch never crumbles (RQ-17).

## Balance

- The numbers are checked by **scripted battles** (`src/lib/game/balance.ts`; run it with `nix develop --command bunx vite-node src/lib/game/balance.ts`): whole battles with research, played through the reducer by two kinds of seat over ten seeds, for one, two and four seats.
  - A **careless** seat leaves its general at home and keeps four sentries posted beside its headquarters.
  - A **careful** seat stands its general 230 units out towards the hole, keeps two sentries there, learns each kind of defender as it comes on offer (it recruits no ditch diggers and no wall builders, so it pays for neither), fills a line of eight defenders (sentries, archers, a net-thrower and a flamethrower), buys improvements with what is left over, and sends its general at any zombie that gets within 150 units of its headquarters.
- What they are held to: **a careless team loses, and a careful one can win**, at every size of table. Since zombies take courage from a pack (see Courage) the careless seats still lose every battle, but later, in the sixth or seventh wave, and **the careful ones win every one of the thirty, almost always without a blow landing on a headquarters**: a pack walks up to the line it used to scatter from, and is cut down there. Before that rule the careless seats lost during the fourth wave and the careful ones won 9 of 10 alone, 9 of 10 as a pair and 8 of 10 as four. The numbers have not been set again for it (RQ-57).
- Battles on seeds 1234 and 7 are pinned by a unit test (the careless losses and the careful wins), so a change to a price, a supply or a wave that tips the balance fails there.
- What made the difference, in order: hunger (before it no scripted battle ended), then the horde growing with the table and the bounty being shared (RQ-26, RQ-27). The prices of defenders, works, research and improvements, the supplies and the bounties were tried higher and lower and left as they were: with lower bounties a lone careful seat lost 8 battles in 10.
- Research was then made the table's and about three times dearer (RQ-28), and each recruit of a kind dearer than the last until the next wave (RQ-29). Before that a lone careful seat ended a won battle with about 190 coins unspent after buying everything; now it cannot buy everything, and ends with about 35. With dear research alone the careful seats won 6 or 7 battles in 10; with rising prices as well, which make them spread their coins over more kinds, 8 or 9.

## AI players

A seat can be held by an **AI player**: one of the two scripted players the balance is checked with (above), the **careless** one or the **careful** one. They are the same code (`decide` in `src/lib/features/ai/players.ts`), so what the scripted battles show is what a seat played by an AI does.

- **Seating one.** A tap on an empty seat's join control seats a person. **Holding it down** (about 0.6 seconds) opens a chooser at that seat, facing it: the careless AI, the careful AI, or neither. Each seat has its own, so several can be open at once. It is offered wherever a person could sit down, so also during a battle. An AI player cannot be sent away again (RQ-53).
- **It is a seat like any other**: its own headquarters, general and purse, a share of every bounty, and it counts towards the size of the horde (RQ-26). The event is the ordinary `seat/taken`, with `ai: 'careless' | 'careful'` and the occupant `ai:<seat>`.
- **The table plays for it.** While the battle runs, an AI player **thinks every 10 ticks** (at tick 0, 10, 20 and so on), the AI seats in the order of the seats (bottom, right, top, left), each seeing what the one before it did. What it decides is appended as ordinary commands (`general/ordered`, `defender/recruited`, `kind/learned`, `improvement/bought`) stamped with that tick. The simulation knows nothing of AI players: it replays their commands as it does a person's, so a reload gives the same battle.
- **Each thought is had once.** Which commands are due follows from the record alone (`thoughts` in `src/lib/features/ai/thinking.ts`): those of every thinking tick after the recorded one, up to the tick the clock has reached. The first command appended brings the record to its tick, so drawing the table again, re-simulating between heartbeats or reloading never repeats a thought. A thought that decided nothing leaves no mark and decides nothing again when it is worked out again. When the clock jumps past several thinking ticks at once, each is thought through in order, from the battle as the commands before it left it. At tick 0 a careful AI sends its general out; once it has, there is nothing more to decide there. (If the table is closed in the instant between two commands of one tick, the later ones are not given: that seat simply thinks again ten ticks on.)
- **Not while paused, and not after the end.** A paused battle takes no orders, and no AI gives any.
- **Nobody plays an AI's seat for it.** Its rail shows a robot and its name where a person's shows the player icon, then its purse, the tally and the wave. It has no controls to recruit or research, and its general cannot be chosen or dragged. It does have the controls of the battle itself (start, pause, carry on, give up, new game), so a table with no person at it can still be run (RQ-52).
- **What they do** is described under [Balance](#balance). In short: the careless AI recruits sentries beside its headquarters, up to four, from tick 10 on; the careful AI sends its general to a post 230 units out towards the hole at tick 0 and recruits, learns and improves only while he stands there, sending him at any zombie within 150 units of its headquarters and back afterwards. Neither builds a ditch or a wall.

### The canned battle

`?ai=` on the table's address starts a **fresh game** (as `?new=1` does), seats AI players and **starts the battle**, with nobody touching the table:

| Address | What it starts |
|---|---|
| `/table/?ai=careful` | the careful AI at every seat |
| `/table/?ai=careless` | the careless AI at every seat |
| `/table/?ai=careful,careless,careful,careless` | a list, for the seats in order (bottom, right, top, left; on a table for six: bottom-1, bottom-2, right, top-1, top-2, left) |
| `/table/?ai=careful,careless` | a shorter list leaves the other seats empty, and so does an empty place (`?ai=careful,,careless`); a person can sit down there during the battle |

- One word seats that AI at every seat; a list seats them seat by seat. Anything else (an unknown word, more places than seats, nothing at all) is not an answer: the table opens as it would have without it (RQ-54).
- It combines with the other options of a new game: `seed`, `waves`, `from`, `seats=6`, `research=off`, `hunger=off`, `purse`, `prices=flat`. Without `seed` the battle is a new one every time.
- Like `new` and `seed` it is one-shot: it is taken off the address once used, so a reload resumes the battle and does not begin another. The deployed game is under a base path, so there the address is `https://egirard.github.io/TeamZombieDefence/table/?ai=careful,careless,careful,careless`.
- On seed 1234 (`&seed=1234`): four careful AIs win the full battle at tick 5041 with every headquarters standing; four careless ones lose in the fourth wave at tick 1936; the two in turn (careful, careless, careful, careless) lose in the fourth wave at tick 2172, when a careless headquarters falls. With `&waves=1` each of the three wins, between tick 1187 and tick 1461.

## Open decisions

Rules the original description left open. Each has the default this project took; a different answer is a one-line prompt citing the number.

| # | Question | Default taken |
|---|---|---|
| RQ-1 | How many players? | 1 to 4, one seat per edge, or up to 6 with two seats on each long edge. The players choose before anyone sits down. |
| RQ-2 | How does the team lose? | When any one HQ falls. Nobody is eliminated while the others play on, and everyone has a reason to defend every HQ. |
| RQ-3 | How does the team win? | By clearing the last of seven waves: all of it out of the hole and no zombie left standing. Hungry zombies come to the headquarters by themselves (RQ-26); one that keeps running from a defender must be hunted down, and generals draw them in. |
| RQ-4 | One shared budget or one per player? | A purse per player. A bounty is shared equally between all the purses, whoever made the kill, so nobody is starved by sitting on a quiet edge. (Until slice 35 it was paid in full to every purse, which made a full table four times as rich as a lone player for the same horde: RQ-27.) |
| RQ-5 | Grid or free movement? | Free movement in continuous coordinates. |
| RQ-6 | How does a touch steer the general? | Tap the general (it is marked as chosen), then tap the field. Two taps rather than a drag so several players can do it at once. Dragging from the general to the point is a shortcut for the same order; the two taps always work. |
| RQ-7 | Where does a recruited defender appear? | Where the recruiting player's general is standing, since the general "initiates" and the controls are at the HQ. |
| RQ-8 | Can a player join a battle in progress? | Yes. Their HQ rises when they sit down. Leaving a seat is not offered. |
| RQ-9 | Does the battle run while the table is closed? | No. It resumes from the last recorded tick. |
| RQ-10 | Can zombies hurt tier-1-era defenders or the general? | Defenders: only brutes (tier 4) hurt them, and kill them; the lower tiers avoid them. Nothing heals a defender and nothing is refunded. Ditch diggers are the exception: every zombie goes for them (RQ-37). Generals: caught and put out of action for a while (RQ-14), never killed. |
| RQ-11 | Can defenders be posted on top of the hole? | No: nothing within 200 units of it, or two sentries would end the game. |
| RQ-12 | What do the long edges mean for fairness? | Nothing any more: all four HQs are 650 units from the hole, the long-edge seats being part-way along their edges. This holds however many seats are taken, so nobody moves when another player sits down. The bottom HQ is nearer the left one (309 units) than the right, and the top nearer the right. With six seats the two new headquarters mirror the first two, so each corner of the table has two headquarters 309 units apart and all six are still 650 from the hole. The waves grow with the seats taken (RQ-27). |
| RQ-13 | "The general should be able to attack zombies, like a sentry": does the general also run after them as a sentry does? | No. The general has a sentry's reach and blows but goes only where the player sends them, so an order is never overridden and the player always knows where a recruit will be posted. Shamblers do not run from a general; they come for them. |
| RQ-15 | Where does a ditch or wall run, and must the general stay to build it? | From the general towards a tapped point, up to a greatest length, because the general "starts" it and the controls are at the seat. The general is free to leave at once; the work builds itself at a fixed rate and has no effect until finished. (Since slices 41 and 42 this no longer holds: ditches are dug by ditch diggers and walls raised by wall builders, RQ-33 to RQ-35 and RQ-40.) |
| RQ-16 | Do walls stop the players' own troops? | No: generals and defenders pass through and arrows fly over, so a wall never traps its builder and the rule needed is only about zombies. |
| RQ-17 | "Walls and ditches ... on completion disappear if they would fully block the zombies' path": can a ditch block? And is the path checked again later? | A ditch never blocks, so only walls crumble. The check is made once, when a wall is finished; a headquarters raised later by a player joining behind standing walls is not checked. |
| RQ-18 | "Flamethrowers burn everything in a short cone": the players' own troops and works too? | No: every zombie in the cone, and nothing else. Generals and defenders walk through the flame unharmed, so a flamethrower can be posted beside others without a rule about who stands where. |
| RQ-19 | "Avoid places where zombies died": how near, for how long, and what if the place is in the way? | 50 units, for 600 ticks. A stalker goes round a death site that is in its way; it never crosses one, so a target inside the ring cannot be reached until the site is forgotten. Killing zombies at your own door therefore wards it against stalkers for a minute, which rewards defending close. Death sites are shown to the players from the first kill, whatever tier is on the field. |
| RQ-20 | How many waves, now that there are seven tiers? | Seven: each wave brings one new tier, so the battle teaches them one at a time. The first four waves are as they were; waves 6 and 7 are larger and faster again (30 every 12 ticks, 34 every 10). |
| RQ-21 | "Form ladders for others to climb walls": how many zombies make a ladder, where, and who climbs? | One zombie is one ladder, at the point of the wall nearest to where it noticed it. Any zombie climbs, in either direction, but only one that the wall is actually stopping; nobody is drawn to a ladder from afar. A wall still slows the horde, because the climbers must first find the ladder, and killing, netting or scaring off the one zombie closes the wall again, so a guarded wall keeps its worth. A wall with a ladder is not a way through for the sealed-works rule. |
| RQ-22 | Who may pause, carry on or abandon, and must the others agree? | Any seated player, alone. It is a co-operative game played at one table: whoever needs the battle stopped can say so out loud as well. Abandoning is behind two steps (pause, then the flag) and a confirmation at the same seat, so a stray touch cannot end a battle. An abandoned battle counts as neither a win nor a loss. |
| RQ-23 | "Upgrades become available during play, and the players can choose them": when, at what price, and for whom? | One kind comes on offer with each wave, in the order asked for (sentries, archers, ditches, walls) and then net-throwers and flamethrowers, so a new zombie tier and a new answer arrive together. Sentries are known from the start: a seat that could post nothing would have no first move. Learning costs coins, so it competes with posting defenders. Each seat learns for itself from its own purse, as it recruits for itself: more players do not make research cheaper, and a player who joins late starts with sentries. |
| RQ-24 | "Most units should have a reasonably limited life (hit points, ammunition, etc)": what ends a defender whom no brute reaches? | A supply that every use takes one from, the same rule for all four kinds: arrows, nets and fuel for those who stand off, and for the sentry the blows he has in him. Health stays what brutes take. So a line of defenders wears thin as it is used and must be paid for again, and a quiet post lasts. Works are not given a supply: diggers and breakers already undo them. |
| RQ-25 | Does an improvement reach the defenders already posted? | Yes, at once. A player who buys longbows sees every range circle grow, which is the reward for buying; and since defenders are used up (RQ-24), holding an improvement back for the next recruit would mostly be a rule to explain. More health or supply is added to what a defender has left, not refilled to the new maximum, so buying it is not a way to heal. Accuracy is not improved because nobody misses: every arrow, net and burst hits what it is aimed at. |
| RQ-26 | Played by scripted players, the battle put no pressure on anybody: zombies wandered at random, most never came near a headquarters, and no battle ended. What brings them on? | Hunger. A zombie wanders for 300 ticks and then marches on the nearest standing headquarters until something in its notice range takes its attention. The first half-minute still spreads each wave over the field, so they arrive from several sides and not in a file; after it every zombie is somebody's problem. Nearest, not weakest or richest, so a player can see whose it will be. An undefended headquarters now falls to the first wave (tick 961 on seed 1234, not 2239), and one sentry holds it. A battle can still be created without hunger, as it can without research. |
| RQ-27 | Should a full table face the horde a lone player faces? | No. Played by scripted players, a table of four with one seat's waves and a full bounty in every purse won without a headquarters being touched, each player meeting a quarter of 154 zombies with four times the coins for each. Paying full bounties for a horde four times the size left every purse overflowing; sharing the bounty over a horde four times the size was lost every time, since a headquarters that draws more than its share falls and takes the team with it. Half as large again for each seat after the first, with the bounty shared, is the middle that the scripted players can win and can lose at one, two and four seats. Each seat still pays for its own research (RQ-23), so at a larger table not everybody can learn everything: the players have to choose who learns what. |
| RQ-28 | "Upgrades can be bought by any player, but are applied to all of them. Upgrades need to be quite expensive": what is shared, and how dear? | Everything in the research panel: the kinds a table learns and the improvements to them. Any seat pays from its own purse and every seat has it from that tick, on the defenders and works already out as well. This replaces each seat learning for itself (RQ-23, RQ-27). Prices are about three times what they were (a kind 30 to 75 coins, an improvement 25 to 35): the whole of research now costs 635 coins, more than the 585 or so a lone seat earns in a battle, so nobody buys everything. The price does not grow with the table: a larger table earns more between its purses and can afford more of it, which is what it gets for agreeing who pays. |
| RQ-29 | "Purchasing units needs to scale up the cost for each purchase of the same type, to promote multiple types to be purchased": by how much, for whom, and for how long? | A fifth of the first price for every earlier recruit of that kind by that seat: enough that the fourth sentry (8 coins) costs what a first archer does. It is each seat's own count, since each seat has its own rail and its own line. The count starts again with every wave: defenders are used up and must be replaced all through a battle (RQ-24), and a price that only ever rose lost every scripted battle a lone seat played, the twentieth sentry costing five times the first. Starting again with the wave also gives each wave a first move worth thinking about. Walls keep one price: a wall is not a unit. Until slice 41 ditches kept one price too; a ditch is now dug by a ditch digger, who is recruited like the others, and his price rises by 1 coin with each (RQ-33). |
| RQ-30 | "The tech upgrade dialog shouldn't overlap other player's zones of play, but should overlap the player's own zone": what is a zone, and where does the panel go? | A seat's zone is what it plays with: its rail, its headquarters and its own research panel. A panel as long as the rail, centred on it, lay on the neighbour at the two corners that a long-edge seat shares with a short-edge one (the end of the neighbour's rail, and the neighbour's panel when both were open). Each panel is now moved along its own edge by the least that clears every other taken seat's rail and headquarters, and then the other panels, keeping its own headquarters beneath it where it can and always staying in front of part of its own rail. Panels are placed for the seats that are taken, open or not, so one player opening a panel never moves another's. A seat alone, or with no neighbour at its corner, has its panel where it was. |
| RQ-31 | "Make the waves distinct, and when a new wave starts show 'wave 3: Introducing the axe zombie <icon>', so that players know what the zombies are called": what marks a wave, and where is it said? | Each wave already had one kind of its own (the seven tiers come one a wave) and a lull of 200 ticks before it; what was missing was telling the players. The banner names the wave's newcomer by the name these rules use for it, beside its picture, for six seconds. It is drawn once for every edge that has a player, turned to face them, since players sit all round the table and a single line of text would be upside down for half of them. It lies by the hole, where the newcomer is about to come out and where nothing can be posted, so it covers no defender. Recruit prices also fall back when a wave begins (RQ-29), so a new wave is a new start for the purse as well. The order of kinds inside a wave was left alone: the newcomer is not the first out of the hole. |
| RQ-32 | "Rename the swordsman to sentry and introduce a new cheapest unit called a trooper. Troopers march to the nearest zombie and engage": how cheap, how far, and for how long? | 3 coins against the sentry's 5, known from the start beside him. Nearest to the trooper himself, anywhere on the field, chosen afresh every tick, so he needs no post, no circle and no leash: the sentry holds a place, the trooper goes out. He is faster than every zombie (2.2 units a tick against 1.6 at most), or those that run from him would never be caught. He has 8 blows, a third of a sentry's, and a trooper's 2 health: enough for four shamblers, so he pays for himself and no more, and a brute ends him. He cannot be recruited inside the ring round the hole (RQ-11) but may follow a zombie into it; with 8 blows he cannot hold the hole shut. He has no improvements yet. |
| RQ-33 | "Let's change digging to be a digger troop. When the general makes one it will start to dig": what is he called, when the tier 5 zombie is already the digger, and what becomes of the ditch's control, price and research? | The zombie keeps its name. The troop is the **ditch digger**, kind `ditcher` in events and state, a defender like the others: recruited where the general stands, for coins, not inside the ring round the hole, not while the general is out of action. He takes over what the ditch had, so that a rail looks as it did: the ditch's icon, its 5 coins (now rising by 1 with each recruit in a wave, as a sentry's do, RQ-29), its place after the flamethrower, and its place in research (on offer from wave 3, 30 coins to learn). A seat no longer taps a ditch onto the field, and an old order for one is refused. "We'll do the same thing for wall builders" is the next slice: until it lands a wall is still started by the general (RQ-15). |
| RQ-34 | "It will start to dig a circle around the center pit": which circle, and in what steps? | Rings round the hole, the innermost 220 units out (just outside the 200 units where nobody is posted, RQ-11) and one every 70 units beyond it, which leaves a zombie room to walk between two of them. Each ring is cut into 24 stretches of 15 degrees, straight from corner to corner, clockwise as the table is seen, with the corners on whole units so that every machine digs the same ground. A stretch is one ditch, which is what the rules for ditches already knew: it slows by itself, and a digger zombie fills one stretch with 3 spadefuls, not a whole ring. The digger starts at the corner nearest to where his general stood, so the player chooses where the ditch begins by where the general is. Nothing is dug within 20 units of the field's edge, so only the four inner rings can be whole. (Since slice 43 the rings are no more: a builder starts on the spot he is made and works the circle through it, RQ-46. The 24 stretches of 15 degrees, clockwise, and the 70 units between circles stand.) |
| RQ-35 | "When it reaches a location where the circle would be closed it moves outward and continues an enclosing circle, leaving a spiral path between the trenches": when exactly does he move outward, and what if there is nowhere to go? | At every corner he looks at the stretch ahead. If it is dug or being dug, or is the last open stretch of a whole ring, he walks out to the same corner of the next ring and looks again; otherwise he digs it. Walking out digs nothing and costs him nothing. So a circle is never closed, by one digger or by several: each ring keeps at least one stretch open, the next digger's ditch lies outside it, and the way from the hole winds out between them. A ditch only slows (RQ-17), so nothing here is about sealing; the open stretch is what was asked for. Where the next corner of his ring, or the corner outward of him, is off the field, he leaves for good: he does not turn back or dig the other way. Of two diggers at one corner on one tick, the one recruited first digs. (Since slice 43 he walks dug ground and does not step out past it, RQ-47, and moves outward only so as not to close his circle, digging his way there, RQ-48.) |
| RQ-36 | "Can only build for a limited time.... About a half of a rotation": how long is that? | 12 stretches of the 24, counted as his supply like a sentry's blows (RQ-24) and shown by the same pale ring. It is counted in stretches and not in ticks, so half a rotation is half a rotation on any ring: 348 ticks of digging on the innermost and 684 on the fourth. Walking to his corner and walking outward take none of it. With the twelfth stretch he leaves and the ditch stays; two diggers one after the other on open ground ring the hole but for one stretch. (Since slice 43 only stretches of new work are counted: stretches walked and links outward are not, RQ-47 and RQ-48.) |
| RQ-37 | "They are both initially vulnerable to attacks": vulnerable to whom, and how? | To every zombie, for as long as he is on the field. Until now only brutes hurt a defender and the lower tiers ran from all of them (RQ-10); a ditch digger scares nobody and is a target like a general or a headquarters, the nearest of the three being the one a zombie goes for. It strikes him for 1 damage every 20 ticks from its own radius plus his, the first blow 20 ticks after reaching him, and he has 2 health. Because he moves as he digs, a zombie may step and strike on the same tick and keeps its wind-up while he stays in its reach, or he would walk out of every blow. Brutes go for a fighter before him and otherwise treat him as the rest do. Zombies still run from a fighter they notice, so a digger is kept alive by posting fighters where he digs. |
| RQ-38 | What becomes of a stretch whose digger is killed while digging it? | It goes with him, on the tick he falls. A stretch does nothing until it is finished, and nobody else can finish it, so what was left would be a mark on the field that never became a ditch. The stretches he finished stay, and the open stretch is free for the next digger. A digger who leaves by himself always leaves from a corner, with nothing unfinished. Nothing is given back. (Since slice 43 this holds for walls only: what a ditch digger dug of his stretch stays, RQ-50.) |
| RQ-39 | What becomes of the ditch's improvements, now that the table learns a troop and not a work? | Deep ditches and lined banks keep their names and prices (25 coins each) and are listed under the ditch digger, who is what was learned. They still change the ditch, not the digger: deep ditches slow a zombie to 0.25 of its speed from that tick, and lined banks add 3 spadefuls to every stretch dug or being dug and make new ones take 6 (RQ-25). The panel lists the digger's health and stretches beside his ditch's numbers. Neither his health nor his 12 stretches can be improved yet. |
| RQ-40 | "We'll do the same thing for wall builders": what is the same, and what becomes of the wall's control, price and research? | Everything but the rate. The troop is the **wall builder**, kind `waller`: recruited where the general stands, the same rings, corners and stretches as the ditch digger (RQ-34), the same three choices at a corner (RQ-35), 12 stretches (RQ-36), 2 health and every zombie's prey (RQ-37), and his unfinished stretch goes with him (RQ-38). He takes over what the wall had: its icon, its 8 coins (rising by 2 with each recruit in a wave, RQ-29), its place last on the rail and in research (wave 4, 45 coins). He raises 1 unit a tick, as walls always went up, so he is on the field twice as long as a ditch digger and needs guarding twice as long. Walls and ditches are counted apart: either may run along a ring the other is on. A seat no longer taps a wall onto the field (RQ-15), and an old order for one does nothing. (Since slice 43 "the same rings" reads "a circle of his own, through the spot he is made on", and three things differ from the ditch digger: RQ-48 and RQ-50.) |
| RQ-41 | A ring of wall that closed would shut the zombies in. Who prevents it? | The builder, before the sealed-works rule has to: like the ditch digger he never builds the last open stretch of a whole ring (RQ-35), so every ring keeps a gap of at least one stretch, 57 units on the innermost. The sealed-works rule (RQ-17) stands for what he cannot foresee, which is walls meeting the field's edge on the rings that leave it; there a stretch finished that cuts a headquarters off crumbles as before. It has still cost the builder one of his stretches: he did the work. (Since slice 43 walls of different circles may also end too near one another, and the sealed-works rule stands for that as well.) |
| RQ-42 | Curved walls: a zombie that slides along the wall towards the nearer end goes round and round inside a ring. How do zombies get out? | While any wall stands, a zombie going to a headquarters walks the shortest open way there, searched over squares of 5 units from the headquarters' door outwards and kept until the walls change. Squares of 10 were tried first and closed the one-stretch gap, so the squares are 5 and a square is open 24 units from a wall (the 19 a zombie keeps, plus a square, so that a straight line over open squares never touches a wall). Steps cost 5 and 7, whole numbers, so every machine finds the same way. With no wall standing the search is not run at all and a battle without walls goes exactly as it did. Only the walk to a headquarters uses it: a zombie going for a general or a builder still walks straight and slides along a wall, since such a target is near and seen (RQ-43). |
| RQ-43 | Should a zombie go for a general or a builder on the other side of a wall? | No. It would stand at the wall for as long as he stayed in range, which a wall round the hole makes the usual case. A zombie goes for a general, a builder, a brute's defender or a digger's ditch only when no standing wall lies across the straight line to it. A headquarters is still noticed through walls, because the way to it leads round them, and fear is not hidden: a zombie runs from a defender in range, seen or not, as it did. |
| RQ-44 | How do ladders fit the way-finding? | A standing ladder opens the squares within 30 units of where it crosses its wall, so the way to a headquarters may lead over the wall there when that is shorter than the way round; the zombie walks over within 35 units of the ladder. The zombies that slide along a wall use ladders as they did (RQ-21). The search that makes a stretch crumble still takes no account of ladders. |
| RQ-45 | What becomes of the wall's improvements? | Thick walls keeps its name and price and is listed under the wall builder: it adds 5 blows to every stretch standing or going up and makes new ones take 10 (RQ-25). Long walls can no longer mean a longer wall, since a stretch is as long as its ring makes it; it gives the builder 18 stretches for 12, three quarters of the way round, and adds 6 to every wall builder on the field, as a supply improvement does. |
| RQ-46 | "Builders should start building in the same spot they are recruited": on which circle, and from which tick? | On the tick he is recruited, on the spot where the general stands, round the circle about the hole that passes through that spot: he walks to no corner first. The fixed rings of slices 41 and 42 are gone; every builder has his own circle, cut into 24 stretches of 15 degrees from his own starting spot, clockwise. The corners come from a table of the 24 rotations worked out once and are fixed to a tenth of a unit, so no machine's arithmetic can differ. He cannot be recruited closer than 200 units to the hole, as no defender can (RQ-11), nor where his first stretch would end off the field: there the order is refused and nothing is spent. To have it otherwise, say where such a builder should go instead. |
| RQ-47 | "If the area is already built, the builder walks along it without consuming capacity": what counts as built, and how fast does he walk? | A stretch ahead counts as worked when a work of his own kind lies along it: its middle and its far end are both within 20 units of the line of one ditch (for a digger) or one wall (for a wall builder), whoever made it, on whichever circle. A stretch still being built counts for the whole of its marked line, so that two builders never build the same ground twice: a second builder made on the same spot walks behind the first. He walks at the pace he builds at (2 units a tick for a digger, 1 for a wall builder) and it costs him none of his 12 stretches. To change the pace or the 20 units, say the number. |
| RQ-48 | "Builders never close a circle; they move outward": when, how far, and what is built on the way? | When the stretch ahead is open and the other 23 of his circle are worked, or when he has walked 24 worked stretches in a row. He goes 70 units straight away from the hole and starts a new circle there, with what he has left of his 12 stretches. A ditch digger digs that link, at his usual pace and at no cost to his supply, so the ditch winds outward unbroken; a wall builder walks it and builds nothing, because a wall there would shut the way out between his inner wall and his outer one and crumble as sealed (RQ-17). If the end of the link is off the field he leaves. To have wall builders build the link too, say so. |
| RQ-49 | What does a builder do when his circle runs off the field? | He leaves for good, with whatever he had left in him. A stretch is off the field when its far end is nearer than 20 units to the edge. He does not turn back, dig the other way or step inward: the player chose the circle by where the general stood. Only circles up to 430 units from the hole lie wholly on the field. To have him do something else at the edge (turn outward, or follow the edge), say which. |
| RQ-50 | "Building is effective immediately": for walls too? And what is left of a builder's unfinished stretch when he is killed? | For ditches, yes: the dug part of a stretch slows zombies and can be filled in from the tick it is dug, and it is drawn as a ditch up to the digger. When the digger is killed, the dug part stays as a finished ditch ending where he stood. **Walls are different, and this is a reading**: a wall stops zombies only when its stretch is finished, and a killed wall builder's unfinished stretch is taken away. A wall that stopped zombies as it rose would change the way to the headquarters, and have to be searched for sealing, on every tick and not once a stretch; and half a stretch of wall is a thing zombies walk round the end of, where half a stretch of ditch does its whole work on whoever is in it. To have part-built walls stop zombies, or stay when their builder dies, say so. A side effect of the ditch's half of this: a zombie coming at a digger from behind is in his ditch and slowed, so it falls behind him; a wall builder has no such shelter. |
| RQ-51 | "Two models of AI": which, and how does the table play for them? | The two scripted players of the balance, **careless** and **careful**, exactly as the scripted battles play them: the code that decides is shared, and the pinned balance results did not move when it was shared. The table thinks for each AI seat every 10 ticks and appends what it decides as ordinary commands, so the simulation and a reload know nothing of AI players. Seat order within a tick is the order of the seats round the table (bottom, right, top, left), where the scripted battles go bottom, top, left, right, so a table of four AIs does not play tick for tick the scripted battle of four. |
| RQ-52 | What does an AI player's rail show, and who can run a battle nobody is playing? | A robot and the AI's name (text, facing the seat) in place of the player icon, then purse, tally and wave. No controls to recruit or research, and the general takes no orders from a finger. Every AI rail has the controls of the battle itself, always (start, pause, carry on, give up, new game), not only when no person is seated: a person may be standing at an AI's side of the table. |
| RQ-53 | Can an AI player be sent away, or a person take over its seat? | No. A seat once taken stays taken for the battle, by an AI as by a person; the chooser can be put down before choosing (the cross), and that is the only way back. To empty a seat, start a new game. |
| RQ-54 | What does the canned address do with a list that does not fit, and which seed does it use? | One word is every seat; a list is the seats in order, a shorter list or an empty place leaving seats for people; an unknown word or too many places makes the whole parameter no answer, and the table opens as if it were not there (no fresh game). The battle starts at once even when seats are left empty. The seed is a fresh one unless `seed=` pins it, as for any new game; a "new game" after it is an empty table, not the same AIs again. |
| RQ-55 | "Less afraid, especially in a group": how much less, and what is a group? | By itself a zombie runs only from a fighter within two thirds of its notice range (it used to be all of it), and once running keeps on until he is out of notice range, so that it does not dither on the edge. A group is three: the zombie and at least two others within 80 units of it, counted about each zombie by itself. |
| RQ-56 | "They should move to attack a threat when they have numbers": how do they attack? | As a brute does: the nearest fighter in notice range that no wall hides comes before everything else, the zombie walks up to him and strikes for 1 damage every 20 ticks. Builders are no threat and are gone for as before. When a zombie's numbers fall below three it is by itself again and runs if he is within its fear. |
| RQ-57 | Courage made the scripted battles easier, not harder: a pack that walks up to a line of defenders is cut down where it used to scatter and slip past. | Left as it is and said plainly: the careful seats now win all thirty scripted battles. A blow takes 20 ticks to wind up and a sentry kills a shambler in 10, so a pack of three seldom lands more than one. Making packs dangerous (a quicker first blow, more health in a pack, larger waves) is a balance question for a prompt of its own. |
| RQ-58 | "When a zombie is in a pit": is a pit the ditch, and which zombies does it catch? | Yes: the ditch a ditch digger digs is the pit; there is no second work. Every tier is caught but the digger zombie, whose trade is standing in ditches to fill them. A caught zombie only wanders: it does not strike a builder beside it or run from a fighter. Hungry zombies do not go round a pit; they march into it. |
| RQ-59 | "Until there is another zombie to stand on": which stands on which, and what becomes of the one underneath? | The later comer climbs over one that fell into the same pit earlier and is still caught, when it is within reach of its body and the other's. The one underneath stays caught. So a pit keeps its first zombie and delays the rest; it is no wall. The climber is free while it stays in the ditch and is caught afresh if it leaves and walks into a pit again. |
| RQ-60 | "Make adjacent pits join together": to the eye, or in the rules? | Both. Each stretch drew its own bank across the corner, so a ditch looked like a row of separate pits: banks are now drawn under all trenches. And stretches whose lines come within 14 units of each other are one pit in the rules: a zombie wanders from one into the next and climbs over a zombie in any of them. Each stretch is still filled in by itself. |
| RQ-61 | "Archers should not run out of arrows, but instead have a reload rate that starts very slow": how slow, and what makes it quicker? | One arrow every 45 ticks, three times as long as before. "Starts" is read as where the table starts: research makes him quicker, as it improves everything else, in two steps that take the place of full quivers and quick draw: practice (every 30 ticks, 25 coins) and mastery (every 15, the old pace, 40 coins). The other reading, each archer getting quicker the longer he stands, would need a count kept on every archer and a way to show it; a one-line prompt if that is what was meant. The scripted battles come out as before: careless seats lose all thirty, careful seats win all thirty. |
| RQ-62 | Thirteen earlier scenarios post archers with quivers, and their stories turn on the old pace and the 20 arrows. | As with courage and pits (RQ-56, RQ-58): `?arrows=counted` is a real option on `game/created`, with the old archer whole (quiver, pace and his two old improvements). The scenario helper asks for it unless a scenario is about the new archer. |
| RQ-14 | How is a general caught, and for how long are they out? | A shambler that holds a general for 12 ticks carries them off; the general is out for 100 ticks (10 seconds) beside their HQ. While out they cannot be ordered and the seat cannot recruit. |
