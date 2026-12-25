# Build plan

Five stages from `receipt-tracker-design.md`. Build one stage at a time, only when asked. A stage is finished when every task's check passes, `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` all pass, and the work is committed.

## Stage 1: Basic website

| Task | Done when |
| --- | --- |
| Peso and date functions | Tests show amounts stay whole centavos and "today" follows Manila time, including just after midnight |
| Balance and monthly totals | Tests cover edits, deletes, a month with no entries, and entries before, on and after the starting balance date |
| Database tables and access rules | A signed-out visitor and a second account can read and change nothing. The owner approves the changes before they are applied |
| Login and first run | The owner can sign in, there is no sign-up screen, and the app asks for the starting balance once |
| Add, edit and delete entries | A failed save keeps what was typed, and deleting asks first |
| Home and History | Balance, search and filters match a hand-worked set of entries |
| Monthly overview and Settings | Year totals match the entries, and changed settings are still there after reloading |
| CSV export | Every entry is included, and text starting with =, +, - or @ does not run in Excel |
| Screen check | Every screen works at 390px and 1280px wide, in light and dark mode |

## Stage 2: Plans and outlook

| Task | Done when |
| --- | --- |
| Outlook calculation | The worked example below matches exactly. Tests cover short months and start and end dates |
| Tables for planned items | Access tests pass for each new table, after the owner approves the changes |
| Plans screen | Recurring and one-time items can be added, edited and deleted |
| Matching and overdue items | A matched item is never counted twice, and a missed one appears as overdue |
| Outlook screen | It shows the monthly table, the lowest balance with its date, a below-zero warning and the not-counted list |

**Decided by the owner on 2026-12-23:** an overdue payment counts as owed today, and overdue income is not counted until it arrives. One month of a recurring item can be skipped, and undone. See rules 17 and 18 in the design.

### Worked example

Start 2026-12-23, 3 months, balance 12,500, reserved 0. Amounts are in pesos.

| Item | In or out | Amount | When |
| --- | --- | --- | --- |
| Recurring | In | 7,200 | Day 12 |
| Recurring | In | 4,300 | Day 30 |
| Recurring | Out | 2,480 | Day 4, ends 2027-02-15 |
| Recurring | Out | 140 | Day 8 |
| One-time | In | 950 | 2026-12-29 |
| One-time | Out | 24,000 | 2027-01-18 |
| One-time | Out | 1,350 | No date |

Expected: the outlook ends on 2027-03-22. Ending balances are Dec 17,750, Jan 2,630, Feb 11,510 and Mar 18,570. The lowest balance is -1,670 on 2027-01-18. The 1,350 item is listed as not counted: no date.

### What the owner's spreadsheet does

Checked on 2026-12-23. The spreadsheet is not in git.

- The last day of the outlook is the start date plus the number of months, minus one day.
- Items due on the first or last day of the outlook are counted.
- A recurring day past the end of a month moves to that month's last day. Its start and end dates are compared with that moved date, and both are included.
- It checks the lowest balance at month ends only. The app checks every day.
- It silently skips a row with no description, date, type or amount. The app lists it with the reason.

## Stage 3: Receipt scanning

| Task | Done when |
| --- | --- |
| Photo preparation | Photos come out near 300 KB, readable, with location data removed |
| Private photo storage | Signed-out visitors and a second account cannot open a photo |
| Reading function | It rejects signed-out requests, non-images, oversized files and the 51st scan of the day |
| Checking the AI's answer | Tests with a fake AI response show unreadable fields come back empty |
| Check screen | Doubtful fields are highlighted, and nothing is stored until the owner taps Save |
| Duplicates, failures and deletes | A repeat receipt gives a warning, a failed reading keeps the photo, and deleting an entry deletes its photo |

## Stage 4: Android app

| Task | Done when |
| --- | --- |
| Tool check | The owner has a list of anything missing on their computer |
| Capacitor wrapper | The app opens the same screens, and all website tests still pass |
| Camera and permissions | Refusing the camera offers choosing a photo or typing |
| Sign-in, back button and backup | The owner stays signed in after closing the app, and Android's automatic app backup is off |
| Icon and APK | An APK builds, and the owner has the steps to install and rebuild it |
| Phone test | The owner reports the results from their phone |

## Stage 5: Real receipts and final check

| Task | Done when |
| --- | --- |
| Security check | Each point in the design's Security section has a test or command result |
| 20 real receipts | Every wrong or missing total was visible on the Check screen before saving |
| Fixes the owner chooses | Each fix has a test that failed before it and passes after |
| README.md | It explains how to run, update, back up and restore the project |
