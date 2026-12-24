# Team Zombie Defence

A co-operative, real-time defence game for a **tabletop computer**: a large, flat, multi-touch screen with players seated on every side. Zombies climb out of a hole in the middle of the table; each player defends a headquarters on their edge with a general, defenders, ditches and walls.

Play the latest build: https://egirard.github.io/TeamZombieDefence/

## Documents

| Document | What it covers |
|---|---|
| [`docs/vision.md`](docs/vision.md) | What the game should feel like, and what it is not |
| [`docs/rules.md`](docs/rules.md) | The rules as implemented and as planned, with the open decisions |
| [`docs/implementation-plan.md`](docs/implementation-plan.md) | The slice sequence and scenario map |
| [`docs/open-questions.md`](docs/open-questions.md) | Readings taken where something was open |
| [`tests/e2e/README.md`](tests/e2e/README.md) | The scenarios that prove each slice, with screenshots |
| [`AGENTS.md`](AGENTS.md) | Instructions for coding agents |
| [`PROMPTS.md`](PROMPTS.md) | The prompts that produced this project |

The project is built from [TabletopTemplate](https://github.com/egirard/TabletopTemplate); the template's guideline documents (commit contract, E2E guidelines, tabletop UX, development environment and the rest) are in [`docs/`](docs/).

## Running it

```sh
direnv allow            # or prefix commands with: nix develop --command
bun install --frozen-lockfile
bunx playwright install --with-deps chromium
bun run dev             # http://127.0.0.1:3000
bun run verify:change   # everything the hooks and CI run
```
