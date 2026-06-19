# Cority GovCon Scanner — Vercel + Supabase (standalone)

A fully self-contained web app. **No Google Apps Script, no Google Sheet.**
Vercel hosts the Cority-branded UI *and* runs the logic; Supabase is the database;
Vercel Cron runs it daily.

```
Browser ── index.html (Cority UI)
   │  POST /api/run        → pull SAM.gov → dedupe vs Supabase → insert new
   │  GET  /api/settings   → keywords/NAICS + counts
   │  GET  /api/opportunities → recent rows table
   └─ Vercel Cron (daily)  → GET /api/run
        ↳ Supabase (Postgres) · Slack webhook · Resend email
```

Everything runs server-side on Vercel, which *can* reach SAM.gov. Secrets live in
Vercel environment variables and never reach the browser.

---

## File map
```
vercel-app/
  index.html              # branded dashboard (form + Top-5 + recent table)
  api/run.js              # POST (UI) + GET (cron) → runs the scan
  api/settings.js         # GET settings + counts
  api/opportunities.js    # GET recent opportunities
  lib/config.js           # default NAICS + EHSQ keywords
  lib/sam.js              # SAM.gov fetch + field extraction
  lib/scan.js             # orchestration: fetch → relevance → dedupe → store → notify
  lib/supabase.js         # service-role DB client
  lib/slack.js            # Slack webhook
  lib/email.js            # Resend newsletter
  supabase/schema.sql     # tables + seed settings
  vercel.json             # daily cron
  package.json            # deps (@supabase/supabase-js, resend)
  .env.example            # env var template
```

---

## Step-by-step deploy

> I can't run these from this assistant environment (no outbound network here),
> so run them on your machine. ~15 minutes total.

### 1. Create the Supabase database
1. Go to **supabase.com** → New project (pick a region near you). Wait for it to provision.
2. **SQL Editor → New query** → paste all of `supabase/schema.sql` → **Run**.
   (Creates `opportunities`, `settings`, `runs`, `dedup_log` and seeds default keywords/NAICS.)
3. **Settings → API**, copy:
   - **Project URL** → this is `SUPABASE_URL`
   - **service_role** secret key → this is `SUPABASE_SERVICE_ROLE_KEY` (keep secret)

### 2. (Optional) Email + Slack
- **Resend:** sign up at resend.com, verify a sending domain, create an API key
  (`RESEND_API_KEY`). Set `MAIL_FROM` to a verified address and `MAIL_TO` to your inbox.
- **Slack:** create an Incoming Webhook (api.slack.com/apps → Incoming Webhooks) →
  `SLACK_WEBHOOK_URL`.

### 3. Deploy to Vercel
From a terminal:
```bash
npm i -g vercel
cd "C:\Users\vijay\OneDrive - Essar\Documents\Claude\Projects\Cority-SAM.gov Contracts\vercel-app"
vercel            # logs in via browser, links/creates the project, deploys a preview
```

### 4. Add environment variables
In **Vercel → your project → Settings → Environment Variables**, add (from `.env.example`):
- `SAM_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (required)
- `SLACK_WEBHOOK_URL`, `RESEND_API_KEY`, `MAIL_FROM`, `MAIL_TO` (optional)
- `APP_PASSWORD` (recommended — gates who can trigger a scan from the UI)
- `CRON_SECRET` (recommended — protects the daily cron endpoint)
- `PUBLIC_URL` (your deployed URL, used in the Slack message)

Then promote to production so the vars apply:
```bash
vercel --prod
```

### 5. Verify
1. Open the production URL. The form pre-fills from Supabase.
2. Set **Look-back** to e.g. `30`, click **Run scan** (enter `APP_PASSWORD` if prompted).
3. You should see new/duplicate/award counts, the Top-5, and the table fill in.
   Check Supabase `opportunities`, your Slack channel, and your email.
4. Set look-back back to `1`. The **daily cron** (in `vercel.json`, `0 6 * * *` UTC)
   now runs `/api/run` every morning automatically.

---

## Notes & gotchas
- **Cron time is UTC.** `0 6 * * *` = 6:00 AM UTC. Adjust in `vercel.json` for your zone.
- **Function timeout:** `api/run.js` is capped at 60s (Hobby max). Daily runs (look-back 1)
  stay well under it. For a large historical backfill, run a few times raising look-back
  gradually (e.g. 30 → 90), rather than 365 at once.
- **Dedup:** `notice_id` is the primary key; the app checks existing IDs before insert and
  logs skips to `dedup_log`, so nothing is stored twice.
- **Security:** the SAM key, Supabase service key, Resend key and Slack URL are server-only.
  `APP_PASSWORD` gates UI runs; for full lock-down enable Vercel **Deployment Protection**
  (Settings → Deployment Protection → Vercel Authentication).
- **Award data** (amount/awardee) only exists on `Award Notice` records — see
  `../SAM-API-Data-Reference.md`.
- **Logo:** swap the `.brand` markup in `index.html` for a real `logo.svg` when you have it.
