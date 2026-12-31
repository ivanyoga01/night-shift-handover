# Decisions

Status: stages 1 to 5 are built. Empty sections are filled in when they become true.

## Before the timed work

Ivan discussed the stack, the project structure and the first prompt with AI before the timed work started.
That conversation also covered reading the brief. It is not included in [docs/time-log.md](docs/time-log.md).

## What we built and what we deliberately skipped

Built so far: `POST /handover` with night windows, reconciliation, priorities and flags, and Gemini for the free-text
log, input validation, structured logs and a rate limit. A browser view shows the
result. The service is prepared for Vercel, but nothing is deployed yet. The planned scope and the skipped items are in
[docs/prd.md](docs/prd.md).

## Reconciliation across nights

Entries from both formats get the same shape, are sorted by time and are joined into threads by topic and room.

- A different named guest in the same room starts a new thread.
- A closed thread reopens only for the same named guest or an entry that says it is an update.
- Topics that say little, such as a general complaint, are not joined on room alone.
- Passport reporting is one backlog for the hotel. A partial fix closes only the rooms it names.
- The state comes from the shift in which the thread opened and closed.

When in doubt the entries stay separate, because a duplicate is visible and a wrong merge is not.

## Grounding, incomplete and contradictory input

Item text is made of the recorded description, or the model's summary for prose, plus sentences that code writes from
the entries. Long quotations in events and the content of notes stay in the source and are not repeated.

The model only extracts facts. Code decides dates, threads, states, priorities and flags, and checks the output:

- The quote must be in the log. Only whitespace may differ.
- Every number in the summary and every room must be in the quote. A room may also come from the subheading above it.
- Every line of the log must be covered. What the model leaves out is shown as an item that points to the source.
- Output without a usable shape, a timeout or an API error returns 502, and the error says whether retrying helps.

At first the service never repeated a call, because each one can count against the daily quota. In Ivan's test Gemini answered 503
on a real request, and the user saw an error that was over a moment later. Now a 5xx answer or a network error is tried once more after
one second. A quota error, a rejected key, a timeout and invalid output are not, because a second call would not help or would
only cost more. Both attempts share `MODEL_TIMEOUT_MS`, and the log line of the request has `modelAttempts`.

The limit of these checks: they prove that the evidence exists and that numbers match. They do not prove that a
translation or summary is right, so the original text is always in `sources`.

Google's documentation says that content sent on the free tier may be used to improve Google products. That is
acceptable for this invented sample. Real guest data needs a paid tier. Requests are sent with `store: false`.

## Hosting

The first plan was Render with Docker. Render asks for a payment card even on the free plan, and Ivan has none, so the service
moved to Vercel's Hobby plan. The Docker image still works and keeps other hosts possible.

What this costs: Vercel can run several instances and stops idle ones, while the rate limit and the cache are in memory.

- A client can get more than 30 requests per minute when several instances answer. The limit slows down simple misuse. It is
  no protection of the Gemini quota.
- The same log can be read by Gemini again when another instance answers. The result can then be worded differently, and it
  uses quota.

A shared store would solve both. We left it out, because it adds a database to a service that needs none otherwise. It is
the first thing to add before real use.

## Review with a second AI session

Ivan uses a second AI session to review documents and results. After stage 1 it reran the tests and tried unseen input.
That showed three gaps, which the sample data does not reveal:

| Gap | Fixed in |
| --- | --- |
| Free-text logs were dropped unless the heading had one exact form | f3c7970 |
| A gas smell, a person stuck in a lift and water through a ceiling were only `pending` | 2683b0b |
| Problems stayed open after a later entry had resolved them in other words | dd57a68 |

The tests for all three were committed first, in 1e94f02.

## Where AI helped most, and one claim we verified

Where AI helped most: to be written by Ivan.

One AI claim that was wrong: the first planning documents said the 48-hour passport deadline for rooms 207, 210
and 211 could not be calculated. The second AI session found this error during Ivan's review of the plan, and Ivan passed it on.
The coding agent then checked it against evt_0009 and evt_0019 and agreed: the
passports were already listed on 27 May 02:05, so the deadline passed no later than 29 May 02:05. The documents were corrected in
commit 41bc93e, and the 30 May test in `tests/e2e/handover.test.ts` now requires that time and the words "latest possible".

## Hours 3 to 6

Not written yet.

## One thing that surprised us

To be written by Ivan.

## Limits on unseen input

- Emergency words, topics and subject matching for structured events are English only. Prose in other languages gets
  its topics and signals from the model.
- Two words for one thing, such as "tap" and "faucet", are not joined. The open item points to the later entry.
- Dates in headings outside English, Indonesian and Chinese depend on the model. That path has unit tests, but no live
  test yet.
- The model decides which rooms are affected and which are only mentioned. Code checks that an affected room is in the
  log, not that the choice is right. See [stage 3](docs/walkthrough/stage-3.md).
- The model can skip or misread a passage. A skipped line is shown as an item to read, but conclusions that depend on it
  are missing. See [stage 4](docs/walkthrough/stage-4.md).
- The rate limit and the cache of read logs are in memory, so on Vercel they count per instance. See [Hosting](#hosting).
