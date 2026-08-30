# Changelog

All notable changes to this project are documented here.

---

## [1.1.0] — 2026-08-30

### Contributor: TunmiDev (via external review)

---

### 🚨 Security

- **Removed committed SQLite database** (`data/dssp-log-automator.sqlite`) from version control. The file contained a real agent's full name, email address, phone number, and a plaintext DSSP portal password. These have been removed from the working tree. Git history purge (via `git filter-repo`) is required to fully expunge the data — see README for instructions.
- **Added `.gitignore`** to prevent `.env`, `data/*.sqlite`, and `node_modules/` from ever being committed again.
- **Removed hardcoded credentials from `seed.js`**. Real personal data (name, email, phone, portal password) was embedded directly in source code. The seed function now reads optional `SEED_*` environment variables instead and skips seeding entirely if `SEED_AGENT_EMAIL` is not set.

### 🐛 Bug Fixes

- **`authService.js` — false-positive login success**: A `302` redirect was being treated as a successful login regardless of where it redirected to. ASP.NET login forms return `302` for both success and failure (bad credentials redirect back to `/Account/Login`). The fix checks the `Location` response header and throws a clear error if the portal redirected back to the login page.
- **`scraperService.js` — pagination missing**: The trainee list was always fetched with `page=1`, silently dropping any candidates past the first 100 enrolled per school. The scraper now loops pages until a short page is returned (capped at 50 pages as a safety limit).
- **`index.js` — DB race condition on `--now`**: The manual run flag used `setTimeout(1500)` to "wait" for SQLite to be ready — a guess, not a guarantee. Replaced with `db.ready`, a promise exported from `database.js` that resolves only after table creation and seeding are both complete.

### ✨ Features

- **Dashboard UI** (`public/index.html`): A full browser-based dashboard served by the Express server. Includes a live candidate progress table (with per-candidate training thermometers), agent sidebar with filtering, stats chips, an execution log feed, an Add Agent form, and a Run Pipeline Now button.
- **REST API** (`src/routes/api.js`): Eight new endpoints backing the dashboard — stats, agents CRUD, school management, candidates (filterable), execution logs, and a pipeline trigger.
- **`src/index.js` updated**: Now mounts the API router at `/api` and serves the `public/` folder as static files.

### 🔧 Improvements

- **`dailyCron.js` — timezone pinned**: The cron job now runs at 08:00 `Africa/Lagos` time explicitly. Without this, deployments to non-Lagos servers (most cloud regions) would silently run at the wrong local time.
- **`package.json` — added `start` scripts**: `npm start` and `npm run start:now` added so the entry point is discoverable without reading source.
- **`database.js` — exports `db.ready`**: A promise that resolves once the database is initialised and seeded. Used by `index.js` to safely sequence the `--now` pipeline trigger.

---

## [1.0.0] — Initial release

- Automated DSSP portal login, trainee log submission, CBT enrollment, and email notifications via a daily cron job.
- SQLite-backed tracking of agents, schools, and candidate progress.
