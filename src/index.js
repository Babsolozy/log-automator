require('dotenv').config();
const express = require('express');
const path = require('path');

const db = require('./config/database');
const { runDailyPipeline } = require('./scheduler/dailyCron');
const apiRouter = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ── API routes ─────────────────────────────────────────────────────────────
app.use('/api', apiRouter);

// ── Dashboard (static) ─────────────────────────────────────────────────────
app.use(express.static(path.join(__dirname, '../public')));

// Fallback: serve the dashboard for any non-API route (SPA-style)
app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(__dirname, '../public/index.html'));
    }
});

// ── Start ──────────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
    console.log(`=========================================`);
    console.log(`DSSP Log Automator running on port ${PORT}`);
    console.log(`Dashboard: http://localhost:${PORT}`);
    console.log(`=========================================`);

    const args = process.argv.slice(2);
    if (args.includes('--now')) {
        console.log('\n[!] Manual execution flag "--now" detected.');
        console.log('Waiting for database initialization to finish...\n');
        try {
            await db.ready;
            console.log('Triggering the daily pipeline immediately for manual testing...\n');
            await runDailyPipeline();
        } catch (err) {
            console.error('Failed to start manual pipeline run:', err.message);
        }
    }
});
