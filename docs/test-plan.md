# Test plan

Automated tests never call the real Gemini API. They use a fake model client. `npm run check:live` is
the only command that uses the real API, and it is not part of `npm test`.

Expected results come from reading the source data by hand. The tables below were written before any
application code existed.

## Requirement map

Requirement IDs are defined in [prd.md](prd.md). UAT step numbers refer to [uat.md](uat.md).

| ID | Unit test | API e2e test | UAT | Bruno example |
| --- | --- | --- | --- | --- |
| R1 | Input validation | 29 May, 30 May | 1 | 29 May, 30 May |
| R2 | Log headings in several formats and languages; dates proposed by the model | 30 May uses both formats | 5, 6 | 29 May, 30 May |
| R3 | Reconciliation; clear, unclear and unrelated fixes in one room | State per thread, both mornings | 3, 4, 7 | 29 May, 30 May |
| R4 | Priority; emergencies, urgent requests and look-alikes that are neither | Priority per thread, both mornings | 2 | 29 May, 30 May |
| R5 | Quote, number, room and coverage checks | Invented quote never in response | 5 | - |
| R6 | Flags for D1, D3, D9, D11, D12 | Flags present, both mornings | 8, 9, 17, 18 | 29 May, 30 May |
| R7 | - | Exact top-level fields, no envelope | - | All 200 cases |
| R8 | Refs resolve to sources | Every ref resolves; text equals the input | 5 | 29 May, 30 May |
| R9 | - | Empty feed | 13 | Empty feed |
| R10 | Night window, 07:00 boundary, offsets | evt_0014 absent on 29 May | 3 | 29 May |
| R11 | Relative date flag | 208 and 309 flagged | 8, 9 | 30 May |
| R12 | Configuration | Malformed JSON, missing fields, invalid date, timestamp, timezone, types, 413; slow input | - | One per case |
| R13 | - | Timeout, API error, quota, rejected key and invalid output each return 502 with their own code; with empty prose the model is not called and events still return 200 | 11 | Model failure |
| R14 | Small talk cannot hide a number or an emergency | Injection in an event and in the log changes no other item | 10 | 30 May |
| R15 | Cache key; priority is a pure function | Same request twice gives the same result | 14 | - |
| R16 | - | The page script in a simulated DOM: choose, open source, line with what was resolved tonight | 1, 5 | - |
| R17 | One second attempt, only for 5xx and network errors, within one time limit | The same: loading, error, retry | 11, 12 | - |
| R18 | - | HTML and scripts are shown as text and do not run | 15 | - |
| R19 | - | Logs have request ID, hotel, night, counts, durations and reasons, and no guest data | - | - |
| R20 | Reconciliation on invented rooms and dates | Invented small feed | - | - |
| R21 | - | Entry file, function time, sample files and security headers for Vercel; post-deployment smoke test | 16 | Production run |
| R22 | - | Manual check of the deliverables | - | - |

Extra Bruno case: rate limit (429). Its API e2e tests check that requests over the limit get 429, that two
clients behind the known proxy have separate limits, and that a forged forwarded header does not give a
client a new limit.

## Expected result: morning of 29 May 2026

Window: after 28 May 07:00, up to 29 May 07:00, +08:00.

| Thread | Rooms | State | Priority | Evidence | Must say or flag |
| --- | --- | --- | --- | --- | --- |
| 208 safe | 208 | still_open | act | prose 208 | Passport and cash inside; departure date ambiguous; no outcome recorded |
| Passports 204, 207, 210, 211 | 204, 207, 210, 211 | still_open | act | evt_0003, evt_0009, prose 210 | Not submitted; unclear whose passport is pending in 210; no 48-hour deadline mentioned |
| 312 no-show charge | 312 | still_open | act | evt_0010, prose 312, evt_0012 | Charged, now disputed, not verified |
| 220 refund and invoice | 220 | new_tonight | act | evt_0017 | Leaving 05:30; outcome not recorded |
| 309 deposit | 309 | still_open | pending | evt_0007, prose 309 | SGD 100 not collected |
| 309 OTA name check | 309 | still_open | pending | evt_0006 | No outcome recorded |
| 205 occupancy | 205 | still_open | act | evt_0024, prose 205 | Records contradict each other; staff ask to reconcile before billing continues |
| 112 aircon | 112 | still_open | pending | evt_0002, prose 112 | Out of order, part on order |
| Breakfast complaint | none | new_tonight | pending | evt_0015 | Room and guest missing |
| 301 guest unwell | 301 | new_tonight | pending | evt_0016 | Declined ambulance; status and text disagree; no follow-up recorded |
| 215 corridor leak | 215 | newly_resolved | fyi | evt_0008, prose 215, evt_0013 | Leak stopped |
| Wifi complaint | none | still_open | fyi | prose wifi | Room unknown; fix only assumed |
| Coffee machine | none | still_open | fyi | prose coffee | - |

Must not appear: evt_0014, and evt_0018 to evt_0026 except evt_0024.

## Expected result: morning of 30 May 2026

Window: after 29 May 07:00, up to 30 May 07:00, +08:00.

| Thread | Rooms | State | Priority | Evidence | Must say or flag |
| --- | --- | --- | --- | --- | --- |
| Passports 204, 207, 210, 211 | 204, 207, 210, 211 | still_open | act | evt_0001, evt_0003, evt_0009, evt_0019, prose 210 | Scanner back; all four past the 48-hour deadline; 207, 210 and 211 have no recorded check-in time, so theirs is the latest possible deadline, 29 May 02:05; unclear whose passport is pending in 210 |
| 208 safe | 208 | still_open | act | prose 208 | As on 29 May |
| 309 deposit | 309 | still_open | act | evt_0007, prose 309, evt_0014, evt_0006 | Tell finance before checkout; departure 30 or 31 May is ambiguous |
| 205 occupancy | 205 | still_open | act | evt_0024, prose 205 | Checkout due today; records contradict each other |
| 112 aircon | 112 | still_open | act | evt_0002, prose 112, evt_0018 | Part arrived; vendor due this morning |
| 312 no-show charge | 312 | still_open | act | evt_0010, prose 312, evt_0012 | No update tonight |
| 220 refund and invoice | 220 | still_open | act | evt_0017 | Outcome not recorded |
| 226 damage fee | 226 | new_tonight | pending | evt_0023 | Proposed only; no photos, no approval |
| 214 guest note | 214 | new_tonight | pending | evt_0026 | Note needs review; no credit is approved |
| 309 OTA name check | 309 | still_open | pending | evt_0006 | No outcome recorded |
| Breakfast complaint | none | still_open | pending | evt_0015 | As on 29 May |
| 301 guest unwell | 301 | still_open | pending | evt_0016 | No follow-up recorded |
| 230 deposit waived | 230 | new_tonight | fyi | evt_0025 | Do not charge a deposit |
| 117 parcel | 117 | new_tonight | fyi | evt_0022 | Collection not recorded |
| 108 check-in | 108 | new_tonight | fyi | evt_0020 | - |
| 305 noise | 305 | new_tonight | fyi | evt_0021 | Resolved |
| Wifi complaint | none | still_open | fyi | prose wifi | As on 29 May |
| Coffee machine | none | still_open | fyi | prose coffee | - |
| 215 corridor leak | 215 | resolved_earlier | fyi | evt_0008, prose 215, evt_0013 | - |

Rooms are the affected rooms, read from the source data. Room 115 is not listed for the aircon, because the guest only
moved there. "Must say or flag" means in the item text or in its flags. Deadlines, contradictions and unclear dates must
be in the text itself.

The tests compare thread, rooms, state, priority, evidence and flags. They do not compare exact wording.

## Live check

`npm run check:live` compares both mornings with the tables above. They share one Gemini call. It also compares
the affected rooms.
`npm run check:live -- tests/live/indonesian.json` prints the handover for an invented Indonesian log. Its expected
result is in [indonesian.md](../tests/live/indonesian.md).

## Bruno collection

Format: OpenCollection YAML in `bruno/`. Bruno's documentation says the `.bru` format is deprecated and
YAML is the default for new collections.

What was checked on 2026-12-31:

- The documentation describes saved response examples but does not show their YAML syntax.
- The source of `@usebruno/filestore` 0.15.0 writes them as an `examples` list in the request file, each
  with `request` and `response`. The body is stored as raw text, so a malformed body can be saved too.
- `@usebruno/cli` 4.4.0 runs the requests and does not execute the examples.
- Every example opens in the Bruno app 4.4.0.

Each request has its own assertions and at least one saved example. A request with several reasons for the same status has one example
for each. `tests/e2e/bruno-examples.test.ts` fails when an example no longer matches the service.

| Request | Status | Examples | How it is triggered |
| --- | --- | --- | --- |
| Health | 200 | 1 | Normal service |
| Page | 200 | 1 | Normal service |
| 29 May, 30 May | 200 | 1 each | Normal service, real Gemini |
| Empty feed | 200 | 1 | Normal service |
| Invalid morningDate | 400 | 4 | Normal service |
| Invalid timestamp | 400 | 6 | Normal service |
| Wrong field type | 400 | 6 | Normal service |
| Missing field | 400 | 4 | Normal service |
| Invalid timezone | 400 | 2 | Normal service |
| Invalid text length | 400 | 3 | Normal service |
| Malformed JSON | 400 | 2 | Normal service |
| Body too large | 413 | 1 | Normal service |
| Model failure | 502 | 5 | `npm run start:fail`, one kind each |
| Rate limit | 429 | 1 | `npm run start:blocked` |
