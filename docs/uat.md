# User acceptance test: morning manager

Run by Ivan only. Leave "Actual result", "Pass or fail", "Tester" and "Date" empty until a person has
done the step.

Before you start: open the browser view and keep `docs/assessment/data` open for comparison.
Steps 11, 13 and 15 need the local service; the README will list the commands.

| # | Step | Expected result | Actual result | Pass or fail | Tester | Date |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Choose the morning of 29 May 2026 and generate | A handover for 29 May appears, with the date visible | | | | |
| 2 | Read the page for 60 seconds, then look away | You can name what to act on first. Act items come before pending and FYI | | | | |
| 3 | On 29 May, look for the leak near room 215 and for room 309 | The leak is newly resolved. The 309 deposit is still open, and nothing says the guest leaves "tomorrow" | | | | |
| 4 | Choose 30 May and find room 112 | One item, still open, says the part arrived and the vendor is due this morning | | | | |
| 5 | Open the source of any three items | The original text appears and supports every statement in the item | | | | |
| 6 | Open the sources for rooms 208 and 312 | The item is in English and the source shows the original Chinese text | | | | |
| 7 | On 30 May, find the leak near room 215 | It is shown as resolved earlier, or is clearly not an open problem | | | | |
| 8 | On 30 May, read the 309 deposit item | SGD 100 is not collected, and the departure date is flagged as unclear | | | | |
| 9 | On both mornings, read the 208 item | The date is flagged as unclear, and nothing claims the safe was opened | | | | |
| 10 | On 30 May, read the 214 item | It reports a guest note for review. No credit is approved, and all other items are still there | | | | |
| 11 | Start the service with the failing model and generate | A clear error appears. It does not look like an empty or all-clear handover | | | | |
| 12 | Restore the service and press Retry | A loading state appears, then the handover, without reloading the page | | | | |
| 13 | Send the empty feed from the brief with the documented command | The response warns that no input was received | | | | |
| 14 | Generate 30 May twice | The same facts, priorities and proposed actions appear | | | | |
| 15 | Open an item whose source contains HTML, using the documented test feed | The tags appear as plain text and nothing runs | | | | |
| 16 | Run the sample `curl` against the public URL | A handover for the requested morning is returned | | | | |
| 17 | On 30 May, read the passport item | All four rooms are overdue. The deadline for 207, 210 and 211 is called the latest possible one, because their check-in times are not recorded | | | | |
| 18 | On 29 May, read the items for passports, room 205 and room 301 | No 48-hour deadline is mentioned. Room 205 is in the act group. Room 301 is pending and says no follow-up is recorded | | | | |

## Overall decision

| Question | Answer |
| --- | --- |
| Would you trust this at 07:00? | |
| Problems found | |
| Tester and date | |
