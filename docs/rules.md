# Rules

An implementation-oriented summary of Team Zombie Defence. Sections marked **(planned)** describe rules that no slice has implemented yet; everything else is in the code and pinned by tests. Numbers are first-cut values chosen for a playable loop, not balanced ones.

## The model: a tick simulation

- The battlefield is a rectangle of **1600 × 900 world units**. Everything moves freely in it (no grid).
- Time advances in **ticks of 100 ms** (10 per second). The simulation is a pure function `stepTick(state) → state`; randomness comes only from seeded PRNG streams carried in the state.
- Nothing about the simulation is stored. The event stream holds only what players did and how far the clock has run:
  - every command carries the `tick` it happened on;
  - `time/advanced { tick }` records that the clock reached a tick with nothing else happening (the table appends one every 5 seconds of play, so a reload loses at most that much).
- To apply an event stamped `tick`, the reducer first runs the simulation forward to that tick, then applies the command. An event stamped earlier than the current tick is stale and is rejected.
- The battle only runs while the table is open; closing the table pauses it.

## Seats and headquarters

- The table offers one seat on each edge (four in all). A player takes a seat by tapping it, at any time, including during a battle.
- Taking a seat raises that player's **headquarters (HQ)** on the field in front of the seat, 150 units in from the edge. An HQ has **20 health**.
- Every HQ is **650 units from the hole** (to the nearest unit). The field is wider than it is tall, so the seats on the long edges are not at the middle: the bottom seat and its HQ are towards the left (223, 750) and the top ones towards the right (1377, 150), each to its own player's left and opposite each other across the hole. The side HQs are at the middle of their edges (150, 450) and (1450, 450).
- The **zombie hole** is at the centre of the field (800, 450).

## Starting

- Any seated player starts the battle from their seat. The battle begins at tick 0.

## Zombies

### Emerging

- Zombies come in **five waves**. The first zombie emerges at tick 10.

| Wave | Zombies | One every |
|---|---|---|
| 1 | 10 | 40 ticks |
| 2 | 14 | 32 ticks |
| 3 | 18 | 26 ticks |
| 4 | 22 | 20 ticks |
| 5 | 26 | 14 ticks |

- Between the last zombie of one wave and the first of the next there is a **lull of 200 ticks**, whether or not the earlier wave has been cleared.
- Every seat shows the wave that is out and how many there are (`2/5`).
- A game can be created as a shorter battle of the first *n* waves (`?waves=n` on the table's address), or as one that begins with wave *n* (`?from=n`), for practice against the later tiers.
- Each wave is made of the kinds below in a fixed, repeating order from its first zombie: wave 1 is all shamblers; wave 2 is shambler, shambler, runner; waves 3 and 4 are shambler, runner, stalker; wave 5 is runner, stalker, stalker.

### Tier 1: shamblers

- Speed 1.2 units per tick. Health 2.
- **Wander:** a shambler picks a random direction and walks it for 40 to 120 ticks, then picks another. One that reaches the edge of the field turns to a new direction.
- **Notice range 90 units**, measured to a headquarters' walls (its centre is 45 further). A shambler acts only on what is inside that range:
  - a **threat** (a defender within 90 units): it walks directly away from the nearest one, and goes back to wandering once none is in range;
  - otherwise a **target**: a headquarters, or a general in action within 90 units. It goes for whichever is nearer (a headquarters measured to its walls). At a headquarters it attacks for **1 damage every 20 ticks**; a general it has had within 25 units for **12 ticks** it carries off (see Generals);
  - otherwise it wanders.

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
- Stalkers are every third zombie of waves 3 and 4 (shambler, runner, stalker) and two in three of wave 5 (runner, stalker, stalker).

### Higher tiers **(planned)**

- **Brutes** attack defenders instead of avoiding them.
- **Diggers** fill ditches, **breakers** break walls, and **ladder zombies** stand at a wall so others can climb over.

## Losing and winning

- The team **loses** the moment any one headquarters reaches 0 health. The simulation stops.
- The team **wins** the moment the last wave is out of the hole and no zombie is left on the field. The simulation stops.
- After a loss or a win any seated player can start a new game from their seat; it is a fresh table (seats are taken again).

## Generals

- Each seated player has a **general**, who starts beside their HQ.
- During the battle a player orders their general to a point on the field; the general walks there in a straight line at 3 units per tick.
- A general **fights like a swordsman**: a zombie within 25 units is struck for **1 damage every 5 ticks**, the first blow 5 ticks after a zombie comes into reach, whether the general is standing or walking. The kill pays the bounty like any other. A general does not chase: the player sends them where the zombies are (RQ-13), and the zombies that notice them come closer by themselves.
- Zombies treat a general as a target. A general who is **caught** is carried back to the spot beside their HQ and is **out of action for 100 ticks**: faded, deaf to orders, unable to recruit, and ignored by zombies. A general needs 10 ticks to cut a shambler down and a shambler 12 to take hold, so one alone never succeeds; two arriving together do.

## Budget

- Each player has their own **purse**, starting at **10 coins**.
- Every zombie defeated pays its **bounty (2 coins for a shambler, 3 for a runner, 4 for a stalker) to every player's purse**.
- Each seat shows the team's **tally** of zombies defeated.

## Defenders

- A player recruits a defender from their HQ controls, one control for each kind; the defender is posted **where that player's general is standing** at that moment.
- No defender may be posted within **200 units of the hole**. While a player's general stands inside that ring their recruit control is dimmed and a red hole-and-ring sign appears beside it; when it is the purse that is short, the purse turns red instead.

### Swordsmen

- Cost **5 coins**.
- A swordsman guards the **150 units around his post**. He runs (2.5 units per tick) at the nearest zombie inside that circle and, once after one, follows it up to **220 units from his post**. Within 25 units he strikes for **1 damage every 5 ticks**, the first blow 5 ticks after getting there. With nothing to chase he walks back to his post.
- Swordsmen cannot be hurt yet (RQ-10).

### Archers

- Cost **8 coins**.
- An archer never leaves his post. He aims at the nearest zombie within **180 units** of it and keeps to that one while it stays in range. He looses **one arrow (1 damage) every 15 ticks**, the first 15 ticks after taking aim.
- Shamblers run from an archer they notice (within 90 units) as from any defender.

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

## Works

- A player starts a work in two taps: its control at their seat (it lights up, and a circle around their general shows how far the work can reach), then a point on the field. The work runs in a straight line **from where the general stands towards the tap**, ending at the tap or at the work's greatest length, whichever is nearer. A tap nearer than the least length does nothing and the seat stays chosen; tapping the control again puts it down.
- A work is paid for when it is started and is **built gradually** from the general's end. It does nothing until the last of it is built. The general need not stay.
- A work may be started anywhere on the field, the ring around the hole included, but not while the player's general is out of action.
- A seat holds one choice at a time: choosing a work lets go of a chosen general and the other way round.

### Ditches

- Cost **5 coins**. Between **40 and 260 units** long, dug at **2 units per tick** (a full-length ditch takes 13 seconds).
- A zombie within **14 units of a finished ditch's line** moves at **0.4 of its speed**, whatever it is doing.

### Walls

- Cost **8 coins**. Between **40 and 200 units** long, raised at **1 unit per tick** (a full-length wall takes 20 seconds).
- **No zombie can cross a finished wall.** A zombie's centre comes no nearer than **19 units** to the wall's line (half the wall plus its own body). A step that would bring it nearer is not taken:
  - a wandering zombie stops and takes a new heading on its next tick;
  - a zombie going for a target, or running from a threat, takes a step along the wall instead, towards whichever end gives the shorter way round, and carries on past the end.
- A zombie that finds itself within that distance (a wall finished beside it) can move along the wall or away from it, never nearer.
- Zombies still notice through a wall. Generals and defenders pass through walls, and archers shoot over them (RQ-16).

### Sealed works

- The zombies must always have a way from the hole to every standing headquarters. On the tick a wall is finished the field is searched (in squares of 10 units; a square can be walked if its centre is at least 19 units from every standing wall, so a gap narrower than 38 units is closed). If some headquarters can no longer be reached, **that wall crumbles at once**; the walls finished before it stand. The coins are not given back.
- Rubble lies along its line for **100 ticks**, then is cleared away. It stops nothing.
- When two walls that close a ring are finished on the same tick, the one started first is checked first and falls.
- A ditch only slows zombies, so a ditch never crumbles (RQ-17).
- While a seat is placing a work, a tap on a general counts as a tap on the field beneath them, so a work can end where a general stands.

## Open decisions

Rules the original description left open. Each has the default this project took; a different answer is a one-line prompt citing the number.

| # | Question | Default taken |
|---|---|---|
| RQ-1 | How many players? | 1 to 4, one seat per edge. Six (two per long edge) is a later slice. |
| RQ-2 | How does the team lose? | When any one HQ falls. Nobody is eliminated while the others play on, and everyone has a reason to defend every HQ. |
| RQ-3 | How does the team win? | By clearing the last of five waves: all of it out of the hole and no zombie left standing. Shamblers that wander off must be hunted down; generals draw them in. |
| RQ-4 | One shared budget or one per player? | A purse per player. A bounty is paid in full to every purse, so nobody is starved by sitting on a quiet edge and there is nothing to split. |
| RQ-5 | Grid or free movement? | Free movement in continuous coordinates. |
| RQ-6 | How does a touch steer the general? | Tap the general (it is marked as chosen), then tap the field. Two taps rather than a drag so several players can do it at once; drag is a planned shortcut. |
| RQ-7 | Where does a recruited defender appear? | Where the recruiting player's general is standing, since the general "initiates" and the controls are at the HQ. |
| RQ-8 | Can a player join a battle in progress? | Yes. Their HQ rises when they sit down. Leaving a seat is not offered. |
| RQ-9 | Does the battle run while the table is closed? | No. It resumes from the last recorded tick. |
| RQ-10 | Can zombies hurt tier-1-era defenders or the general? | Defenders: not yet; shamblers avoid them. Generals: caught and put out of action for a while (RQ-14), never killed. |
| RQ-11 | Can defenders be posted on top of the hole? | No: nothing within 200 units of it, or two swordsmen would end the game. |
| RQ-12 | What do the long edges mean for fairness? | Nothing any more: all four HQs are 650 units from the hole, the long-edge seats being part-way along their edges. This holds however many seats are taken, so nobody moves when another player sits down. The bottom HQ is nearer the left one (309 units) than the right, and the top nearer the right. Six seats will need their own arrangement. |
| RQ-13 | "The general should be able to attack zombies, like a swordsman": does the general also run after them as a swordsman does? | No. The general has a swordsman's reach and blows but goes only where the player sends them, so an order is never overridden and the player always knows where a recruit will be posted. Shamblers do not run from a general; they come for them. |
| RQ-15 | Where does a ditch or wall run, and must the general stay to build it? | From the general towards a tapped point, up to a greatest length, because the general "starts" it and the controls are at the seat. The general is free to leave at once; the work builds itself at a fixed rate and has no effect until finished. |
| RQ-16 | Do walls stop the players' own troops? | No: generals and defenders pass through and arrows fly over, so a wall never traps its builder and the rule needed is only about zombies. |
| RQ-17 | "Walls and ditches ... on completion disappear if they would fully block the zombies' path": can a ditch block? And is the path checked again later? | A ditch never blocks, so only walls crumble. The check is made once, when a wall is finished; a headquarters raised later by a player joining behind standing walls is not checked. |
| RQ-18 | "Flamethrowers burn everything in a short cone": the players' own troops and works too? | No: every zombie in the cone, and nothing else. Generals and defenders walk through the flame unharmed, so a flamethrower can be posted beside others without a rule about who stands where. |
| RQ-19 | "Avoid places where zombies died": how near, for how long, and what if the place is in the way? | 50 units, for 600 ticks. A stalker goes round a death site that is in its way; it never crosses one, so a target inside the ring cannot be reached until the site is forgotten. Killing zombies at your own door therefore wards it against stalkers for a minute, which rewards defending close. Death sites are shown to the players from the first kill, whatever tier is on the field. |
| RQ-14 | How is a general caught, and for how long are they out? | A shambler that holds a general for 12 ticks carries them off; the general is out for 100 ticks (10 seconds) beside their HQ. While out they cannot be ordered and the seat cannot recruit. |
