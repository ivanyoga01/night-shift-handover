# Stage 3: affected rooms, shorter text, validation, failures, logging, rate limit

## What was built

Before stage 3, from the review of stage 2:

- The model returns affected rooms and mentioned rooms separately. Only affected rooms open, join or close a thread.
  A mentioned room is used for one thing: when a problem has no affected room, it can point to a later entry that may
  have resolved it. That problem stays open.
- `src/services/item-text.ts`: item text of at most 250 characters, in the order room and matter, action, key fact,
  uncertainty. Whole sentences only. The rest is in `flags`, and the original is in `sources`.

Stage 3:

- `src/api/handover/schema.ts`: own messages that name the field and never repeat the submitted value.
- `src/services/model-failure.ts`: a safe error for each kind of model failure.
- `src/middlewares/request-context.ts`: a new request ID for each request, in `X-Request-Id` and in every error body.
  The caller's own `X-Request-Id` is ignored.
- `src/common/trace.ts`: the counts, durations and reject reasons that the logs hold.
- `src/middlewares/rate-limit.ts` and `src/config.ts`: 30 requests per minute per client. A wrong setting stops the
  service at the start and names the variable, not its value.
- `npm run start:fail` and `npm run start:blocked` for local use. The build does not include them.

### Errors

`{ "error": { "code", "message", "retry", "fields"?, "requestId" } }`, where `retry` is `now`, `later` or `no`.

| Case | Status | Code | Retry |
| --- | --- | --- | --- |
| Malformed JSON | 400 | MALFORMED_JSON | no |
| Missing or wrong field | 400 | INVALID_REQUEST | no |
| Body over 1 MB | 413 | BODY_TOO_LARGE | no |
| Too many requests | 429 | RATE_LIMITED | later |
| Model timeout | 502 | MODEL_TIMEOUT | now |
| Model or network error | 502 | MODEL_UNAVAILABLE | now |
| Model quota used up | 502 | MODEL_QUOTA | later |
| Model output not usable | 502 | MODEL_INVALID_OUTPUT | now |
| Key or model name rejected or missing | 502 | MODEL_MISCONFIGURED | no |
| Error in the service itself | 500 | INTERNAL_ERROR | now |

## Problems found and fixed

- **Slow input.** One text of 200,000 characters kept the service busy for up to 15 seconds, because some patterns had
  gaps without a limit. The gaps are now at most 200 characters, and a test sends eight such texts.
- **A log test that proved too little.** Logging the raw error message did not fail the privacy test. A body for which
  the JSON parser repeats the input was added, and now it does.
- **Leak near 215.** In the first live run the model called 215 a mentioned room, so the leak stayed open beside its own
  fix. The prompt now says that a room that gives the place of a corridor problem is affected.

## Changes to existing tests

The new text rule moved details from `text` to `flags`. Checks that read only `text` now read both, and new checks
require the deadline, contradiction, unclear date and key fact in the text itself. The checks on rejected
statements read the new list of objects instead of a list of reasons. No check was removed.

## How it was checked

| Command | Result |
| --- | --- |
| `npx vitest run tests/unit` | 112 passed |
| `npx vitest run tests/e2e` | 112 passed |
| `npm run typecheck`, `npm run build` | No errors |
| Trust every forwarded header, in a temporary copy | 2 tests fail, as they should |
| Log the raw error message, in a temporary copy | 1 test fails, as it should |
| Treat mentioned rooms as affected, in a temporary copy | 3 tests fail, as they should |
| `npm run check:live`, first run | Room 112 is right. The leak is a separate open item, and "part" is missing for 112 |
| `npm run check:live`, second run | Both mornings match the tables, with rooms and text length |
| Bruno CLI, `--exclude-tags local-fault`, fake model | 7 requests, 50 of 50 assertions |
| Bruno CLI, `model-failure.yml` with `start:fail` | 5 of 5 assertions |
| Bruno CLI, `rate-limit.yml` with `start:blocked` | 6 of 6 assertions |

Gemini calls: 2.

## What is unfinished

- **Reading time.** Every item is within 250 characters, but the 30 May handover still has 589 words, of which 263 are in
  the seven `act` items. At about 240 words a minute the `act` items take about 65 seconds and the whole page about two and
  a half minutes. The browser view has to help here, for example by showing `fyi` items collapsed.
- The live result for room 112 was checked in one run with the final prompt. Wording and room choice can differ between calls.
- The rate limit counts in memory, for one instance. A restart clears it.
- Saved Bruno examples are stage 5.
