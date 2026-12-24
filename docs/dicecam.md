# Physical Dice: Integrating the Dicecam

A tabletop game can be played with real dice: a camera over a tray, and the game reads the faces. The analysis is **WebCamTool's dicecam engine** (github.com/egirard/WebCamTool, `docs/dicecam-engine.md` there), published with that site as module workers that any page can load from `https://egirard.github.io/WebCamTool/dicecam/engine.js`. This chapter is how a project built from this template takes it in, as DiscoveryNile did in October 2026 (its `docs/dicecam.md`, `src/lib/features/dice/`, scenario 037), and what it learned on the way.

The short version: **the game must be able to wait for a roll**, the table owns the camera and the picture, the engine owns the analysis, and the table, not the engine, decides what a throw is.

## 1. The game waits for dice

The reducer rolls with a seeded PRNG ([state-and-persistence.md](state-and-persistence.md)). With physical dice on, the generator stops and the roll comes from the player, so the reducer needs a way to **stop at a roll and resume**:

- An event `dice/physical { on }` sets `rng.physical`. From then on every rule that rolls asks for its dice through the PRNG as before, but the PRNG, finding nothing scripted for the stream, throws `DiceNeeded { seat, count, what, hint }` instead of generating.
- `reduceOne` catches it and **holds the event**: `state.awaiting = { seat, count, prompt, rolled, event }`. Every other event is refused with a diagnostic until the roll is in; the table shows the ask.
- `dice/rolled { seat, values }` appends the values to the stream's script and applies the held event again from the same state. Its earlier throws are read back in order (a step through a blank hex may roll a lost check, a terrain direction, a water check and the natives, one after the other), so the event either completes or stops at its next roll. The dice an event used are dropped from the script once it completes.
- Every roll site passes an **ask** in the rules' own words (`{ what: 'to see if you are lost', hint: "2+ means you're okay" }`), so the prompt reads "Roll a D6 to see if you are lost; 2+ means you're okay". Several dice for one rule are asked as one throw ("Roll 4 D6 for first player").
- Because the values are events, the log **replays** the game exactly, physical or not, and a scenario pins them with `?dice=` scripts the same way it pins generated ones.

Keep the PRNG in **named streams per rule** (`main`, `hunting`, `natives`, …) from the start. A rule added later then consumes its own stream, and the dice of every earlier scenario stay where they were. DiscoveryNile learned this at slice 014 and paid for it with regenerated baselines.

## 2. The table asks

At the rolling seat's edge, facing the player: the prompt, the throws already made for the same action, what the dicecam sees (one status line), and **six faces to tap** for a table without a camera or a reading the camera misses (several dice are tapped in order; a "✕" starts over). A scrim holds the rest of the table still, which is also what the reducer says.

The status line is the whole of the player's feedback. Keep it neutral: "Watching the dicecam for one die", "4 dice seen, reading the faces…", "Waiting for a D6 roll". A line that scolds ("the last throw still lies in the tray: pick the dice up") irritates; the player knows what is in the tray.

## 3. The table owns the camera and the picture

The engine runs in a worker and never touches the DOM. The table:

- asks for the camera itself (`getUserMedia` on its own origin, so the permission is the table's; 1280×720 is plenty), streams it into an **off-DOM `<video>`**, and draws each frame on a **canvas**, letterboxed;
- draws the engine's last reading over the picture in the frame's own pixels, scaled as the frame is: the tray's floor, each die's outline, box, top face, pips, a confidence bar and the value, the value in a warning colour for a die lying askew (the Yahtzee page in WebCamTool is the model);
- posts **one frame at a time** as a transferred `ImageBitmap`, from `requestVideoFrameCallback`, and the next only after the engine's `tick` for the last, so frames never queue up behind an analysis and the rate adapts to the machine;
- keeps the component **mounted for the whole game** and moves it with CSS only (parked in a corner, brought to the middle of the board and turned toward the roller while a roll is asked): remounting restarts the camera and the engine's calibration;
- shows a short note in the dock for every camera state (`starting`, `loading`, `permission-denied`, `no-camera`, `camera-in-use`, `unsupported`, `reconnecting`, `error`, `no-engine`), falls back to the faces, and retries a lost camera a few times.

## 4. Loading the engine from another origin

A worker script must be same-origin with the page that creates it, so the table starts the engine through a **blob module that imports the hosted file**; GitHub Pages serves it with `Access-Control-Allow-Origin: *`, which that import needs:

```js
const boot = new Blob([`import ${JSON.stringify(url)};`], { type: 'text/javascript' });
const engine = new Worker(URL.createObjectURL(boot), { type: 'module' });
```

The engine's `import.meta.url` is still the hosted file's, so its detector worker, chunks and model resolve beside it; nothing else is configured. The URL is `VITE_DICECAM_URL`: the hosted engine for the deployed table and the dev server, a stub for E2E (below), unset for a table without a camera (only the faces are offered).

The protocol is small (version 2): to the engine `frame` and `reset`; from it `ready`, `tick` (motion state, permission for the next frame), `roi` (the tray), `rolling`, `removed`, `settled` (a reading: the dice left to right with their geometry) and `error`. Read a `settled` reading as: the dice, each with `value`, `confidence`, `askew`, `normalizedPosition` (0–1 of the frame) and the outlines to draw.

## 5. The table decides what a throw is

This is the part that took three prompts to get right. The engine's `rollId` names what its **motion detector** believes: a new id when it saw the dice move. That is not the same as a throw:

- a hand reaching into the tray between players renews the id for dice that never moved, and a table that trusts the id reads the previous player's dice as the new roll;
- a single die tossed in from outside the picture can settle without the detector noticing, and a table that trusts the id throws the real roll away as the previous one.

So judge **by what lies in the tray**, never by the id:

1. A reading counts only when it shows exactly the number of dice asked for, every die read with confidence 0.7 or better and none askew; **two consecutive readings that agree** send the throw as `dice/rolled`. One reading can misread a face.
2. When an ask opens, the table takes two **lies** as "not the throw": the throw last taken (whoever threw it) and the tray as the engine last read it (dice left from before, or a tapped answer's leftovers). A reading that matches either, every die with the same face within about a die's width (0.06 of the frame) of where it lay, is ignored; the status line waits for a roll. Anything else is a throw.
3. At the start of the run, before any reading is known, the engine's **first reading is the tray as found**, unless the engine reported `rolling` first.
4. The id decides only for a die whose place is unknown.

Log every reading the table judges (the id, each face and place, the verdict) to the console and to the diagnostics capture ([diagnostics.md](diagnostics.md)); the next bug report about "it ignored my roll" is answered from those lines.

## 6. Scenarios without a real camera

- **The camera:** Playwright launches Chromium with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream --use-file-for-fake-video-capture=<path>.y4m` and `permissions: ['camera']`, so every scenario has a camera playing a still synthetic tray (DiscoveryNile's is 640×360, four blank dice in a row, generated by a script). Two traps: the path must be **absolute and contain no `..`**, or Chromium offers no device at all (`NotFoundError`); the y4m header's frame rate needs a fraction (`F30:1`).
- **The engine:** `build:e2e` sets `VITE_DICECAM_URL` to a **stand-in worker** in `static/` that answers every frame with a settled `tick` and repeats to the page whatever the scenario posts on a `BroadcastChannel`. The scenario speaks the engine's protocol (`dicecamSays(page, settled('throw-1', [6, 6, 6, 6]))`), with geometry that matches the synthetic tray, so the overlay is drawn where the dice are and pixel checks on the canvas mean something. Sample the canvas in **frame coordinates** (the frame is letterboxed and scaled by the device pixel ratio).
- **What is never tested:** the real analysis. Smoke it by hand against the hosted engine (a page that loads it cross-origin and feeds it a pipped synthetic tray) when the engine changes.

## 7. Slicing it

| Scenario step | Lands |
|---|---|
| physical dice switched on, the dicecam appears | `dice/physical`, the dock with the camera, the status notes |
| the game stands at the roll for first player and asks | `DiceNeeded`, `state.awaiting`, the ask at the edge, the faces |
| a tapped face answers | `dice/rolled`, the held event applied again |
| the engine reads the tray, twice | the engine worker, the overlay, two agreeing readings |
| the tray as it lies is not the throw | the lie memory, the status line |
| a reload replays the game | nothing new: the proof that the values are events |

Each step is player-visible and each is one commit's proof, as the [commit contract](commit-contract.md) asks.
