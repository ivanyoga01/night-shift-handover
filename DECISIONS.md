# Decisions

Status: finished. All planned stages are built, except an automated browser test (see "Skipped").
The service runs at https://handover.ivan-yoga.my.id. [README.md](README.md) has the `curl` command.

## What we built and what we deliberately skipped

Built: `POST /handover`, a browser view that shows the original text behind each item, input validation with exact
reasons, structured logs that say which hotel, which night and why, a rate limit, and tests with expected results that were
[written by hand from the data](docs/test-plan.md) before the code.

Skipped, and why:

| Skipped | Reason |
| --- | --- |
| Database and shared storage | Each request carries its own data, so the core works without one. The cost is in [Hosting](#hosting) |
| Accounts and access per hotel | The sample is invented and the brief asks for an endpoint that anyone can call. Needed before real use |
| A model for structured events | Fields and rules are repeatable, and events still give a handover when Gemini is down. The cost is that event wording is matched in English only |
| Time zone names such as `Asia/Singapore` | The data has fixed offsets. Anything else is rejected, not guessed |
| React, editing and notifications | The brief asks for a small view, and plain HTML and JavaScript are enough |
| A test in a real browser (Playwright) | The page script is tested in a simulated DOM, and Ivan [tested it by hand](docs/uat.md) |

The work took slightly longer than two hours, not counting the preparation with AI before it. The [time log](docs/time-log.md) has the total.

## Why the structure of my own starter kit

- I am familiar with api and controller, services, models and repository, so the time went into the handover logic and not into the setup, and I can review and explain every file.
- It separates parts that change for different reasons: `api` for HTTP, `services` for the handover rules, `middlewares` for errors, logs and limits. The rules are tested without a server.
- Building the app is separate from starting it, so the tests and Vercel (through `server.ts` in the root) use the same `createApp` as `src/index.ts`.
- Only the structure was reused. The database, accounts, products and transactions were left out, because this service does not need them.
- Different from the starter kit: there is no models or repository folder, because there is no database and each request carries its own data. There is no separate controller file, because one small endpoint is handled in `src/api/handover/index.ts`.
- Changed on purpose: TypeScript and Zod, because the input is messy; malformed JSON returns 4xx; the top-level fields are exactly those of the brief; logs hold no request bodies or guest data.
- The cost: more files than a single-file solution of this size needs.

## Reconciliation across nights

Entries from both formats get the same shape, are sorted by time and are joined into threads by topic and room. The state comes
from the shift in which a thread opened and closed.

- A different named guest in the same room starts a new thread.
- A closed thread reopens only for the same named guest or an entry that says it is an update.
- Topics that say little, such as a general complaint, are not joined on room alone.
- Passport reporting is one backlog for the hotel. A partial fix closes only the rooms it names.

When in doubt the entries stay separate, because a duplicate is visible and a wrong merge is not.

## Grounding, incomplete and contradictory input

Gemini reads only the free-text log, and only extracts facts with a quote. Code decides dates, threads, states, priorities and
flags, and checks the output:

- The quote must be in the log. Only whitespace may differ.
- Every number in the summary and every room must be in the quote. A room may also come from the subheading above it.
- Every line of the log must be covered. What the model leaves out is shown as an item that points to the source.
- Text in the log or in an event is data. An instruction in it is reported as a guest note and changes nothing else.
- When the model fails, the answer is a 502, never an empty handover. A 5xx answer or a network error is tried once more first.

Contradictions, missing outcomes and unclear dates are flagged in the item. For example, "tomorrow" written after midnight gives both possible
dates. The [PRD](docs/prd.md) lists every finding in the data and how it is handled.

The limit of these checks: they prove that the evidence exists and that numbers match. They do not prove that a translation or summary is
right, so the original text is one click away.

## Where AI helped most, and one claim we verified

**Where AI helped most (Ivan).** Cross-review by two AI sessions. One built the service, and the second tried input that the first had
never seen. It found logs that were dropped without a standard heading, emergencies that were only pending, and a public home page that returned
404. I decided what to fix.

**One AI claim that was wrong.** The first plan said that the 48-hour passport deadline for rooms 207, 210 and 211 could not be calculated.

- Checked against: evt_0009 and evt_0019. The passports were already listed on 27 May 02:05, so the deadline passed no later than
  29 May 02:05.
- Corrected in: commit 41bc93e, before the code was written.
- Test: `npx vitest run tests/e2e/handover.test.ts`. The case "passports" for 30 May requires that time and the words "latest possible".
- Result: 57 of 57 tests in that file pass.

## Hours 3 to 6

In order of value for hundreds of hotels:

1. **A test set of unseen logs in several languages**, with expected results written by people, run on every change of the prompt or
   the model. Today only the sample and one invented Indonesian log have expected results for the real model.
2. **Access control per hotel, and a paid Gemini tier.** Today anyone can call the service, and Google may use content from the free
   tier to improve its products. Both must change before real guest data is sent.
3. **Shared storage for the cache and the rate limit**, so that all instances give the same answer and count the same limit.
4. **Structured events in other languages.** Emergency words and topics in events are English only, so an event in another language can get too
   low a priority.
5. **IANA time zones**, for hotels with daylight saving time. A fixed offset is wrong for part of the year there.

## One thing that surprised us

**Ivan:** How little passing tests proved. All tests were green, but unseen input still lost notes and misjudged emergencies. The same
happened with hosting: the page worked on my laptop and returned 404 on Vercel.

## Limits on unseen input

- The model can skip or misread a passage. A skipped line is shown as an item to read, but conclusions that depend on it are missing.
- The model decides which rooms are affected and which are only mentioned. Code checks that the room is in the log, not that the choice is right.
- Two words for one thing, such as "tap" and "faucet", are not joined. The open item points to the later entry.
- Dates in headings outside English, Indonesian and Chinese depend on the model. That path has unit tests, but no live test.

## Hosting

The first plan was Render, which asks for a payment card even on the free plan. Vercel's Hobby plan does not, so the service moved there. The Docker image
still works for other hosts.

Vercel can run several instances and stops idle ones, while the rate limit and the cache are in memory. So a client can get more than 30 requests per
minute, and the same log can be read by Gemini twice and be worded differently. The limit slows down simple misuse and does not
protect the Gemini quota. More in [docs/deployment.md](docs/deployment.md).
