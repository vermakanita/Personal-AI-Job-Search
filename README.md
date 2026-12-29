# Personal AI Job Search & Application Management Platform — Phase 1 + 2 + 3 + 4/5

A personal, single-user job-search tracker: jobs, companies, recruiters, applications, email history, interviews,
reminders, resumes, and a dashboard — all backed by real data, with the duplicate-prevention and 2-follow-up rules
enforced on the server. **Phase 1** (manual tracker), **Phase 2** (Gmail integration: OAuth, sending, sync,
recruiter-reply detection, AI-assisted drafting), **Phase 3** (AI resume tailoring + Quick Apply), and **Phase 4/5**
(automated job discovery + AI auto-apply) are all implemented. See
[Phased roadmap](#phased-roadmap-what-is-and-isnt-built) for exactly what each phase covers.

## AI auto-apply — what it actually does

This is the headline feature: on a schedule (or on demand), the AI searches for jobs matching your profile, scores
each one, finds a genuine HR/recruiter email if one actually exists, and — if you've turned Automation on in Settings
— sends a personalized application through your connected Gmail with no review step. Two things are true at once:

1. **It really sends, automatically, with no approval queue** — not a demo, not a dry run, once you turn it on.
2. **It never fabricates anything to make that happen.** No invented recruiter email, no guessed `hr@company.com`
   pattern, no pretending a send succeeded when it didn't. A job without a real, found email is shown to you instead
   of being silently skipped or faked.

**Sources used:** the official [Adzuna job search API](https://developer.adzuna.com/) (free tier) — not scraping.
**Sources deliberately not used:** LinkedIn and Google Search scraping — both violate those platforms' terms and risk
your account being blocked; paste those links in manually instead and the rest of the pipeline (scoring, drafting,
sending, tracking) works the same way.

## Stack

- **Backend:** Node.js, Express, MongoDB/Mongoose, Zod validation, JWT auth (httpOnly cookie), `googleapis` (Gmail
  OAuth + API), AES-256-GCM token encryption, Jest + Supertest
- **Frontend:** React 18, Vite, React Router 7, TanStack Query, Tailwind CSS, Axios

## Project layout

```
backend/   Express API — models, controllers, services, routes, validators, scripts, tests
frontend/  React SPA — pages per module, a small shared API client per resource
```

## Prerequisites (Windows)

1. **Node.js 18+** (this was built and tested on Node 24). Check with `node --version`.
2. **MongoDB**, one of:
   - Local **MongoDB Community Server** — download from mongodb.com, then run `mongod --dbpath C:\data\db`
     (create that folder first: `mkdir C:\data\db`).
   - Or a free **MongoDB Atlas** cluster — use its `mongodb+srv://...` connection string instead.
3. No other paid service is required for Phase 1.

## Setup

### 1. Backend

```powershell
cd backend
npm install
copy .env.example .env
```

Edit `backend\.env`:
- `MONGODB_URI` — leave the local default, or paste your Atlas connection string.
- `JWT_SECRET` — generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- Leave Gmail/AI variables blank — they're for later phases and are not read in Phase 1.

Run it:

```powershell
npm run dev
```

This starts the API on `http://localhost:5000`. Health check: `http://localhost:5000/api/health`.

### 2. Frontend

```powershell
cd frontend
npm install
npm run dev
```

Opens on `http://localhost:5173`. It talks to the API at `http://localhost:5000/api` by default (override with a
`VITE_API_URL` env var if needed).

### 3. First login

The app has exactly one account. Open `http://localhost:5173`, choose **"Create the owner account"**, and register.
`POST /api/auth/register` only succeeds once — before any user exists — and returns `403` forever after, so there is
never an open public signup endpoint.

### 4. Phase 2: Gmail integration setup

Gmail integration needs a Google Cloud project. Without it, the app still works exactly like Phase 1 — email
send/sync endpoints just respond with a clear "not configured" message instead of pretending to work.

**a. Create the OAuth credentials**

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and create a project (or pick an existing one).
2. **APIs & Services → Library** → search "Gmail API" → **Enable**.
3. **APIs & Services → OAuth consent screen**:
   - User type: **External** (unless you have a Google Workspace org to restrict to **Internal**).
   - Fill in the app name, your email as support/contact.
   - Scopes: you don't need to add any here — the app requests them directly (see below).
   - **Test users**: add your own Gmail address. While the app is in "Testing" mode (the default, and fine for
     personal use), only test users you list can complete the consent screen.
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**.
   - **Authorized redirect URIs** — add exactly:
     ```
     http://localhost:5000/api/integrations/gmail/callback
     ```
     (must match `GOOGLE_REDIRECT_URI` in `.env` exactly, including the path.)
5. Copy the generated **Client ID** and **Client secret**.

**b. Configure the backend**

In `backend\.env`:
```env
GOOGLE_CLIENT_ID=<your client id>.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=<your client secret>
GOOGLE_REDIRECT_URI=http://localhost:5000/api/integrations/gmail/callback
TOKEN_ENCRYPTION_KEY=<generate with the command below>
```
Generate the encryption key (encrypts your Gmail tokens at rest — never stored as plaintext):
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Restart the backend (`npm run dev` picks up the new `.env` on restart).

**c. Connect your account**

1. Open the app → **Settings** → **Integrations** → **Connect Gmail**.
2. Sign in and approve the consent screen (you'll see an "unverified app" warning — this is expected for a personal
   project in Testing mode; click **Advanced → Go to (app name) (unsafe)** to proceed. This is your own app, with
   your own credentials, connecting to your own account — "unverified" just means Google hasn't put it through
   their public-app review, which isn't needed here).
3. You'll land back on Settings showing **Connected** with your Gmail address.

**Scopes requested** (minimum needed): `gmail.send` (send mail) and `gmail.readonly` (read mail, to sync
replies/sent copies). Nothing broader (`gmail.modify`, full account access) is ever requested.

**d. Test it**

- **Settings → Integrations → Sync now**: pulls recent messages tied to applications you already have recruiters
  for; new activity should show up in the Email Center.
- From an **application's detail page → Compose**, or **Send follow-up**: with Gmail connected, this actually sends
  through your account (shown as "Gmail is connected" in the composer); without it, it just records a manual entry
  exactly like Phase 1.
- **Email Center → Unmatched** tab: any synced message that couldn't be confidently tied to an application (PRD
  Phase 2 rule — never guessed) lands here for you to link manually.

**e. AI-assisted drafting (optional, part of Phase 2)**

Two providers are supported — pick one:

- **Anthropic (paid, no free tier):**
  ```env
  AI_PROVIDER=anthropic
  AI_API_KEY=<your Anthropic API key>
  ```
  Get a key at [platform.claude.com](https://platform.claude.com/) — requires a minimum $5 credit purchase, billed
  per token used (Haiku 5.5, the default model, is the cheapest tier: $0.10 / $0.50 per million input/output tokens).

- **Google Gemini (genuinely free tier, no card needed):**
  ```env
  AI_PROVIDER=gemini
  AI_API_KEY=<your Gemini API key>
  ```
  Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) — no payment method required for the
  free tier. It's rate-limited (requests per minute/day) rather than spend-limited, which easily covers this app's
  low volume (one short call per discovered job, one per email drafted). The default model
  (`gemini-3.5-flash-lite`) is both free and live-verified working — a few of the other free Gemini models
  (`gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-helium`, `gemini-4-hydrogen`) returned a transient "high demand"
  503 when this was last checked, so this one was picked for being responsive, not just listed as free. Check
  [aistudio.google.com/docs/pricing](https://aistudio.google.com/docs/pricing) if you want to confirm or change it,
  since free-tier model availability shifts over time; override with `AI_MODEL=` in `.env` if so.

With either set, the **✨ AI draft** button in the email composer drafts a subject/body from your real profile + the
job/company/recruiter data only — it never invents a skill, employer, or recruiter detail, and always shows what's
missing instead of guessing. Without a key, that button responds `501` instead of fabricating a draft.

**Background sync limitation**: `GMAIL_SYNC_INTERVAL_MINUTES` (default 15) only runs while the Node process stays
alive — see "Deployment notes" below. Use **Sync now** for an on-demand sync regardless.

### 5. Phase 4/5: AI job discovery & auto-apply setup

**a. Get a free Adzuna API key**

1. Go to [developer.adzuna.com](https://developer.adzuna.com/) → **Register** (free).
2. Confirm your email, then go to your **Dashboard** → you'll see your **Application ID** and **Application Keys**.
3. Add both to `backend\.env`:
   ```env
   ADZUNA_APP_ID=<your app id>
   ADZUNA_APP_KEY=<your app key>
   ADZUNA_COUNTRIES=all
   ```
   `ADZUNA_COUNTRIES` searches worldwide (all 19 countries Adzuna's API supports) by default. Set it to a
   comma-separated subset (e.g. `in,us,gb`) to narrow the search. Each run makes one call per target role per
   country, so three roles worldwide is 57 calls — once a day would exceed the free ~1,000 calls/month.
4. Restart the backend.

**b. Turn on automation (off by default)**

1. **Settings → AI auto-apply** → toggle **Automatically send applications** on.
2. Set your **daily send cap** (default 10) and **minimum match score** (default 70) — these are the only safety
   limits; there is no per-email review step once this is on, by design.
3. Make sure your **target roles** and **preferred locations** in Settings are accurate — that's what's searched.
4. AI drafting (`AI_API_KEY`, see step 4 above) must also be configured, or auto-apply will find jobs and HR emails
   but hold off on sending (shown as "not attempted: AI drafting not configured" on the job).

**c. Use it**

- **AI Job Discovery** (left sidebar) → **Run now** for an on-demand cycle, or let the background scheduler run it
  automatically every `DISCOVERY_INTERVAL_MINUTES` (default 1440 = once/day — see the
  quota note in step a before searching many roles or countries). Scoring is paced for Gemini's free tier, so a run
  takes about 5 seconds per new job.
- The **Discovered jobs** tab shows every job found, its match score, and exactly what happened: applied, HR email
  missing, skipped (low match/duplicate/cap reached), or failed.
- The **Run history** tab shows every cycle's full counts — nothing about "how many jobs did it find, how many did
  it email" is ever a guess.
- Jobs with no genuine HR email found show up for you to review/apply manually from the Jobs page — they are never
  silently dropped.

**Realistic expectation:** most structured job-board postings route applicants through an "Apply" button, not a
direct email, so the HR-email-discovery step will find one for a minority of postings. That is not a corner cut —
it's what's actually in the data, and it's why "jobs without one get shown to you" exists as a first-class outcome,
not a fallback error path.

### 6. Phase 3: Quick Apply (AI resume tailoring for a specific job you found yourself)

For a job you found yourself (not via AI discovery) where you already have the HR's email - paste it in instead of
waiting for a daily search cycle:

1. Upload a resume first (**Resumes** page) - PDF or DOCX. Text is extracted automatically on upload.
2. Go to **Quick Apply** (left sidebar).
3. Paste the job title, company, the job post/requirement text, and the HR's email.
4. Submit. AI reads your real resume's extracted text, tailors a new resume PDF to this specific job (reordering and
   re-emphasizing only what's genuinely already in your resume - never inventing a skill or achievement), drafts a
   personalized application email, and sends both through your connected Gmail immediately.

Requires: a resume already uploaded with readable text, Gmail connected, and AI configured (either provider). If a
job/application for this same company+title already exists, you'll be asked to confirm before it creates a second
one - the hard "no silent duplicate applications" rule applies here too.

### 7. (Optional) Pre-fill your profile from the PRD

The PRD states your real candidate profile (skills, target roles, current role, etc. — section 2.1–2.3). Instead of
typing all of that into Settings by hand, run:

```powershell
cd backend
npm run seed
```

This fills in **only the blank fields** of your profile with what the PRD says about you. It never overwrites
anything you've already edited in Settings, and it is not "demo data" — it's your own stated information. Production
otherwise starts completely empty, as required.

## Running tests

```powershell
cd backend
npm test
```

76 tests across 18 suites, covering every rule in PRD section 15 plus Phase 2 section 12: duplicate job/application
detection, the 2-follow-up cap (including that a *failed* attempt still counts, so retries can't be used to bypass
the cap, and that the cap is checked *before* ever calling the Gmail API), follow-ups stopping on recruiter reply /
interview scheduled (both logged manually and detected by sync), failed emails never being marked "sent", OAuth
tokens stored encrypted (never plaintext), Gmail sync matching/idempotency/unmatched-email handling, automated job
discovery + auto-apply (never fabricating an HR email, respecting the daily cap and match threshold, never sending
when automation is off), dashboard math against known data, and the historical-import script being idempotent. Tests
run against an in-memory MongoDB (`mongodb-memory-server`) with Google/AI/Adzuna network calls mocked, so they need
no running `mongod`, no real credentials, and touch no real data.

## Historical data import

`backend/src/scripts/importHistorical.js` reads a JSON file (see
`backend/src/scripts/data/historical-import.example.json` for the shape) and imports it as Applications/Companies/Jobs.

```powershell
cd backend
npm run migrate:preview              # dry run — writes nothing, prints/saves a report
npm run migrate:commit               # actually writes, after taking a JSON backup first
```

**I did not have your actual historical tracker/log content in this conversation**, so no real historical rows have
been imported — only the generic tool exists. When you're ready, put your verified data (checked against your old
tracker and Gmail) into `backend/src/scripts/data/historical-import.json` (gitignored) and run the preview first. The
importer:
- never guesses an unmapped status — it flags it `needsReview` and leaves it out entirely;
- is idempotent (re-running the same file does not duplicate records);
- never decreases an existing follow-up count or regresses a status that's already further along;
- writes a timestamped backup + report to `backend/uploads/import-reports/` before any `--commit` write.

## Environment variables

See `backend/.env.example`. Nothing there is a real secret — copy it to `.env` and fill in your own.

## Deployment notes (for later)

- **Simplest (one free Render web service):** in production the backend also serves `frontend/dist`, so the app and API
  share one URL, which the `sameSite=lax` login cookie needs. Leave Root Directory blank and use:
  - Build: `npm ci --include=dev --prefix frontend && npm run build --prefix frontend && npm ci --prefix backend`
  - Start: `npm start --prefix backend`
  - Env: your `.env` values except `PORT`, plus `NODE_ENV=production`, `VITE_API_URL=/api`,
    `CLIENT_URL=https://<app>.onrender.com` and a matching `GOOGLE_REDIRECT_URI`
- **Resume files** are stored in MongoDB, so they survive restarts. Copy files uploaded before this change with
  `npm run migrate:resumes` in `backend/` (local files are kept).
- **Frontend (hosted separately):** any static host (Vercel, Netlify) — `npm run build` in `frontend/` produces `dist/`.
- **Backend:** any Node host (Render, Railway, etc.). Set the same env vars as `.env.example`, pointing
  `MONGODB_URI` at Atlas and `CLIENT_URL` at your deployed frontend URL.
- **Scheduled automation** (Gmail sync, job discovery/auto-apply): do not rely on a free-tier host that sleeps or
  kills background workers - both schedulers are in-process `setInterval`s and stop the moment the process does. Use
  an external cron/scheduler service that hits `/api/integrations/gmail/sync` and `/api/discovery/run-now`, or a
  paid always-on tier.
- Set `NODE_ENV=production` so cookies are marked `secure` (requires HTTPS).

## Troubleshooting

- **`MongooseServerSelectionError: Could not connect to any servers in your MongoDB Atlas cluster` / a raw TCP
  connection to a `*.mongodb.net` shard host times out:** your current public IP isn't on Atlas's Network Access
  list (IPs can change - a new network, a VPN, or just your ISP reassigning one). Fix in Atlas: **Network Access →
  Add IP Address → Add Current IP Address**, or **Allow Access from Anywhere (0.0.0.0/0)** for a personal project.
  Takes effect within ~30 seconds.
- **`querySrv ECONNREFUSED _mongodb._tcp....mongodb.net` on startup with an Atlas `mongodb+srv://` URI:** this is a
  known Windows + Node.js quirk, not a credentials problem — `nslookup` can resolve the record fine while Node's own
  resolver can't, usually because the machine's configured DNS is IPv6/link-local. `backend/src/config/db.js`
  already points Node's resolver at public DNS (`8.8.8.8`, `1.1.1.1`) whenever the URI uses `mongodb+srv://`, which
  fixes it without touching your system's network settings. If it still fails, try the "Standard connection string"
  (non-SRV) option from Atlas's Connect dialog instead.

## Known limitations / accepted risk

- `mongoose`'s own bundled MongoDB driver carries two advisories (SRV-redirect and OIDC-confusion handling) that a
  newer driver fixes; upgrading to Mongoose 9 was tried and reverted because it breaks the test harness's connection
  handshake against `mongodb-memory-server` outright (a real, reproduced incompatibility, not a theoretical one).
  Both advisories need either a spoofed DNS response or OIDC auth (which this app never uses) to matter in practice,
  and Node's resolver is already pointed at trusted public DNS. `nodemon`'s bundled `minimatch` has a moderate
  dev-only advisory. None of this ships to production or is reachable by a request; frontend runtime deps audit at
  0 vulnerabilities.
- Resume text extraction and AI resume tailoring are **not implemented** — AI job matching, email drafting, and
  reply classification all are. Resume upload/versioning/primary-selection itself is fully working.
- Gmail message threading on send uses the `threadId` + matching-subject approach (reliable per Gmail's own API
  behavior) rather than full `References`/`In-Reply-To` RFC822 header threading, since we don't yet capture the
  original message's RFC822 `Message-ID` header. Good enough for keeping a conversation together; not bulletproof
  for every mail client.
- Background schedulers (Gmail sync, job discovery) are simple in-process `setInterval`s - see "Deployment notes"
  below, same hosting caveat as any other background job on a free tier that sleeps. The discovery schedule is a
  fixed interval (default ~4x/day) rather than clock-aligned times (e.g. exactly 09:00/14:00/18:00/20:00), which was
  a deliberate simplification to avoid more complex scheduling logic for an equivalent daily frequency.
- HR email discovery only finds an email for postings that actually contain one, or whose company already has an
  official career page on file - most ATS-routed postings have neither, so those jobs correctly show "HR email
  missing" rather than being applied to. This is the real shape of the data, not a shortcut.
- I could not click through the UI in an actual browser from this environment (no browser-automation tool is
  available here) — verified via the automated test suite, production builds, and live checks against the running
  backend and a real connected Gmail account (including two real bugs found and fixed this way - see below).
  **Please click through Discovery/Settings/Compose yourself** and tell me if anything looks wrong.

## Bugs found via live testing against the real connected Gmail account (fixed)

- Gmail's search API has no `threadId:` operator - "continue a thread I already track" silently found nothing since
  the feature was built. Fixed by switching to the correct `threads.get` call.
- When a recruiter's email happened to equal the connected account's own address, sync's `from:X OR to:X` search
  became "match nearly everything in the mailbox" - it actually pulled in one unrelated real email during testing
  (found and deleted immediately). Fixed by excluding the account's own address from that search.
- Adzuna's own `UNSUPPORTED_COUNTRY` error response revealed the real supported-country list differs from what was
  initially hardcoded (no `gr`/`ru`; does include `be`/`ch`) - found by running a real worldwide search, not from
  docs. Fixed, and the two missing countries (`be`, `ch`) were individually re-verified live against the real API.
- `pdf-parse` v2 (used for resume text extraction) has a completely different API than the classic v1 package (a
  `PDFParse` class with `getText()`, not a single exported function) - found immediately by actually calling it, not
  by trusting the package name. `pdfkit` (resume PDF generation) and `pdf-parse` both depend on ESM-only code (one
  even uses dynamic `import()`/`import.meta` inside pdfjs-dist) that plain Node loads fine but Jest's CommonJS loader
  cannot - both are mocked in Jest and were instead verified for real via standalone Node scripts (see
  `tests/resumeTextExtractor.test.js`'s own comment and the fixture under `tests/fixtures/`).
- Quick Apply's job record was being marked `applied` in memory but the `.save()` call was missing - a Jest
  integration test caught it immediately (expected `applied`, got the unsaved default `discovered`).

All of these now have dedicated regression tests.

## Phased roadmap (what is and isn't built)

- **Phase 1:** full manual CRUD tracker, dashboard, duplicate prevention, 2-follow-up cap, resumes,
  interviews/questions, reminders, historical-import tooling. **Done and tested.**
- **Phase 2 — Gmail integration:** OAuth connect/disconnect, actually sending through Gmail, background + on-demand
  sync, recruiter-reply detection, an Unmatched Emails section, AI-assisted email drafting. **Done, tested, and
  live-verified against a real connected account.**
- **Phase 4/5 — AI job discovery & auto-apply:** official job-board API search, AI match scoring, genuine (never
  guessed) HR email discovery, fully automatic Gmail sending (gated behind an off-by-default toggle + daily cap +
  match threshold), and a full discovery/apply history view. **Done and tested.** LinkedIn/Google-Search scraping
  deliberately not built - see "AI auto-apply" section above.
- **Phase 3 — AI resume tailoring + Quick Apply:** paste a job post and an HR email (**Quick Apply** in the sidebar) -
  AI reads your real, already-uploaded resume (PDF/DOCX text extraction), tailors a new resume PDF to that job using
  only facts already in it (never invents a skill or achievement), drafts a personalized application email, and
  sends both through your connected Gmail, automatically. **Done and tested** (including a real live run against the
  actual Gemini key and a real generated/re-extracted PDF - see "Bugs found via live testing" below). Requires a
  resume already uploaded (Resumes page) and Gmail connected (an attachment can only ever be really sent, never
  manually "recorded" as sent).
- **Phase 6 — Advanced assistant/reporting:** not built.

## Integrations that need credentials

| Integration | Env vars | Status |
|---|---|---|
| Gmail (Google OAuth) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `TOKEN_ENCRYPTION_KEY` | **Connected** (see Settings) |
| AI provider (matching/drafting/auto-apply) | `AI_PROVIDER=anthropic` or `gemini`, `AI_API_KEY` | Implemented, not configured yet — Gemini's free tier (no card) or Anthropic (paid) both work, see setup section above |
| Job search provider (Adzuna) | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | **Connected** (worldwide, 19-country search) |

Until the latter two are set, the relevant endpoints return a clear `501 Not implemented yet` rather than pretending to work.

## API reference

See [`backend/API_REFERENCE.md`](backend/API_REFERENCE.md) for the full endpoint list.
