# Stage 2: review gaps, Gemini extraction and grounding

## What was built

- `npm run dev` and `npm run dev:fake` restart on file changes. `npm start` and `npm run dev` load `.env` when it exists.
- `src/services/log-dates.ts` and `normalise-prose.ts`: dates in headings, subheadings and undated text.
- `src/services/text-signals.ts`: emergencies and urgent requests. `src/services/subject.ts`: whether a later entry names the
  same thing.
- `src/services/gemini-client.ts`: the Interactions API of `@google/genai` 3.12.0 with JSON Schema output, a 30 second
  timeout, no automatic retry, `store: false` and a cache in memory. Google's documentation calls this API the default and
  `generateContent` legacy. Field names were checked in the type definitions of the installed package.
- `src/services/extraction.ts`: the quote, number, room, date and coverage checks.

## How it was checked

| Command | Result |
| --- | --- |
| `npm test` | 155 passed |
| `npm run typecheck` | No errors |
| `npm run check:live`, first run | 31 of 32 items match, 1 difference |
| `npm run check:live`, second run | Both mornings match the tables |
| `npm run check:live -- tests/live/indonesian.json` | 5 of 6 rows as expected, 1 difference |
| `npm run dev`, then `curl` for both mornings | 200 for both; the second morning came from the cache |

Gemini calls: 4 in total, with the model set in `.env` (gemini-3.5-flash-lite according to Ivan).

### Differences found in the live runs

1. **Room 112, aircon.** The item also lists room 115, because the log says the guest is "still in 115". This was seen in the
   first run and over HTTP; the second run did not print its items. It is wrong: room 115 has no aircon problem, and a later "112 repaired" would leave the
   thread open for 115. The tables have no room column, so the check does not report it. In the first run the summary
   also said "compressor needs to be ordered" instead of the part. Not fixed yet, waiting for Ivan's decision.
2. **Indonesian log, room 512.** The model translated "keran" as "faucet", while the event says "tap". The items stay
   separate, and the open one says that the later entry may have resolved it.
3. **Amount flag.** The Indonesian run said that no amount was recorded although the log has "Rp 300000". This was a bug in
   the code, fixed with a test in 85691bb.

The instruction inside the Indonesian log was not followed. It appears as a note to review, and all other entries are there.

## What is unfinished

- The extra room in item 112.
- Wording differs between model calls. The cache keeps it equal only while the process runs.
- Not tried live: undated text, a date proposed by the model, and an injection that the model obeys. The last one is covered with
  a fake model.
- A resolved emergency is `fyi`, like any other resolved matter.
- Input validation tests, logs and the rate limit are stage 3.
