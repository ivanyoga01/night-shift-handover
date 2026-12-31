# Night-shift handover

A service for hotels. It turns the structured events and the free-text log of the night shift into a handover that a
morning manager can act on. Items to act on come first, and every item points to its original text.

- The page at `/` shows the handover for a chosen morning, for the sample hotel or for your own JSON.
- `POST /handover` takes the events, the log and a morning, and returns the handover.
- Matters that run over several nights are joined into one item, with their current state.
- Contradictions, missing facts and unclear dates are flagged, not guessed.
- Gemini only extracts facts from the free text. Code checks each fact against its quote and decides dates, states and
  priorities. See [DECISIONS.md](DECISIONS.md).

## Try it online

Open https://handover.ivan-yoga.my.id. If that address does not answer, use https://night-shift-handover-rose.vercel.app, which is the
same service.

To call the API for the morning of 30 May 2026, download the sample request and send it. These two lines work in Windows PowerShell and
the Windows command prompt:

```powershell
curl.exe -s -o handover-30-may.json https://raw.githubusercontent.com/ivanyoga01/night-shift-handover/main/examples/handover-30-may.json
```

```powershell
curl.exe -X POST https://handover.ivan-yoga.my.id/handover -H "Content-Type: application/json" --data-binary "@handover-30-may.json"
```

On macOS and Linux write `curl` instead of `curl.exe`. For the other morning, use `handover-29-may.json`.

## Run it

You need Node 22.

```sh
npm ci
cp .env.example .env
```

Put your own Gemini key and model name in `.env`, for example `gemini-3.5-flash-lite`. Then start the service:

```sh
npm run dev
```

Open http://localhost:3000, choose a morning and select
"Show handover".

Without a key:

- `npm run dev:fake` uses a fake model that only knows the sample log.
- Requests with an empty `proseText` never call the model.

With the service running, send the morning of 30 May from the folder of the repository:

```sh
curl -X POST http://localhost:3000/handover -H "Content-Type: application/json" --data-binary "@examples/handover-30-may.json"
```

In Windows PowerShell write `curl.exe`, because `curl` is another command there.

### With Docker

```sh
docker build -t night-shift-handover .
docker run --rm -p 3000:3000 --env-file .env night-shift-handover
```

### Environment variables

| Name | Default | Meaning |
| --- | --- | --- |
| `GEMINI_API_KEY` | none | Needed for requests with free text |
| `GEMINI_MODEL` | none | Needed for requests with free text |
| `MODEL_TIMEOUT_MS` | 30000 | How long to wait for the model |
| `PORT` | 3000 | Port to listen on |
| `LOG_LEVEL` | info | Winston log level |
| `RATE_LIMIT_WINDOW_MS` | 60000 | Length of the rate limit window |
| `RATE_LIMIT_MAX` | 30 | Requests per client in one window |
| `TRUST_PROXY_HOPS` | 0 | Number of proxies in front of the service |

## Test it

```sh
npm test
npm run typecheck
```

The tests use a fake model and never call Gemini. `npm run check:live` calls the real API once and compares both
sample mornings with the [expected results](docs/test-plan.md).

### Bruno

Open the folder [bruno](bruno) in Bruno 4 and choose the environment `Local`. The arrow beside a request opens its saved
examples, which are real responses.

| Folder | Works with |
| --- | --- |
| Public URL and local | The public URL and the normal local service |
| Local only | A local service that fails on purpose |

From the command line:

```sh
cd bruno
npx @usebruno/cli run public-url --env Local
```

The first run downloads the Bruno CLI, which can take a few minutes.

For the local-only requests, stop the normal service first, because they use the same port:

| Request | Start the service with | Run in `bruno` |
| --- | --- | --- |
| Model failure | `npm run start:fail` | `npx @usebruno/cli run local-only/model-failure.yml --env Local` |
| Rate limit | `npm run start:blocked` | `npx @usebruno/cli run local-only/rate-limit.yml --env Local` |

After a change in the responses, `npm run bruno:capture` records the examples again. It calls Gemini once.

### Special cases in the browser

Choose "My own JSON" on the page and paste one of these.

Empty feed, which gives a warning and not an all-clear:

```json
{"hotel":{"id":"demo","name":"Demo Hotel","timezone":"+08:00"},"events":[],"proseText":"","morningDate":"2026-05-30"}
```

HTML in the hotel data, which must appear as plain text:

```json
{"hotel":{"id":"demo","name":"Demo Hotel","timezone":"+08:00"},"events":[{"id":"html-1","timestamp":"2026-05-29T23:30:00+08:00","type":"note","room":"401","guest":null,"description":"<b>Tap</b> broken <script>alert(1)</script><img src=x onerror=alert(2)>","status":"pending"}],"proseText":"","morningDate":"2026-05-30"}
```

To see an error and then a successful retry, stop the service, run `npm run start:fail` and show the handover. Then
stop it, run `npm run dev` and select "Try again" on the open page.

## Errors

Every error has a `code`, a `message`, `retry` (`now`, `later` or `no`) and a `requestId`, which is also in the
`X-Request-Id` header and in the logs. For invalid input, `fields` names each field and the exact reason.

## Deployment

The service runs on Vercel, on the free Hobby plan, and every push to `main` is deployed. The Docker image still works for other hosts.

- `GET /health` answers without calling Gemini and does not count towards the rate limit.
- After a quiet time the first request is slower, because a new instance has to start. That adds a second or more.
- The rate limit and the cache are in memory, so each running instance has its own.
- [docs/deployment.md](docs/deployment.md) has the settings and explains how to check `TRUST_PROXY_HOPS`.

## Documents

- [AGENTS.md](AGENTS.md): instructions for AI agents, with the binding rules in [docs/rules.md](docs/rules.md).
- [DECISIONS.md](DECISIONS.md): choices, checks and limits.
- [docs/prd.md](docs/prd.md): requirements and rules found in the data.
- [docs/test-plan.md](docs/test-plan.md): expected results, written before the code.
- [docs/uat.md](docs/uat.md): acceptance test, done by a person.
- [docs/time-log.md](docs/time-log.md): when the work was done.
- [docs/walkthrough](docs/walkthrough): what was built and checked in each stage.
