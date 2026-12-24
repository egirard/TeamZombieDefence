# Open questions

Readings taken where a prompt, a template rule or a design was open (see [ai-agent-workflow.md](ai-agent-workflow.md)). Questions about the game's rules are in [rules.md](rules.md) as `RQ-n`.

| # | Question | Reading taken | Where |
|---|---|---|---|
| G-1 | The template ships phones, QR codes and a relay; this game has no hidden information. | Removed the hand route, the relay and scenario 002 rather than carry unused infrastructure. The template's guideline documents about them stay in `docs/` as reference. | slice 001 |
| G-2 | The template asks for `PROMPTS.md` entries with a date and `Outcome:`; this project's prompt rules predate it. | The project's own rules in `CLAUDE.md` win, as the prompt asked: verbatim prompt, then an inline-code `OUTCOME:` line. | `CLAUDE.md` |
| G-3 | The template is turn-based; how does a real-time game fit an event stream? | Events carry a tick; the reducer runs a seeded fixed-tick simulation up to that tick before applying the event. `time/advanced` events record the clock between commands. | `docs/rules.md`, slice 003 |
| G-4 | Scenarios may not wait on the wall clock. | `?clock=manual` (dev and E2E builds only) stops the table's clock; `window.__TABLETOP__.advance(n)` appends a `time/advanced` event n ticks on. | slice 003 |
| G-5 | Branches and pull requests per slice, or commits on `main`? | Commits straight to `main`, one per slice, for this first unattended run on a new repository. | — |
| G-6 | The field is 16:9; what about other screen shapes? | The field is letterboxed. Seat rails are placed against the screen edges, so on a non-16:9 screen an HQ is not exactly in front of its rail. Left for the responsive slice. | slice 002 |
| G-8 | Playwright's `maxDiffPixels: 0` still lets each pixel differ by a colour threshold, 0.2 by default. On this dark palette that hid the hole appearing in scenario 001 (a difference of about 0.15). A threshold of 0 was tried and was unstable: where two translucent guard circles overlap, antialiasing varied by up to 14 grey levels (about 0.06) between runs of one build. | `threshold: 0.1` in `playwright.config.ts`: every pixel must match within that, which sees the hole and ignores the antialiasing noise. New art should stay well above 0.1 against what it is drawn on. | slices 002, 007 |
| G-9 | Should units glide between ticks when a scenario is stepping the clock? | No: the 100 ms glide is applied only while the table's own clock runs; with `clock=manual` units are drawn exactly where the simulation has them. | slice 007 |
| G-10 | CI drew the price on the recruit control differently from the development machine. | A `<button>` does not inherit the page font, so the price was in a system font. Buttons now use the bundled font (`font: inherit`); any new control with text must too. | slice 007 |
| G-7 | Replaying the whole stream on every event would re-simulate the battle from tick 0 each time. | The store uses an incremental reducer (`createReducer`) that applies only events added to the end; a reload still replays everything once. | `src/lib/game/reduce.ts`, slice 003 |
