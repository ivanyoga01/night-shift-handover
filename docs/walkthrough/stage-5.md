# Stage 5: headings, Vercel and the Bruno collection

## What was built

Fixes from Ivan's review of the browser view:

- Each `act` heading makes sense alone: the rooms, the action and the object, for example "208: Get the room safe opened and find the
  guest". The rules work by topic, not by room.
- When a visit is due on the morning itself, the heading says so: "112: Confirm the aircon repair visit today".
- "(27–28 May)" could be read as the date of the event. It is now "reported overnight 27–28 May".
- An error gives its retry advice once. The API has it in the field `retry` and no longer repeats it in `message`.

Hosting: Render asks for a payment card, so the service moved to Vercel. See [deployment.md](../deployment.md) and
[DECISIONS.md](../../DECISIONS.md#hosting).

Bruno collection:

- 14 requests with 38 saved examples in two folders. "Public URL and local" works anywhere. "Local only" needs a start
  command, which is in the description of the folder, the request and the example.
- `npm run bruno:capture` starts its own services, sends every case and saves the real response. It stops when a status is not
  the expected one. `npm run bruno:capture -- timestamp` records only the matching requests.
- The two mornings come from the real Gemini model. The six local examples come from a fake model or a limit of 0, and their
  names say so.
- Two things in the examples differ from the raw traffic: JSON responses have line breaks added, and the request
  of more than 1 MB is shortened. Only `Content-Type`, `X-Request-Id` and, for 429, the rate limit headers are kept.

`tests/e2e/bruno-examples.test.ts` sends the saved requests again and compares the answers, so an old example fails the tests. For the
two mornings it compares the parts that code decides, because the model words its summaries freely. It does not repeat the 1 MB
request or the local-only examples; the normal API tests cover those errors.

## Problems found and fixed

- **Vercel build failed on types.** Vercel compiles with settings in a temporary folder and did not find the types for Node there. `tsconfig.json` now
  names the folder with the types. Without the local build this would have shown up in the first deployment.
- **Vercel ignored the function time.** `maxDuration` in `vercel.json` had no effect on the build output for Express. It is now in `server.ts`,
  and the build output shows 60 seconds.

## How it was checked

| Command or step | Result |
| --- | --- |
| `npm run test:unit` | 122 passed |
| `npm run test:e2e` | 195 passed |
| `npm run typecheck` | No errors |
| `npm run check:live` | Both mornings match the tables |
| Bruno CLI, folder `public-url`, fake model | 12 requests, 77 of 77 assertions |
| Bruno CLI, model failure with `start:fail` | 5 of 5 assertions |
| Bruno CLI, rate limit with `start:blocked` | 6 of 6 assertions |
| Bruno app 4.4.0, separate window with a copy of the collection | Every example opened; four checked by eye |
| `vercel build` in a Linux container, then the built function on its own | Health, sample files, empty feed, 400 and 404 as expected |
| Docker image and `npm start` | Health, page and sample data answer |

Gemini calls: 2, one for `check:live` and one for the examples.

## Not done or not checked

- Nothing is deployed. The CDN, the forwarded header and Gemini from Vercel can only be checked after the deployment.
- The `Production` environment has a placeholder URL until then.
- Reading time for the `act` items of 30 May is calculated at about 60 seconds (238 words), not measured with a person.

## After the review

Two fixes from Ivan's UAT, tests first:

- **One retry.** A 5xx answer or a network error from Gemini is tried once more after one second, within `MODEL_TIMEOUT_MS`. Checked
  with the real SDK against a local server: 503 and a dropped connection gave 2 requests, 429 and 403 gave 1.
- **Resolved tonight.** The page shows one line above the `act` items, such as "Resolved tonight: 215, leak". It uses the state
  `newly_resolved`. Priority, place and API response are unchanged, so the Bruno examples are too.

The waiting text on the page still mentioned a minute for the first request, which came from Render. It now says "a little longer".

Afterwards: 139 unit and 201 e2e tests passed, and the Bruno collection passed 88 of 88 assertions. No Gemini calls.

## After the deployment

The second AI session found that `/` answered with our JSON 404, while `/index.html` worked. The function is built as `index`, so on Vercel
it answers `/` itself, and it did not contain the page. My local check of the built function had not requested `/`.

- The cause was confirmed first: the local Vercel build gave the same 404.
- `includeFiles` in `vercel.json` now adds `public/index.html` to the function.
- A test starts the service with only the files that Vercel gives the function and requests `/`. It failed before the fix. The new Bruno
  request "Page" checks the live address. The collection now has 15 requests and 39 examples.

| Check | Result |
| --- | --- |
| Unit and e2e tests | 139 and 204 passed |
| `/` on both public URLs | 200, HTML, with the three security headers |
| Bruno folder "Public URL and local" against Production, once | 13 requests, 81 of 81 assertions, no 429 |
| The two `curl` lines from the README in Windows PowerShell | 200, morning of 30 May |
| Browser on the main URL, 29 May | 5 `act`, 5 `pending`, 3 `fyi` items and the line "Resolved tonight: 215, leak" |
