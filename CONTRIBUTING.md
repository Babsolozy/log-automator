# Contributing to DSSP Log Automator

This document covers how to set up the project locally, what the codebase does, and what to check before submitting a pull request.

---

## What this project does

DSSP Log Automator is a Node.js service that automates daily training log submission and CBT enrollment for driving school agents on the [FRSC DSSP portal](https://dssp.frsc.gov.ng). It logs into each agent's school portal, scrapes enrolled trainees, posts training session logs on their behalf, and sends email notifications when candidates are ready for CBT enrollment. A scheduled cron job runs this pipeline every morning at 08:00 Africa/Lagos time.

---

## Project structure

```
log-automator/
├── public/                     # Dashboard UI (served as static files)
│   └── index.html
├── src/
│   ├── index.js                # Entry point: Express server + --now flag
│   ├── config/
│   │   ├── database.js         # SQLite connection, schema init, exports db.ready
│   │   └── seed.js             # Optional dev seed from SEED_* env vars
│   ├── routes/
│   │   └── api.js              # REST API backing the dashboard
│   ├── scheduler/
│   │   └── dailyCron.js        # node-cron job; calls runDailyPipeline()
│   └── services/
│       ├── authService.js      # DSSP portal login (Axios + cookie extraction)
│       ├── scraperService.js   # Trainee roster scraping (Cheerio, paginated)
│       ├── logService.js       # Log submission and CBT enrollment POSTs
│       └── notificationService.js  # Email notifications via Nodemailer
├── data/                       # SQLite database — gitignored, never committed
├── .env.example                # Environment variable reference
├── .gitignore
├── package.json
└── CHANGELOG.md
```

---

## Local setup

**Prerequisites:** Node.js 18+, npm.

```bash
# 1. Clone and install
git clone https://github.com/TunmiDev/log-automator.git
cd log-automator
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in your values (see .env.example for all required keys)

# 3. Start the server
npm start
# Dashboard: http://localhost:3000

# 4. Trigger the pipeline immediately (for testing)
npm run start:now
```

The SQLite database is created automatically in `data/` on first run. Do not commit the `data/` directory.

---

## Environment variables

All secrets live in `.env` — never in source code or committed files.

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default: `3000`) |
| `EMAIL_USER` | Yes | Gmail address used to send notifications |
| `EMAIL_PASS` | Yes | Gmail app password (not your account password) |
| `NOTIFICATION_EMAIL` | Yes | Address that receives pipeline reports |
| `SEED_AGENT_EMAIL` | No | If set, seeds a test agent from the `SEED_*` vars below |
| `SEED_AGENT_NAME` | No | Full name for the seeded test agent |
| `SEED_AGENT_PHONE` | No | Phone number for the seeded test agent |
| `SEED_STAFF_TAG` | No | Staff tag for the seeded test agent |
| `SEED_SCHOOL_NAME` | No | Driving school name for the seed |
| `SEED_PORTAL_EMAIL` | No | DSSP portal login email for the seed school |
| `SEED_PORTAL_PASSWORD` | No | DSSP portal password for the seed school |

---

## Security rules — read before committing

- **Never commit `.env`** or any file containing passwords, API keys, or personal data.
- **Never commit `data/*.sqlite`** — the database may contain real names, emails, and portal credentials of live agents.
- **Do not hardcode credentials** in any source file, including `seed.js`. All secrets go in `.env`.
- The column `portal_password_encrypted` in `agent_schools` currently stores credentials as plaintext. This should be replaced with proper AES encryption (key stored in `.env`) before this project handles data for more than one organisation.

If you accidentally commit sensitive data:
1. Rotate any exposed passwords immediately — changing the file does not remove it from git history.
2. Remove the file from history using `git filter-repo`:
   ```bash
   pip install git-filter-repo
   git filter-repo --path data/dssp-log-automator.sqlite --invert-paths --force
   git push --force
   ```

---

## Making changes

**Branch naming:** `fix/<short-description>` for bug fixes, `feat/<short-description>` for new features.

**Before opening a PR:**
- Run `node --check src/**/*.js` to catch syntax errors.
- Test the `--now` flag manually: `npm run start:now` — confirm the pipeline boots cleanly and logs sensible output.
- If you changed any API routes, test them against the dashboard UI in a browser.
- Update `CHANGELOG.md` with a summary of what you changed and why, under a new version heading.

**Commit style:** plain descriptive sentences, not one-word commits.
```
# Good
fix: authService now detects login failures from redirect Location header

# Avoid
fix stuff
update
wip
```

---

## Known limitations / open issues

- `portal_password_encrypted` is a misleading column name — the value is stored as plaintext. True encryption at rest is needed before wider deployment.
- Per-candidate errors inside `runDailyPipeline` bubble up to the school level, aborting all remaining candidates for that school. The inner candidate loop should have its own `try/catch`.
- No automated tests exist yet. Adding at least integration tests for `authService` (mock the portal) and `scraperService` (mock HTML responses) would prevent regressions.
- The dashboard auto-refreshes only once after triggering a pipeline run (8s delay). A polling mechanism or WebSocket connection would make the log feed genuinely live.
