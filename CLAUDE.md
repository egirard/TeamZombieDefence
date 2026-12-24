Read and follow `AGENTS.md`.

## Prompt logging (PROMPTS.md)

These rules replace the `PROMPTS.md` format described in `docs/ai-agent-workflow.md`.

Every prompt the user gives for this project is recorded in `PROMPTS.md`:

- Append the prompt **verbatim**, with no commentary, under the next numbered heading (`## N`).
- Record the prompt before starting the work, so it is not lost if the session is interrupted.
- When the work for that prompt concludes, append a terse outcome summary (1–2 lines) directly beneath it, flagged with inline code:
  `` `OUTCOME: ...` ``

### Prefix: `OTR: ` (off the record)

A prompt starting with `OTR: ` is a lightweight question. Answer it, but do **not** add it to `PROMPTS.md` and do **not** write an outcome summary.

### Prefix: `ASSIST:` (prompt improvement)

A prompt starting with `ASSIST:` is a prototype for a future prompt. Do **not** record it and do **not** act on it. Instead:

1. Review the proposed prompt against the problem space, the current code, and general software-development practice.
2. Offer one or more improved versions as numbered recommendations (1, 2, 3), each with the full rewritten prompt and a brief note on what it improves.
3. Ask the user to choose: 1, 2, 3, or none.
4. On a numbered choice, treat that improved prompt as a normal prompt: record it verbatim in `PROMPTS.md`, carry it out, and add the outcome summary. On "none", do nothing further and record nothing.
