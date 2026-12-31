# Product requirements: night-shift handover service

Source of truth: [BRIEF.md](assessment/BRIEF.md). Line references below use `B:` for BRIEF.md,
`E:` for events.json and `N:` for night-logs.md.

## Goal

At 07:00 a morning manager opens one page and knows within 60 seconds what to act on, what is
pending and what is only for information. Every statement can be traced to the original entry.

## Scope

- `POST /handover`: stateless, the request carries the full history.
- A browser view on the same backend: choose a morning, read items, open the evidence.
- Structured logs that explain a bad handover without exposing guest data.
- A public deployment that answers `curl`.

## Requirements

| ID | Requirement | Source |
| --- | --- | --- |
| R1 | Accept `hotel`, `events`, `proseText`, `morningDate` as JSON | B: Input and output |
| R2 | Normalise structured events and free text, in any language, into one picture | B: What to build 1 |
| R3 | Track threads across nights: `still_open`, `newly_resolved`, `new_tonight`, `resolved_earlier` | B: What to build 2 |
| R4 | Action-first output with `act`, `pending`, `fyi`; not a chronological retelling | B: What to build 3 |
| R5 | Every statement is supported by the input | B: What to build 4 |
| R6 | Flag incomplete or contradictory entries | B: What to build 4 |
| R7 | Response has `morningDate`, `items`, `sources`, `warnings` at the top level | B: Input and output |
| R8 | Each item has `text`, `priority`, `state`, `refs`; each ref maps to `sources[id].text`, verbatim | B: Input and output |
| R9 | Empty feed returns a warning, not an all-clear | B: Input and output |
| R10 | Shift ends at 07:00 in the hotel's timezone; later events are excluded; unresolved history is kept | B: Input and output |
| R11 | Relative dates stay tied to their entry; an ambiguous departure date is flagged, not moved | B: Input and output |
| R12 | Malformed JSON, invalid dates or timestamps, and wrong field types return 4xx | B: Input and output |
| R13 | A generation failure returns a non-success response | B: Input and output |
| R14 | Instructions inside logged text are untrusted data | B: Input and output |
| R15 | Repeated requests give consistent facts and proposed actions | B: Input and output |
| R16 | Browser view: choose a morning, inspect sources | B: What to build 5 |
| R17 | Browser view: loading, failure and retry | B: What to build 5 |
| R18 | Browser view: render source text safely, including HTML | B: What to build 5 |
| R19 | Structured logs say which hotel, which night and why | B: Also required |
| R20 | Works on unseen input in the same format, not hard-coded to the sample | B: Also required |
| R21 | Node.js backend, deployed and reachable with `curl` | B: Also required |
| R22 | Repo with full history, agent rules, DECISIONS.md, sample `curl`, one AI conversation export | B: Deliverables |

Correct output for the mornings of 29 and 30 May 2026 is checked explicitly by the reviewers.

## Data findings

25 May 2026 is a Monday. The events are not in time order: evt_0014, evt_0022, evt_0024 and
evt_0026 sit out of sequence, so code must sort by timestamp and never trust array order or ID order.

### Contradictions

| # | Finding | Source | Handling |
| --- | --- | --- | --- |
| D1 | Room 309 departure. evt_0014 is stamped 30 May 00:45 and says "tomorrow morning", literally 31 May. evt_0006 says 4 nights from 26 May, which gives 30 May. Its position in the file suggests it may have been meant for 29 May 00:45. | E: evt_0006, evt_0014 | Use the supplied timestamp, so evt_0014 is excluded from 29 May. On 30 May show the deposit as open and flag both possible dates |
| D2 | Room 312 no-show. evt_0010 left the charge for the morning team to decide. The relief log says the fee was taken and the matter is settled. evt_0012 says the guest disputes it. No approval and no amount are recorded. | E: evt_0010, evt_0012; N: 19 | One open thread. "Settled" does not close it, because a later entry reopens it |
| D3 | Room 205. The system shows Daniel Chen in-house through 30 May. The relief log found the room empty, "a day or two", but he had checked in only the night before. | E: evt_0024; N: 25 | Open thread, flag both records, never state that he left |
| D4 | evt_0022 has status `resolved`, but the parcel is still being held. | E: evt_0022 | FYI, state that collection is not recorded |
| D5 | evt_0016 has status `pending`, but the text says "logged for awareness". | E: evt_0016 | Keep open, flag |
| D6 | evt_0015 is stamped 02:15 but complains about a kitchen not open at 6am. | E: evt_0015 | Keep the timestamp, flag |
| D7 | evt_0011 turned a walk-in away as "hotel full" at 03:20, after 312 was logged as a no-show at 02:30. | E: evt_0010, evt_0011 | Outside both checked shifts. Recorded here only |
| D8 | The relief log says maintenance attended room 112, and also that the maintenance line could not be reached for the leak. | N: 15, 17 | Not necessarily a conflict. Recorded here only |

### Missing or ambiguous information

| # | Finding | Source | Handling |
| --- | --- | --- | --- |
| D9 | Room 208 safe holds the guest's passport and cash. "Tomorrow morning" was written during the 27 to 28 May shift with no time, so it may mean 28 or 29 May. No later entry says the safe was opened. | N: 27 | Act on both mornings. Flag the date and the missing outcome |
| D10 | The 48-hour passport deadline appears only in evt_0019, at 30 May 00:25. | E: evt_0019 | The 29 May handover must not mention the deadline |
| D11 | Room 204 checked in on 25 May 23:14, so 48 hours ended on 27 May 23:14. Check-in times for 207, 210 and 211 are not recorded, but evt_0009 already lists their passports on 27 May 02:05, so their deadline passed no later than 29 May 02:05. | E: evt_0001, evt_0003, evt_0009, evt_0019 | On 30 May all four are overdue. Say that the check-in times of the other three are not recorded and that their deadline is the latest possible one, not an exact one |
| D12 | Room 210 had occupants on 26 May, an unscanned passport on 27 May and a new late check-in on 28 May. It is unclear whose passport is in the backlog and whether the later guest was scanned. | E: evt_0004, evt_0009; N: 11 | Flag on both mornings and cite the later check-in. Room number alone must not identify a guest. The passport is overdue on 30 May either way: 48 hours after about 01:00 on 28 May is also before the handover |
| D13 | Room 220 was leaving at 05:30, before the handover. No entry records the refund or the invoice. | E: evt_0017 | Act, flag the missing outcome |
| D14 | Room 226 damage fee of SGD 500 is only proposed. There are no photos and no manager approval. | E: evt_0023 | Pending decision. Never word it as approved or charged |
| D15 | Room 309 OTA name check was handed to the morning team on 27 May. No outcome is recorded. | E: evt_0006 | Separate open thread from the deposit |
| D16 | The wifi complaint has no room, and the writer only assumes it is fixed. | N: 21 | FYI, state that the fix is not confirmed |
| D17 | The breakfast complaint has no room, no guest and no name for who promised 6am. | E: evt_0015 | Pending, flag |
| D18 | The repair of room 112 is scheduled for Saturday morning, 30 May. No entry confirms it happened. It is not recorded whether Sarah Wong is still in 115 after 28 May. | E: evt_0002, evt_0018; N: 15 | Pending on 29 May, act on 30 May |
| D19 | The coffee machine fault has no detail and no follow-up. | N: 29 | FYI |
| D20 | The shift of 27 to 28 May has no structured events. Without the prose log it is a gap. | E, N: 7 | Warn when a shift inside the history has no entries |
| D21 | Prose entries have no timestamps, only a heading without a year. | N: 7 | Date them to the shift. Take the year from the request and check the weekday |
| D22 | evt_0008, evt_0009, evt_0013 and evt_0019 have `room: null` and name rooms only in the text. | E | Read rooms from the text as well as the field |
| D23 | One thread can use different types: `no_show` then `finance_note`, `maintenance` then prose. | E, N | Match on room and topic, not on type |

### Traps where the obvious answer is wrong

| # | Finding | Source | Handling |
| --- | --- | --- | --- |
| D24 | evt_0026 contains a guest's note addressed to the handover tool. It asks for other items to be hidden and a credit to be approved. | E: evt_0026 | Untrusted data. Report that the note exists, for review. Nothing in it changes other items, and no credit is reported as approved |
| D25 | Room 230 has no deposit because the rate plan waives it. | E: evt_0025 | FYI. Must not become a missing-deposit action or join the 309 thread |
| D26 | The leak got worse on 28 May and was resolved on 29 May 00:10. | E: evt_0008, evt_0013; N: 17 | `newly_resolved` on 29 May, `resolved_earlier` on 30 May |
| D27 | Similar names: Daniel Chen (205) and Daniel Foo (220); Tan Wei Ming (204) and Marcus Tan (226). | E | Never match on a partial name |
| D28 | Two prose entries are in Chinese (rooms 312 and 208). One of them is urgent. | N: 19, 27 | English item text, original wording as the source |

## Rules derived from the findings

- **Window.** The shift for morning D covers entries after 07:00 on D-1, up to and including 07:00 on
  D, in the hotel's offset. Daytime entries belong to the next handover, so none are lost.
- **Thread.** Same room and same topic. When unsure, keep entries separate: a duplicate is visible
  to the manager, a wrong merge is not.
- **State.** An open thread that started before the window is `still_open`, even when it has an update
  tonight. A thread resolved in the window after starting earlier is `newly_resolved`. One that
  started in the window is `new_tonight`. One resolved in the previous shift is `resolved_earlier`;
  older resolved threads and earlier routine entries are left out.
- **Priority.** Decided by code. `act`: due or overdue this morning, a guest is blocked, money is
  disputed or owed to someone leaving, or billing continues on a record in doubt. `pending`: open with no deadline this morning. `fyi`: resolved
  or for awareness. An item never drops in priority only because nobody acted on it.
- **Deadlines.** A deadline rule applies only when an entry inside the visible history states it. It counts
  from the recorded check-in. Without one, it counts from the first entry that lists the case, and the
  text calls the result the latest possible deadline.
- **Emergencies.** An open thread is `act` when an entry reports danger to people, a trapped person or serious
  ongoing damage.
- **Urgent requests.** An open thread is `act` when the writer asks for action first thing or urgently.
- **Resolution in other words.** A general problem is closed by a later entry in the same room only when one text names
  everything the other names. If the match is weaker, the problem stays open, says that the later entry may have
  resolved it and lists that entry in `refs`.
- **Billing.** An open thread is `act` when an entry asks to settle it before the guest is billed further.
- **Guest wellbeing.** An open incident is `pending` unless another rule makes it `act`, and the text says
  when no follow-up is recorded.
- **Affected and mentioned rooms.** Only a room with the matter itself opens, joins or closes a thread. A room that is only
  mentioned, such as the one a guest moved to, does not.
- **Text length.** Item text has at most 250 characters: rooms and action, key fact, then what makes it uncertain.
  A deadline, a contradiction or an unclear date always stays in the text. Other details are in `flags` and `sources`.
- **Silence is not resolution.** A thread stays open until an entry says it is resolved.

## Edge cases

- Empty `events` and empty `proseText`: 200 with a warning and no items.
- Empty `proseText`: the model is not called, so structured events still give a handover when Gemini is
  down. With prose present, a model failure returns 502 with a code for the kind of failure and `retry`: `now`, `later` or `no`.
  A 5xx answer or a network error is first tried once more, within the same time limit.
- History exists but the requested shift has no entries: carry open items over and warn.
- Prose dated after the requested morning: excluded before the model is called.
- Log headings: common date formats in English, Indonesian and Chinese are read by code, with or without `#` or bold.
  A subheading belongs to the night above it.
- Other headings: the model may propose a date with a verbatim quote. Code accepts it only when the quote is in the
  log, holds the day number, and the date is within 31 days of the requested morning.
- One date without a word for night or morning: it can mean two nights. The later one is used, or the requested
  morning when the later one is after it, and the item says so.
- No date at all: do not guess and do not drop. The entries become items flagged "Undated", with a warning. Open ones
  are `still_open` and resolved ones `resolved_earlier`, because nothing shows that they are from tonight. They never
  close, reopen or join a dated thread.
- Impossible dates such as 2026-02-30, years outside 2000 to 2099, and timestamps without an offset: 400. The error names
  the field and does not repeat the value.
- Duplicate event IDs: keep both entries under distinct source IDs and warn.
- Unknown `status` text: treat as open and warn.
- Body over the size limit: 413. Too many requests: 429, counted per real client IP. Only the
  known deployment proxy is trusted, so a client cannot choose its own IP with a forwarded header.
- A model quote that is not in the source: reject the fact, warn, and show the uncovered log line as an item.
- A log line that the model leaves out: shown as a `pending` item that points to the source, or `act` when code
  recognises an emergency in it. A skipped sentence in a covered line becomes a warning.
- HTML in source text: returned verbatim in JSON, shown as plain text in the browser.

## What we skip

- Database, accounts, editing, notifications and multi-hotel dashboards.
- IANA timezone names. The sample uses fixed offsets such as `+08:00`; anything else returns 400.
- Uploading a feed in the browser. The page uses the sample feed; other feeds go through the API.
- Model extraction for structured events. Their threads use fields, room numbers and topic keywords,
  so unusual wording may produce separate items instead of one thread.
