# Stage 1: correct handover for 29 and 30 May

## What was built

- `src/services/night-window.ts`: shift boundaries at 07:00 in the hotel's offset.
- `src/services/normalise-events.ts` and `normalise-prose.ts`: both formats become the same kind of entry.
  Prose is split by its dated headings, and later shifts are removed before the model is called.
- `src/services/threads.ts`: joins entries across nights and decides the state.
- `src/services/priority.ts` and `describe-thread.ts`: priority, proposed action, flags and evidence.
- `POST /handover` with a central error handler. The model is not called when there is no prose to read.
- A fake model client with facts written by hand from the prose log. It lives in `tests/support`, outside the build.
- Bruno requests for 29 May, 30 May and the empty feed, without saved examples yet.

Responses from the running service: [29 May](stage-1/2026-05-29.json) and [30 May](stage-1/2026-05-30.json).

## How it was checked

The tests were committed before the code. The first run had one failure in 72 tests: a compliance follow-up without the
word "passport" was not joined to its thread. The code was fixed and the test was not changed. No test disagreed with
the expected tables.

| Command | Result |
| --- | --- |
| `npm test` | 4 files, 72 tests passed |
| `npm run typecheck` | No errors |
| `npm run build` | No errors |
| `npm run start:fake`, then `curl` for both mornings | 200 for both |
| `npx @usebruno/cli run --env Local` in `bruno/` | 3 requests, 27 of 27 assertions passed (CLI 4.4.0) |

Both handovers were also read line by line against the source files.

Three rules were broken on purpose in temporary copies to see whether the tests notice: ignoring the cutoff failed 7
tests, never reopening a thread failed 5, and dropping the billing rule failed 2.

## What is unfinished

- The Gemini client, the tests for the grounding check and the coverage check are stage 2. `npm start` returns 502 for
  any request with prose until then.
- The two mornings prove the reconciliation, not the extraction: the facts in the fake client are perfect by design.
- Topics for structured events come from English keywords and the event type. An unknown wording becomes a separate item.
- Priority has no rule for urgency that a writer states in words, such as "chase this first thing". On 28 May the leak
  outside room 215 is therefore `pending`.
- Prose without a dated heading is left out with a warning.
- Some items are long, up to 668 characters. The response also has `action`, `rooms` and `flags` separately, so the
  browser view can show the action first.
- Basic validation exists, but only malformed JSON was tried by hand. Its tests, the logs and the rate limit are stage 3.
