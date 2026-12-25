# Budget Tracker: design

Date: 2026-12-23
Status: approved 2026-12-23

## Purpose

A private money tracker for one person. Scan a receipt or type an entry, and see how much money is left, where it went, and what the next months look like.

"Decided" marks what the owner asked for. Everything else is a proposed call and can be changed.

## Goals

- **Decided:** scan receipts with a built-in camera and log them automatically.
- **Decided:** log spending and cash received by hand.
- **Decided:** a website, with a mobile app built around it.
- **Decided:** personal use, one user.
- 3-month outlook based on the owner's cash flow spreadsheet (proposed).
- Same login and same records on the website and the phone.
- Typing an entry takes a few seconds.

## Not in version 1

Bank or GCash connections, budgets, shared accounts, scanning without internet, app store release.

## What would make it a failure

- Wrong totals saved without the owner noticing.
- Anyone else being able to see the records.
- Logging being slow enough that it gets skipped.

## Screens

**Home**

```
 December
 Balance        P3,680.00
 Received P9,400   Spent P5,720

 [ Scan ]  [ + Spent ]  [ + Received ]

 Food             P2,450
 Transport        P1,370
 Everything else  P1,900
 Next: Phone bill, 6 Jan, P140
 Recent entries ...
```

"Spent by category" always adds up to the month's Spent total. It shows the top categories, then one "Everything else" row for the rest. Tapping that row shows all categories.

**Scan:** open the camera or choose a photo, wait for the reading, then check it.

**Check:** store, date, total, category, paid with, and items. Doubtful fields are highlighted. Buttons: Retake, Save.

**Add entry:** Spent or Received, amount, date, category or source, paid with or received as, note.

**Outlook:** projected balance over 1 to 3 months, with a monthly table and the lowest point.

```
             Dec      Jan      Feb      Mar
 Opening   ...
 + Recurring in
 - Recurring out
 + One-time in
 - One-time out
 Ending    ...

 Lowest balance: P1,900 on 3 Feb
 Not counted: Tuition (no date)
```

**Plans:** add recurring items and one-time items that feed the outlook.

**Monthly overview:** spent, received and net for each month, with a year total. Filled from entries, not typed.

**History:** search; filter by month, category and type; edit; delete; open the receipt photo; export to CSV.

**Settings:** starting balance and its date, reserved amount, outlook length, categories, sign out.

## Rules

1. A scan never saves until the owner taps Save.
2. Balance = starting balance + received - spent, counting only entries dated on or after the starting balance date. The starting balance is the money actually held on that date. The date is today unless the owner changes it. Entries dated before it count in that month's Received and Spent totals but do not change the balance, and the app says so when one is saved.
3. Cash, GCash or card is a label on each entry. It does not split the balance. New entries default to cash.
4. Matching store, date and total triggers a duplicate warning. The owner can still save.
5. If the store, date or total cannot be read, the field stays empty. The app never fills in a guess.
6. If reading fails or there is no internet, the owner can type the entry and keep the photo attached.
7. Amounts are Philippine pesos, stored as whole centavos to avoid rounding errors.
8. Dates use Asia/Manila time.
9. Deleting an entry asks for confirmation and also deletes its photo.

### Scanning rules (decided 2026-12-23)

- A date such as 03/04/2026 is never guessed. If only one reading is today or earlier, it is filled in and highlighted. If both are possible, the date stays empty and the owner picks one before saving.
- Amounts may be written with ₱, P, Php or PHP. A printed zero such as Php-0.00 is read as zero.
- The server checks the total itself. It is highlighted, with the reason, in any of these cases. A highlight never blocks saving.
  - Every item amount was read, but they differ from the total by more than ₱1.
  - The total equals the cash handed over, and either the change is above zero or the items do not confirm the total.
  - The total equals the change, unless cash minus change also equals the total and the items confirm it.
  - Cash and change were both read, and cash minus change differs from the total by more than ₱1.
- The items confirm the total when there is at least one, every amount was read, and they add up to within ₱1 of it.
- An item line that is only a zero discount is dropped.
- If saving fails after the photo was uploaded and the owner cancels, the app tries to delete that photo.
- An entry whose photo is already gone says "Photo not available" and can still be deleted.
- A receipt keeps at most 200 items. Blank lines are dropped.
- Only the live site, localhost and the Android app (`https://localhost`) may call the reading function. The list is in one file.

### Outlook rules (from the spreadsheet)

10. The outlook starts today and runs 1 to 3 months.
11. Usable balance = balance - reserved amount (optional).
12. A recurring item has a description, day of month (1 to 31), in or out, amount, optional start and end dates, and notes. Day 31 means the last day of shorter months.
13. A one-time item has a description, date, in or out, amount and notes.

### Where the app improves on the spreadsheet

14. The lowest balance is checked day by day. The spreadsheet checks month ends only, so it can miss a mid-month shortfall.
15. Any planned item left out of the total is listed with the reason: no date, missing details, outside the period, overdue income, or skipped.
16. When a planned item happens, the owner matches it to a real entry, so it is not counted twice.
17. A planned item whose date passes without a match is shown as overdue instead of disappearing. An overdue payment counts as owed today. Overdue income is not counted until it arrives. A recurring item can only be overdue for dates from the day it was added. (Decided 2026-12-23)
18. The owner can skip one month of a recurring item. A skipped month is not counted or overdue, is listed as "Skipped", and can be undone. (Decided 2026-12-23)

Starting categories: Food, Groceries, Transport, School, Bills, Health, Shopping, Other.

## Approaches considered

| Approach | Trade-off | Result |
|---|---|---|
| Private page inside Claude | Fastest, but visible to anyone on the shared account | Not chosen |
| Website plus a mobile app around it | One set of screens for both; needs hosting and accounts | **Chosen by the owner** |
| Separate native Android app | Smoothest camera, but a second codebase | Not chosen |

## How it is built

| Part | Choice | Why |
|---|---|---|
| Website | React, TypeScript, Vite | One set of screens for web and phone |
| Mobile app | Capacitor, Android first | Wraps the same website and adds the phone's camera |
| Login, records, photos | Supabase | All three in one service with a free plan |
| Receipt reading | Gemini API | Reads images and has a free tier |
| Website hosting | Vercel | Simple hosting for this kind of site |

Flow: the photo is shrunk on the device and sent to a Supabase server function. The function calls the AI and returns the fields. The app shows them for checking, and Save writes the entry and photo.

The Android app is installed directly from an APK file.

## Data

- **entries:** id, owner, type (spent or received), amount in centavos, date, store or source, category, method (cash, GCash, card), note, photo path, created and updated times
- **entry_items:** entry id, name, quantity, amount in centavos
- **recurring_items:** id, owner, description, day of month, in or out, amount in centavos, start and end dates, notes
- **one_time_items:** id, owner, description, date, in or out, amount in centavos, notes
- **plan_matches:** the planned item, its due date and the entry that settled it. No entry means that month was skipped
- **scan_days:** owner, day in Manila, scans used. It enforces the limit of 50 a day
- **settings:** owner, starting balance in centavos, starting balance date, reserved amount, outlook length, categories

## Security

- Public sign-up is off. Only the owner's account exists.
- Database rules allow each account to read and write only its own rows.
- Receipt photos are in private storage and open through short-lived links.
- The AI key stays on the server and is never shipped in the website or app.
- The reading function rejects signed-out requests, oversized files and non-images, and has a daily scan cap.
- Text on a receipt is treated as data only, never as instructions to the AI or as page code.

## Limits to know about

- Supabase's free plan includes 500 MB of database and 1 GB of file storage. At about 300 KB per photo, that is roughly 3,000 receipts.
- Free Supabase projects can pause after about a week of low activity. Records are kept, but the project must be resumed by hand. The free plan has no automatic backups, so regular CSV exports matter.
- On Gemini's free tier, Google may use submitted content to improve its products. The paid tier does not.

## Build order

1. Login, manual entries, balance, history, monthly overview, CSV export
2. Plans and 3-month outlook
3. Receipt scanning on the website
4. Android app with camera
5. Test with at least 20 real receipts, including faded and crumpled ones

Each stage is usable by itself.

## Done when

- Entries added on the phone appear on the website, and the reverse.
- The balance matches a hand calculation on a test set, including edits and deletes.
- With the same inputs, the outlook's monthly figures match the spreadsheet's.
- A signed-out visitor and a second test account can read none of the records or photos.
- On the 20 receipts, every wrong or missing total is visible on the Check screen before saving.

## Phone

Android, confirmed by the owner. An iPhone version could reuse the same code, but building it needs a Mac.

## Left to the builder

Visual style, exact AI model, wording, and how files are organised.
