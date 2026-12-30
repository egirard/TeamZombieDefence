# The zombies as they are

A listing of every zombie in the game today, for deciding how to improve them. It tells what is implemented; the full rules, with the reasons, are in [rules.md](rules.md), and the numbers are `TIERS` in `src/lib/features/zombies/sim.ts`. The upgrades the table can buy are listed at the end, since the two are to grow together.

Distances are in field units (the field is 1600 by 900) and times in ticks (10 ticks to the second).

## At a glance

| Tier | Zombie | Comes with | Speed | Health | Notices at | Runs from a fighter within | Bounty | What sets it apart |
|---|---|---|---|---|---|---|---|---|
| 1 | Shambler | level 1 | 1.2 | 2 | 90 | 60 | 2 | Nothing: the plain zombie |
| 2 | Runner | battles by tiers only | 1.5 | 2 | 140 | 93 | 3 | Faster, sees further |
| 3 | Stalker | level 3 | 1.6 | 2 | 160 | 107 | 4 | Fastest, sees furthest; keeps 50 units from death sites |
| 4 | Brute | level 5 | 1.3 | 10 | 140 | never | 6 | Big; goes for fighters instead of running |
| 5 | Digger | a level played again for a ditch | 1.3 | 2 | 140 | 93 | 4 | Fills ditches in; cannot be caught in a pit |
| 6 | Breaker | a level played again for a wall, second | 1.3 | 2 | 140 | 93 | 4 | Breaks walls down |
| 7 | Ladder zombie | a level played again for a wall, first | 1.3 | 2 | 140 | 93 | 4 | Holds a ladder over a wall for the others |

Every zombie strikes for **1 damage every 20 ticks**, whatever it strikes: no tier hits harder or faster than another. Every zombie but the brute has a body 12 units in radius; the brute's is 16.

## What every zombie does

These hold for all seven tiers unless a tier says otherwise.

- **Wanders, then gets hungry.** It leaves the hole on a random heading and walks it for 40 to 120 ticks, then turns up to 60 degrees to either side of it and walks on, and so on; at the edge of the field, a wall or (a stalker) a death site it stops and sets off in any direction. After 300 ticks out of the hole it is hungry: with nothing in sight it marches on the nearest headquarters.
- **Acts only on what it notices.** Inside its notice range, in this order:
  1. a **fighter** (trooper, sentry, net-thrower, flamethrower): by itself it runs from one within two thirds of its notice range and keeps running until he is out of sight;
  2. a **target**: the nearest of a headquarters, a general, a builder (ditch digger, wall builder) and an archer. It attacks a headquarters, carries a general off after holding him 12 ticks, and strikes a builder or an archer.
- **Goes with its pack.** Three or more zombies, each within 80 units of another, are a pack, however long the chain. None of it is afraid, and when one of them notices a fighter the whole pack goes for him and strikes him.
- **Is caught by a pit.** One that walks into a ditch cannot get out by itself. It wanders the length of the pit and strikes nobody, until a zombie that fell in before it is within reach to climb out over. Sentries and troopers strike it from the lip.
- **Is stopped by a wall** and finds its way round the end, or over a ladder.
- **Is held by a net** where it stands until the net gives, and is no company to a pack meanwhile.
- **Leaves a death site** where it is struck down, remembered for 600 ticks. Only stalkers heed it.
- **Pays its bounty** to every seat's purse when it is struck down.

## Each zombie

### Tier 1: shambler

Slow (1.2), short-sighted (90), 2 health, bounty 2. It has no ability of its own: everything above and nothing more. Levels 1, 2 and 8 are all shamblers; they are half of level 4 and a third of level 5. Green.

### Tier 2: runner

A shambler that moves at 1.5 and notices at 140. Bounty 3. It sees a headquarters or a general from further off, and by itself starts running from a fighter sooner (93 units). Yellow with a pale rim.

### Tier 3: stalker

A shambler that moves at 1.6 and notices at 160, the fastest and the sharpest. Bounty 4. It will not step within 50 units of a death site: it goes round one, and stands still rather than squeeze between two or between one and a wall. So ground where zombies have just died is closed to it for a minute. Violet with a dark rim.

### Tier 4: brute

Big and hard to bring down: 10 health, radius 16, speed 1.3, notices at 140. Bounty 6. It is never afraid. A fighter in sight comes before anything else: it walks up to him and strikes him, 1 damage every 20 ticks. A trooper or a net-thrower falls to two blows, a flamethrower to three, a sentry to four. With no fighter in sight it goes for a headquarters, a general, a builder or an archer like any zombie. Rust-red with a heavy black rim.

### Tier 5: digger

A shambler at speed 1.3 that notices at 140. Bounty 4. A ditch in sight comes before any other target: it walks into it and throws in a spadeful every 20 ticks; three fill a stretch, which is then gone and frees any zombie caught in it. It is the one zombie a pit does not catch. It runs from fighters like the lower tiers. Earth-brown with a pale rim.

### Tier 6: breaker

A shambler at speed 1.3 that notices at 140. Bounty 4. A standing wall in sight comes before any other target: it stops 20 units from it and lands a blow every 20 ticks; five bring a stretch down. It runs from fighters like the lower tiers. Stone-grey with a white rim.

### Tier 7: ladder zombie

A shambler at speed 1.3 that notices at 140. Bounty 4. A standing wall in sight comes before any other target: it stops at it and holds a ladder over it, doing the wall no harm. Any zombie the wall stops within reach of the ladder climbs over, from either side, and zombies marching on a headquarters count the ladder as a way. The ladder is down the moment its zombie is struck down, netted or runs. Dark teal.

## How they arrive

Nine levels, a wave each, with a lull of 200 ticks between. For one seat (a larger table gets half as many again for each further seat, as much faster):

| Level | Zombies | One every | Made of, in repeating order |
|---|---|---|---|
| 1 | 10 | 40 ticks | shambler |
| 2 | 20 | 20 ticks | shambler (the first level at twice the rate) |
| 3 | 18 | 26 ticks | stalker |
| 4 | 22 | 20 ticks | shambler, stalker |
| 5 | 26 | 14 ticks | shambler, stalker, brute |
| 6 | 30 | 12 ticks | stalker, brute |
| 7 | 34 | 10 ticks | brute |
| 8 | 30 | 13 ticks | shambler (three times the first level) |
| 9 | 102 | 3 ticks | brute (three times the seventh) |

**Levels played again.** Ladder zombies, breakers and diggers are in no level. When one of the first seven levels is over and a wall is on the field, that level is played again with ladder zombies as every fourth zombie, and then again with breakers; when a ditch is on the field, again with diggers. Each comes once in a battle and makes it a wave longer, so a battle is 9 to 12 waves.

The battle is won when the last wave is cleared. Runners come in no level: only in a battle by tiers (`?programme=tiers`), the seven waves of 10 to 34 zombies that each brought one new tier, as battles were before the levels (see rules.md, Emerging).

## What stands out

Observations on the set as it is, as a starting point:

- **Only the brute is tough.** Six of the seven tiers have 2 health and fall to two blows or two arrows. Difficulty comes from numbers and pace, not from any zombie being harder to kill.
- **No zombie hits harder.** All strike for 1 every 20 ticks. A headquarters, a sentry or an archer is worn down at the same rate by a shambler as by a brute.
- **Tiers 5 to 7 are one zombie with three jobs.** Digger, breaker and ladder zombie share every number and differ only in the work they go for. A table that builds no ditches or walls never meets them.
- **Nothing strikes from a distance**, and nothing answers archers, net-throwers or flamethrowers in particular.
- **A tier is the same zombie in every level.** A shambler in level 8 is the shambler of level 1: there are no upgraded versions of a kind yet.
- **The end is numbers.** The last two levels are three times the shamblers and three times the brutes; there is no final zombie.

## The upgrades as they are

The table learns five kinds of defender after the two it starts with, and can then buy these improvements, each once, for every seat:

| Kind | Learned from | Improvement | Changes | Costs |
|---|---|---|---|---|
| Trooper | the start | none | | |
| Sentry | the start | Armour | health 4 to 7 | 25 |
| | | Stamina | blows 24 to 40 | 25 |
| | | Sharp blades | damage 1 to 2 a blow | 35 |
| Archer | wave 2, 30 coins | Practice | an arrow every 4.5 s to every 3 s | 25 |
| | | Longbows | range 180 to 240 | 30 |
| | | Mastery | an arrow every 4.5 s to every 1.5 s | 40 |
| Ditch digger | wave 3, 30 coins | Deep ditches | zombies in a ditch at 0.25 of their speed, not 0.4 | 25 |
| | | Lined banks | spadefuls to fill a stretch 3 to 6 | 25 |
| Wall builder | wave 4, 45 coins | Thick walls | blows to break a stretch 5 to 10 | 30 |
| | | Long walls | stretches 12 to 18 | 30 |
| Net-thrower | wave 5, 45 coins | More nets | nets 8 to 14 | 25 |
| | | Heavy nets | a net holds 6 s to 10 s | 30 |
| Flamethrower | wave 6, 75 coins | Bigger tank | bursts 30 to 50 | 35 |
| | | Longer flame | range 110 to 150 | 35 |

Fourteen improvements in all. Each is a single step: none has a second level, none needs another first, and the trooper, the general and the headquarters have none.
