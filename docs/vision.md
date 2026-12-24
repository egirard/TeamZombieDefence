# Vision

## North star

Team Zombie Defence is a co-operative, real-time defence game played around a tabletop computer. A hole in the middle of the table lets zombies out; every player has a headquarters on the edge in front of them and a general who walks the field deciding where to dig, build and post defenders. It should feel like a crowd leaning over one sand table: everyone can see the same horde, everyone's hands are on the table at once, and the team wins or loses together.

## Experience principles

### The table is the board

The shared screen *is* the battlefield. The hole, the horde, the works and the defenders are all on it, drawn so every seat can read them. Controls sit at each player's own headquarters on their edge and never cover the field.

### Every seat is a first-class player

Players sit on any side of the table. Each headquarters, its controls and its numbers face their own seat; the field itself is iconographic and reads from every direction. No seat is "the top of the screen". See [tabletop-ux.md](tabletop-ux.md).

### Everyone plays at once

There are no turns. Several players touch the table at the same moment, so every action is a tap that stands on its own, staging is per player, and one player's half-finished action never blocks another's.

### Icons before words

The interface communicates through iconography, layout, colour and motion. Text is a last resort and, when used (a count of coins), faces the player it is for.

### Legal choices explain themselves

A control that cannot be used right now is visibly dimmed and shows what is missing (coins, a place to stand). The interface never recommends a move.

### Replay is part of the product

The battle is a seeded, deterministic simulation that advances in fixed ticks. Player commands are events stamped with the tick they happened on; the simulation between them is derived, never stored. Reloading the table reconstructs exactly the same battle. See [state-and-persistence.md](state-and-persistence.md) and [rules.md](rules.md).

## Modes

| Mode | Where the game lives | Who writes events | Typical use |
|---|---|---|---|
| Local table | This browser's local storage | The table only | The only mode: everything is public and everyone is at the table |

The game has no hidden information, so there are no phones, no relay and no networked play.

## Intended audience

Two to four friends or family members around a 27" or 55" table, age eight and up, for a ten-to-twenty-minute battle. One player can also play alone.

## Product values

- **Determinism:** randomness is seeded and versioned; time moves only in ticks; a battle replays identically from its events.
- **Clarity:** the horde, the defences and every headquarters' health are understandable from any seat without reading.
- **Touchability:** every action is a tap with a generous target, safe under several simultaneous touches.
- **Recoverability:** a reload or a browser restart resumes the same battle.
- **Reviewability:** each feature is delivered as a small vertical slice with a real browser journey and visual evidence.
- **Originality:** the rules and the art are this project's own.

## Measures of success

- A new player can take a seat and work out which headquarters and which general are theirs in under ten seconds.
- Four players can act at the same moment without any of them losing an action.
- Reloading the table in the middle of a battle reconstructs the same battle from immutable history.
- All core flows fit without scrolling at 27" and 55" table sizes.
- Every rule of the simulation has deterministic unit coverage.

## Not the goal

- Competitive or player-versus-player modes.
- Phones as controllers, networked or remote play, accounts, matchmaking, chat.
- AI team-mates.
- A campaign, unlocks or saved progression between battles.
- Native apps.
