# Decisions

Status: stage 1 is built. Empty sections are filled in when they become true.

## Before the timed work

Ivan discussed the stack, the project structure and the first prompt with AI before the timed work started.
That conversation also covered reading the brief. It is not included in [docs/time-log.md](docs/time-log.md).

## What we built and what we deliberately skipped

Built so far: `POST /handover` with night windows, reconciliation, priorities and flags. Free text is read by a
fake model client only; the Gemini client does not exist yet, so the real service returns 502 for a request
with prose. There is no browser view and no deployment. The planned scope and the skipped items are in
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

Built so far: item text is made of the recorded description, or the model's summary for prose, plus sentences that
code writes from the entries. Every sentence belongs to entries listed in `refs`. Long quotations are left out
of the item text and stay in the source, so a note from a guest is reported but never repeated as a statement.
Code writes the flags for contradictions, missing information and unclear dates.

A fact with a quote that is not in the log is dropped with a warning, but this has no test yet. The full
grounding check is stage 2.

## Where AI helped most, and one claim we verified

Where AI helped most: not written yet.

One AI claim that was wrong: the first planning documents said the 48-hour passport deadline for rooms 207, 210
and 211 could not be calculated. Ivan's review questioned it. Checked against evt_0009 and evt_0019: the
passports were already listed on 27 May 02:05, so the deadline passed no later than 29 May 02:05. The documents were corrected in
commit 41bc93e, and the 30 May test in `tests/e2e/handover.test.ts` now requires that time and the words "latest possible".

## Hours 3 to 6

Not written yet.

## One thing that surprised us

Not written yet.

## Limits on unseen input

Not measured yet.
