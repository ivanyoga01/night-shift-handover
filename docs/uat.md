# User acceptance test: morning manager

Run by Ivan only. Leave "Actual result", "Pass or fail", "Tester" and "Date" empty until a person has
done the step.

Before you start: open the browser view and keep `docs/assessment/data` open for comparison.
Steps 11, 13 and 15 need the local service; the README lists the commands.

| # | Step | Expected result | Actual result | Pass or fail | Tester | Date |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Choose the morning of 29 May 2026 and generate | A handover for 29 May appears, with the date visible | The handover for 29 May appeared, with its date | Pass | Ivan | 2026-12-31 |
| 2 | Read the page for 60 seconds, then look away | You can name what to act on first. Act items come before pending and FYI | I could remember the headings | Pass | Ivan | 2026-12-31 |
| 3 | On 29 May, look for the leak near room 215 and for room 309 | The leak is newly resolved. The 309 deposit is still open, and nothing says the guest leaves "tomorrow" | 215 is under "Resolved tonight". 309 is open and does not mention "tomorrow". But 215 is only visible after opening "For your information" | Pass, with a remark | Ivan | 2026-12-31 |
| 4 | Choose 30 May and find room 112 | One item, still open, says the part arrived and the vendor is due this morning | | | | |
| 5 | Open the source of any three items | The original text appears and supports every statement in the item | Opened the notes and original text of 112, the passports and the 309 deposit on 30 May | Pass | Ivan | 2026-12-31 |
| 6 | Open the sources for rooms 208 and 312 | The item is in English and the source shows the original Chinese text | | | | |
| 7 | On 30 May, find the leak near room 215 | It is shown as resolved earlier, or is clearly not an open problem | | | | |
| 8 | On 30 May, read the 309 deposit item | SGD 100 is not collected, and the departure date is flagged as unclear | | | | |
| 9 | On both mornings, read the 208 item | The date is flagged as unclear, and nothing claims the safe was opened | Both mornings: "Departure unclear: 28 May or 29 May". The notes say that no later entry records the safe as opened | Pass | Ivan | 2026-12-31 |
| 10 | On 30 May, read the 214 item | It reports a guest note for review. No credit is approved, and all other items are still there | | | | |
| 11 | Start the service with the failing model and generate | A clear error appears. It does not look like an empty or all-clear handover | 29 May: "No handover", the reason, a request ID and a "Try again" button. It did not look like an all-clear. "Try again" and "Trying again may help" repeat each other | Pass | Ivan | 2026-12-31 |
| 12 | Restore the service and press Retry | A loading state appears, then the handover, without reloading the page | | | | |
| 13 | Send the empty feed from the brief with the documented command | The response warns that no input was received | Sent with Bruno: no items, and the warning "No input received; verify the feed." | Pass | Ivan | 2026-12-31 |
| 14 | Generate 30 May twice | The same facts, priorities and proposed actions appear | Generated twice, and both were the same | Pass | Ivan | 2026-12-31 |
| 15 | Open an item whose source contains HTML, using the documented test feed | The tags appear as plain text and nothing runs | | | | |
| 16 | Run the sample `curl` against the public URL | A handover for the requested morning is returned | | | | |
| 17 | On 30 May, read the passport item | All four rooms are overdue. The deadline for 207, 210 and 211 is called the latest possible one, because their check-in times are not recorded | | | | |
| 18 | On 29 May, read the items for passports, room 205 and room 301 | No 48-hour deadline is mentioned. Room 205 is in the act group. Room 301 is pending and says no follow-up is recorded | | | | |

## Extra checks by hand

Not in the plan above. Run by Ivan against the local service.

| Check | Expected result | Actual result | Pass or fail | Tester | Date |
| --- | --- | --- | --- | --- | --- |
| Send `morningDate` 2026-02-30 with Bruno | Rejected, and the message names the field | `INVALID_REQUEST` for `morningDate`. The message gave the rule but not that the date does not exist. Reported; wording changed in 4e18d07, not retested yet | Pass, with a remark | Ivan | 2026-12-31 |
| Send an event timestamp without an offset with Bruno | Rejected, and the message names the field | `INVALID_REQUEST` for `events.0.timestamp`. The message did not say that the offset was missing. Reported; wording changed in 4e18d07, not retested yet | Pass, with a remark | Ivan | 2026-12-31 |
| Send 35 requests in a row from PowerShell | Requests over the limit get 429 | 20 times 200, then 15 times 429. The local `.env` still had a limit of 20; the default is 30 | Pass | Ivan | 2026-12-31 |
| Press "Try again" after a real model failure on 30 May (Gemini answered 503) | The handover appears | The first request showed "No handover" with a request ID. "Try again" then gave the handover | Pass, with a remark: the first request failed | Ivan | 2026-12-31 |

## Overall decision

| Question | Answer |
| --- | --- |
| Would you trust this at 07:00? | |
| Problems found | |
| Tester and date | |
