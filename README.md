# Team Zombie Defence

A co-operative, real-time defence game for a **tabletop computer**: a large, flat, multi-touch screen with players seated on every side. Zombies climb out of a hole in the middle of the table; each player defends a headquarters on their edge with a general, defenders, ditches and walls.

Play the latest build: https://egirard.github.io/TeamZombieDefence/

## Documents

| Document | What it covers |
|---|---|
| [`docs/vision.md`](docs/vision.md) | What the game should feel like, and what it is not |
| [`docs/rules.md`](docs/rules.md) | The rules as implemented and as planned, with the open decisions |
| [`docs/zombies.md`](docs/zombies.md) | Every zombie, the waves and the upgrades as they are today, on one page |
| [`docs/implementation-plan.md`](docs/implementation-plan.md) | The slice sequence and scenario map |
| [`docs/open-questions.md`](docs/open-questions.md) | Readings taken where something was open |
| [`tests/e2e/README.md`](tests/e2e/README.md) | The scenarios that prove each slice, with screenshots |
| [`AGENTS.md`](AGENTS.md) | Instructions for coding agents |
| [`PROMPTS.md`](PROMPTS.md) | The prompts that produced this project |

The project is built from [TabletopTemplate](https://github.com/egirard/TabletopTemplate); the template's guideline documents (commit contract, E2E guidelines, tabletop UX, development environment and the rest) are in [`docs/`](docs/).

## Watching a battle play itself

A seat can be held by one of two AI players, careless or careful: hold a seat's join control down instead of tapping it. To see a whole battle with nobody at the table, open the table with `?ai=`:

- https://egirard.github.io/TeamZombieDefence/table/?ai=careful,careless,careful,careless (both AI players, seat by seat)
- https://egirard.github.io/TeamZombieDefence/table/?ai=careful and `?ai=careless` (one kind at every seat)

It starts a fresh game and the battle at once. Add `&seed=1234` for the same battle every time and `&waves=1` for a short one. On the dev server the same addresses begin `http://127.0.0.1:3000/table/`. See "AI players" in [`docs/rules.md`](docs/rules.md).

Several tabletops can play one battle: open `…/table/?lobby=new` on the first, and on the others scan the QR code in its corner, open the address it then shows (`?lobby=<code>`), or type the code on the first page. See "Tables that share a battle" in [`docs/rules.md`](docs/rules.md).

A [Gameroom](https://github.com/anicolao/gameroom) can launch the game for a group: the address for its catalogue is https://egirard.github.io/TeamZombieDefence/ and it takes Gameroom's `table`, `launch` and `name`. Every member lands in one game, kept in Firebase. It needs the Firebase project's configuration in `src/lib/repository/firebase-config.ts` and the rules in `firestore.rules` published; see "Firebase" in [`docs/state-and-persistence.md`](docs/state-and-persistence.md).

## Running it

```sh
direnv allow            # or prefix commands with: nix develop --command
bun install --frozen-lockfile
bunx playwright install --with-deps chromium
bun run dev             # http://127.0.0.1:3000
bun run verify:change   # everything the hooks and CI run
```
