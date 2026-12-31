# Benchmarks

One JSON file per measurement run, named `<YYYY-MM>-<label>.json`, written by
`pnpm bench -- --target <fake|live> --label <label>`. A second run of the same month and
label **refuses to overwrite** and asks for a different label: a baseline that can be
replaced silently is not a baseline.

## What belongs here

- **Real measurements only.** A run against `--target fake` measures the harness, not a
  model: the fake provider answers from a fixed script in microseconds. Smoke runs prove
  the bench works and are then deleted, not committed.
- `2026-12-baseline.json` — the §2.3 baseline (planner/visual TTFT, tokens per picture,
  the Hindi/English token ratio per tier). **Not yet taken:** it needs paid calls, which
  are the owner's decision.

## What must never reach a file here

This repository is public. A baseline carries timings, counts and outcome codes — never a
key, a prompt, a topic, narration, or anything a student typed. `scripts/bench/selfcheck.mjs`
asserts the row shape on every CI run.

## Reading a file

- `server[]` is the primary source: the API's own per-lesson `lesson timing` log line.
- `client` holds the median SSE arrival times measured by the bench process. It includes
  network and SSE flush and excludes every server-internal phase, so the two sets of
  numbers will not agree and are not meant to.
- `modelCalls` counts **logical** calls, not billable requests; add `retries` for the
  number of round trips.
- `haltReason` is non-null when the run stopped early — two failed lessons in a row stop
  it, so a broken build cannot burn the budget.
