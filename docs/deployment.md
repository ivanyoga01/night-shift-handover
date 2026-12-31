# Deployment on Render

## Settings

| Setting | Value |
| --- | --- |
| Type | Web Service, from the GitHub repository |
| Language | Docker |
| Branch | main |
| Dockerfile Path | `./Dockerfile` |
| Docker Command | Empty |
| Compute plan (earlier called instance type) | Free |
| Health check path | `/health` |

| Variable | Value |
| --- | --- |
| `GEMINI_API_KEY` | Entered by Ivan in the dashboard only |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |
| `MODEL_TIMEOUT_MS` | `30000` |
| `LOG_LEVEL` | `info` |
| `RATE_LIMIT_WINDOW_MS` | `60000` |
| `RATE_LIMIT_MAX` | `30` |
| `TRUST_PROXY_HOPS` | `1` at first, then the number found below |

Do not set `PORT`. Render sets it to 10000 unless told otherwise. Render also offers environment variables to the
build as arguments. The Dockerfile declares none, so the key does not enter the image.

## Client IP behind the proxy

Checked on 2026-12-31. The Render documentation that was read does not say which entry of `X-Forwarded-For` is the client, or how many
proxies add one. There are two other sources, both on
[one feedback thread](https://feedback.render.com/features/p/send-the-correct-xforwardedfor):

- Render staff, 2021: the first entry is the real client.
- A user who tested it, 2024: Render keeps a header that the client sends and only appends to it. The first entry can then
  be forged.

So the number is measured, not assumed. Start with `1`. If that is too low, clients share one limit, but nobody can
forge an address. If the value is too high, a client can get a new limit with a forged header.

### Measure and verify

These requests are rejected with 400 before any Gemini call. Use a network without its own proxy or VPN.

1. Send one normal request:

   ```sh
   curl -s -o /dev/null -D - -X POST https://YOUR-SERVICE/handover -H "Content-Type: application/json" -d "{}"
   ```

2. Find `request completed` in the Render logs. `forwardedForCount` is the number of addresses in the header. The caller
   sent none, so the proxies added all of them. Set `TRUST_PROXY_HOPS` to that number and let Render redeploy.
3. Send the request again, now with a different forged address each time:

   ```sh
   curl -s -o /dev/null -D - -X POST https://YOUR-SERVICE/handover -H "X-Forwarded-For: 203.0.113.1" -H "Content-Type: application/json" -d "{}"
   ```

   In the `RateLimit` response header, `remaining` must go down by one each time. If it stays at 29, the value is too high.
4. Within the same minute, send one request from another network, such as a phone without wifi. `remaining` must be 29 there.
   If it continues the count from step 3, the value is too low.

Repeat this when Render changes its network, because the number is not documented.

## Sources

- [Web services](https://render.com/docs/web-services): the port and `0.0.0.0`
- [Free plan](https://render.com/docs/free): stops after 15 minutes without traffic, starts in about a minute
- [Deploys](https://render.com/docs/deploys): SIGTERM, then SIGKILL after 30 seconds by default
- [Health checks](https://render.com/docs/health-checks): any 2xx or 3xx within 5 seconds
- [Docker](https://render.com/docs/docker): environment variables as build arguments
