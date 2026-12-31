# Stage 4: early deployment and browser view

## What was built

Deployment, prepared for Render before the browser view (moved to Vercel in [stage 5](stage-5.md)):

- `Dockerfile`: Node 22, separate stages for the build and for production dependencies, runs as the user `node`.
  `.dockerignore` lets in only what the image needs, so `.env`, tests and the fake model never reach the build.
- `src/server.ts`: listens on `0.0.0.0`. On SIGTERM it finishes running requests, for at most 25 seconds. A port that is in use
  is now reported as an error.
- `GET /health`: no model, no rate limit, no log line and no settings.
- The log line of each request counts the addresses in `X-Forwarded-For`, without the addresses. Render does not document
  the number of proxies, so it is measured. See [deployment.md](../deployment.md).

Browser view, in `public/`:

- Plain HTML, CSS and JavaScript. `act` items come first with a large action, `pending` items are compact, and `fyi` items are
  closed with their count. Priority is a heading and a layout, not only a colour. The state is a heading for its group.
- The page uses `action` from the response to split the text, so the action is not shown twice.
- Each item opens its notes and its original text with the ID.
- Sample data or own JSON, a morning, and states for loading, empty and error. An old handover is removed before a new
  request, so it cannot be read as the answer to a request that failed.
- Text enters the page only through `textContent`. A strict content security policy is the second barrier.

Validation errors, from Ivan's manual Bruno test: each error now gives the exact reason, such as a date that does not exist or a
missing offset, with an example of a correct value.

## Reading time

Counted on the page: headings, room, action and text of the `act` items for 30 May, with closed details. 238 words a minute is
the average for adults who read English silently (Brysbaert, 2019). It is a calculation, not a test with a person.

| Version | Words | Time |
| --- | --- | --- |
| First version of the page | 254 | 64 s |
| After removing repetition, live Gemini output | 237 | 60 s |

Removed: a visit date said twice, "no entry records the outcome" beside an action that says the same, "flag to finance" beside
"settle with finance", and long forms such as "night to 28 May", now "27–28 May". Sentences that only repeat are still in the notes.

## Problems found and fixed

- **A lost check-in.** In one live run the model skipped the check-in in room 210. The coverage check showed the line as an
  item to read, but the warning about the passport in 210 was gone. The prompt now says that a routine check-in is a fact.
- **Different output per run.** The request now has a fixed seed. The API makes a best effort to repeat its answer.

## How it was checked

| Command or step | Result |
| --- | --- |
| `npm run test:unit` | 114 passed |
| `npm run test:e2e` | 157 passed |
| `npm run typecheck` | No errors |
| Bruno CLI, `--exclude-tags local-fault`, fake model | 7 requests, 53 of 53 assertions |
| Docker: build, health, page, sample, a request, `docker stop` | All answered as expected, exit code 0 |
| `npm run check:live`, before the prompt change | Check-in 210 missing, "part" missing for 112, coffee machine `pending` |
| `npm run check:live`, three times after it | Both mornings match the tables each time |
| Browser, 375 pixels wide: form, 30 May, original text | No sideways scrolling, targets of at least 44 pixels |
| Browser, keyboard: open the handover and an original text | Works, with a visible focus |
| Browser: HTML and a script in an event | Shown as text, nothing ran |
| Browser: failing service, restored, then "Try again" | Error with request ID, then the handover without a reload |
| Browser on port 3000 with Gemini, both mornings | Both shown, 3.9 seconds for the first |

The three live runs share one seed, so they show that the output repeats, not that every log is read equally well.

Gemini calls: 5.

## What is unfinished

- The service is not deployed. `TRUST_PROXY_HOPS` must be measured after the first deployment.
- 60 seconds covers the `act` items only. Another log can give more or longer items.
- Not tested with a screen reader or on a real phone.
- The page is tested in a simulated DOM and by hand. A browser test with Playwright is stage 7.
