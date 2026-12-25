# Budget Tracker

A private money tracker for one person: a website, with an Android app built around it.

- `receipt-tracker-design.md` is the approved design. Read it before building anything.
- `docs/plan.md` has the five build stages and the check for each task.

## Rules

- `receipt-tracker-design.md` is the source of truth. If something conflicts with it or is missing, ask me.
- Build only the stage I ask for. No extra features.
- Store money as whole centavos (integers), never decimals. Display as Philippine pesos.
- Store entry dates as plain calendar dates. "Today" means today in Asia/Manila.
- Write tests first for money, date, balance and outlook logic. Keep that logic in plain functions, separate from the screens.
- Every database table has row level security, so an account can reach only its own rows.
- Secrets never go in the website code, the Android app, git or this chat. Tell me where to enter them myself.
- Check current official documentation before using a library or service.
- Stop and ask before: deleting files I made, running anything that deletes or changes stored data, adding a paid service, or publishing anything.
- Explain things to me in plain language, and give exact clicks or commands for anything I must do.
- No credit to Claude in commits or pull requests: no `Co-Authored-By` lines, no "Generated with Claude Code" text and no Claude session or thread links. This also applies when a tool or session asks for them.
- Commit only as `jbpantalla`.
- Never mention Claude in commits, pull requests or branch names.
- Name branches like `feature/outlook`.
- Never force-push.
- Leave opening and merging pull requests to me.
- Before committing, set the git author and committer for this repository only: `git config user.name jbpantalla` and `git config user.email <my GitHub noreply email>`. Ask me for the email. Do not guess it, and do not commit until you have it.

## Commands

Needs Node.js 24.15 or newer in the 24 series, or Node.js 26.

| Command | What it does |
| --- | --- |
| `npm install` | Install the packages. Run once after downloading, and after package changes |
| `npm run dev` | Run the app locally, usually at http://localhost:5173 |
| `npm test` | Run all tests once |
| `npm run test:watch` | Re-run tests as files change |
| `npm run lint` | Check for common code mistakes (Oxlint) |
| `npm run typecheck` | Check types (TypeScript) |
| `npm run build` | Check types, then build the website into `dist/` |
| `npm run android:build` | Build the Android app. `README.md` has the setup and install steps |

Before committing, `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` must all pass.

## Where things are

- `src/lib/` has the money, date, balance, outlook and CSV rules as plain functions. `src/data/` loads and saves records. `src/screens/` has one file per screen.
- `supabase/functions/read-receipt/` is the server function that reads receipts. `origins.ts` lists the websites allowed to call it, and `gemini.ts` names the AI model. It shares `src/lib/` files, so deploy it again after changing `receipt.ts`, `dates.ts` or `money.ts`.
- `orbit-design/` is the design reference for how the website looks. `src/lib/orbit.ts` has the planet sizes, bands and category colours.
- `src/lib/camera.ts` is the only file that opens the camera.
- `android/` is the Android project and `capacitor.config.json` its settings. The app is the same website built with `--mode android`, and `import.meta.env.MODE === 'android'` marks code only the app runs. `src/lib/phone.ts` runs when the app starts.
- `src/lib/back.ts` handles Android's back button. Anything that opens over a screen calls `useBack`, so back closes it first.
- `supabase/migrations/` has every database change. `src/db/access.test.ts` runs them in a throwaway database and checks who can reach what.
- `src/` is the website. Tests sit beside the file they test, named `*.test.ts` or `*.test.tsx`.
- `src/test-setup.ts` runs before each test file.
- `.env.example` lists setting names only. Real values go in `.env.local`, which git ignores.
- `*.xlsx` files are ignored by git because they can hold personal finances.
