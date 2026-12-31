# Implementation stages

Budget: about 2 hours, including planning, Ivan's reviews and the UAT. Estimates are budgets, not measurements. Actual times go in
[time-log.md](time-log.md). A stage is done only when its tests pass and its walkthrough is written.

| Stage | Result | Budget |
| --- | --- | --- |
| 0 | Reading, planning, setup | 8 min, actual |
| - | Ivan's review of the planning | 10 min |
| 1 | Correct handover for 29 and 30 May with a fake model client | 30 min |
| 2 | Real extraction with Gemini and the grounding check | 20 min |
| 3 | Validation, failure handling, logging, rate limit | 15 min |
| 4 | Browser view | 10 min |
| 5 | Bruno examples from real responses | 7 min |
| 6 | Docker, deployment, final docs | 10 min |
| - | Ivan's UAT | 10 min |
| | **Total** | **120 min** |
| 7 | Playwright flow | 10 min, cut unless time is left |

To make room for the review and the UAT: stage 7 is cut, stage 4 loses all styling beyond a readable
layout, and stage 5 only saves the cases listed in the test plan. Reviews between stages use the time that
a stage leaves over; the time log shows the real total.

## Stage 1: correct handover for 29 and 30 May

Build: project setup, separate `app` and `index`, `api`, `services`, `middlewares`, `common`,
night window, reconciliation, priority, `POST /handover`, and a fake model client whose facts are
written by hand from the prose log.

- Unit: window and timezone, reconciliation, priority.
- API e2e: 29 May, 30 May, empty feed, prompt injection, events without prose while the model is down
  (200), prose while the model is down (502).
- Bruno: requests for 29 May, 30 May and empty feed, with assertions.
- Accept when: both mornings match the expected tables in [test-plan.md](test-plan.md).

## Stage 2: Gemini extraction and grounding

Build: model client interface, Gemini client with JSON Schema output and a timeout, quote check,
coverage check for log text that no fact covers, a small in-memory cache keyed by a hash of the
prose and model name, and `npm run check:live`.

- Unit: grounding check, including a quote that is not in the source; number and room check on
  translated text; coverage check.
- API e2e: a fact with an invented quote never reaches the response.
- Bruno: none new.
- Accept when: automated tests pass without network access, and a live check on both mornings is
  compared by hand with the expected tables.

## Stage 3: validation, failures, logging, rate limit

Build: Zod schemas, central error handler, request ID, structured logs, rate limit, and local-only
start commands for a failing model and a low limit.

Rate limit: 30 requests per minute per client IP. One Bruno run is about 7 requests and ten repeats of both
mornings are 20, so a reviewer can do both within a minute. The IP comes from the entry that the known
proxy adds, counted by `TRUST_PROXY_HOPS`; anything a client puts in front of it is ignored.

- Unit: input validation.
- API e2e: malformed JSON, invalid date, invalid timestamp, wrong field types, model failure, 413, 429,
  separate limits for two clients behind the proxy, no new limit for a forged forwarded header,
  and a test that captured logs contain no guest names or descriptions.
- Bruno: requests for each of these cases.
- Accept when: no failure returns 200, and no error body contains a stack trace or input text.

## Stage 4: browser view

Build: static HTML and JavaScript, date selection, items grouped by priority, evidence per item,
loading, error and retry. Text is inserted with `textContent` only.

- Unit: none.
- API e2e: HTML in source text is returned verbatim; the page is served with a content security policy.
- Bruno: none new.
- Accept when: both mornings are checked in a real browser, including failure and retry.

## Stage 5: Bruno examples

Build: a small script that calls the local service and writes the responses into the collection.
Examples are captured last, because a changed response would make them stale.

- API: `npx @usebruno/cli run` passes against the local service.
- Accept when: every case in the test plan has a real saved response.

## Stage 6: deployment and final docs

Build: Dockerfile, deployment, README with `curl`, DECISIONS.md, UAT handed to Ivan.

- Accept when: the public URL answers for 29 and 30 May, and the Bruno production environment passes
  for the cases that are safe to run there.

## Stage 7: Playwright flow

One flow: choose a morning, see items, open a source, see loading, error and retry.

## What to cut

Stage 7 is already cut. If more must go:

1. The capture script in stage 5. Save the examples from the Bruno app instead.
2. The in-memory cache in stage 2. This weakens R15, so DECISIONS.md must say so.

Never cut: correct output for both mornings, the grounding check, 4xx handling, model failure handling.
