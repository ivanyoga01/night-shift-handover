# Deployment on Vercel

Checked on 2026-12-31 with the Vercel documentation and Vercel CLI 69.12.0.

| | |
| --- | --- |
| Main URL | https://handover.ivan-yoga.my.id |
| Backup, the same service | https://night-shift-handover-rose.vercel.app |
| Deployed from | Every push to `main` |

## Project settings

| Setting | Value |
| --- | --- |
| Git repository | `ivanyoga01/night-shift-handover` |
| Production branch | `main` |
| Framework Preset | Express (also set in `vercel.json`) |
| Root Directory | `./` |
| Build, Output and Install Command | Leave the defaults, without an override |
| Node.js Version | 22.x (also set by `engines` in `package.json`) |
| Fluid compute | On, which is the default |

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Entered by Ivan in the dashboard only, marked as sensitive |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `MODEL_TIMEOUT_MS` | `30000` |
| `LOG_LEVEL` | `info` |
| `RATE_LIMIT_WINDOW_MS` | `60000` |
| `RATE_LIMIT_MAX` | `30` |
| `TRUST_PROXY_HOPS` | `1` |

Set them for Production before the first deployment, because the first deployment goes to production. Do not set `PORT`.
A changed variable needs a new deployment.

Share the production domain. With the setting Standard Protection, the other deployment URLs ask for a Vercel login.

## How it runs there

- **Entry file.** Vercel uses the first file that imports Express, in the order `app`, `index`, `server`, `src/app`,
  `src/index`, `src/server`. Without a file in the root it would pick `src/app.ts`, which exports no finished app. So the root has
  [server.ts](../server.ts), which only Vercel uses. The build log confirms it: "Using server.ts".
- **Page.** `app.js` and `style.css` come from Vercel's CDN and never reach Express. `vercel.json` therefore repeats the
  three security headers, and a test compares them with the headers from Express. The address `/` is different: the
  function is built as `index` and wins against `index.html`, so Express answers it and needs the file.
- **Files read at runtime.** `includeFiles` in `vercel.json` adds `public/index.html` and the sample in `docs/assessment/data` to the
  function. A test starts the service with only these files and requests `/` and the sample.
- **Duration.** 60 seconds, set in `server.ts`, against a model timeout of 30 seconds. In `vercel.json` the same setting had no effect on the build output. If you raise `MODEL_TIMEOUT_MS`, keep it well below 60000.
- **Memory.** The rate limit and the cache of read logs belong to one instance. Vercel can run several and stop idle ones.
- **First request.** After a quiet time a new instance has to start first. Vercel says that this takes at least one second longer for
  an archived function. We have not measured it.

## What was tested without an account

`vercel build` ran in a Linux container. It cannot create its links on Windows without extra rights. The built function was then
started on its own, with only the files from the build: `/health`, both sample files, an empty feed, malformed JSON
and an unknown path answered as expected.

That check left out `/`, and the first deployment answered it with 404. The cause was confirmed in the same local build, where `/` also
gave 404. Now `/` is requested by a test, by the local build check and by the Bruno request "Page".

## Client IP

Vercel [overwrites](https://vercel.com/docs/headers/request-headers) `X-Forwarded-For` and does not pass on what the client sent, to prevent forged addresses. The header
then holds one address, so `TRUST_PROXY_HOPS` is `1`. If you ever put another proxy in front of Vercel, all clients would
share the address of that proxy.

After the deployment the second AI session tested this from outside: forged addresses did not reset the rate limit.

To repeat the check (these requests are rejected before any Gemini call):

1. Send this three times within a minute, with another forged address each time:

   ```sh
   curl -s -o /dev/null -D - -X POST https://handover.ivan-yoga.my.id/handover -H "X-Forwarded-For: 203.0.113.1" -H "Content-Type: application/json" -d "{}"
   ```

   In the `RateLimit` response header, `remaining` must go down by one each time: 29, 28, 27. A jump back to 29 can also mean
   that another instance answered, so repeat the test before you conclude anything.
2. Open the runtime logs in the Vercel dashboard. On the Hobby plan they are kept for one hour. In `request completed`, `forwardedForCount` must
   be 1, although the request brought its own header. If it is 2, the forged address was kept: the setting `1` is still safe,
   because it reads only the last entry.
3. Send one request from another network, such as a phone without wifi. `remaining` must be 29.

## Other hosts

The [Dockerfile](../Dockerfile) still works for any host that runs containers. Measure `forwardedForCount` there without a header of your own
and set `TRUST_PROXY_HOPS` to that number.

## Sources

- [Express on Vercel](https://vercel.com/docs/frameworks/backend/express): entry files, `public`, first deployment
- [Maximum duration](https://vercel.com/docs/functions/configuring-functions/duration): 300 seconds at most on Hobby
- [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions): `engines` overrides the setting
- [Runtimes](https://vercel.com/docs/functions/runtimes): archived functions
- [Deployment protection](https://vercel.com/docs/deployment-protection)
