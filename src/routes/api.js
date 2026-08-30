const express = require('express');
const router = express.Router();
const db = require('../config/database');

// ── helpers ────────────────────────────────────────────────────────────────

function query(sql, params = []) {
    return new Promise((resolve, reject) =>
        db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows))
    );
}

function queryOne(sql, params = []) {
    return new Promise((resolve, reject) =>
        db.get(sql, params, (err, row) => err ? reject(err) : resolve(row))
    );
}

function run(sql, params = []) {
    return new Promise((resolve, reject) =>
        db.run(sql, params, function (err) { err ? reject(err) : resolve(this); })
    );
}

// ── GET /api/stats ─────────────────────────────────────────────────────────

router.get('/stats', async (req, res) => {
    try {
        const [totals, recentLogs] = await Promise.all([
            queryOne(`
                SELECT
                    COUNT(*)                                          AS total_candidates,
                    SUM(CASE WHEN status = 'CBT_ENROLLED' THEN 1 ELSE 0 END) AS cbt_enrolled,
                    SUM(CASE WHEN status = 'IN_PROGRESS'  THEN 1 ELSE 0 END) AS in_progress,
                    SUM(logs_completed)                               AS total_logs_submitted
                FROM tracked_candidates
            `),
            queryOne(`SELECT COUNT(*) AS count FROM execution_logs
                      WHERE log_date >= datetime('now', '-24 hours')`)
        ]);

        res.json({
            total_candidates:    totals.total_candidates    || 0,
            cbt_enrolled:        totals.cbt_enrolled        || 0,
            in_progress:         totals.in_progress         || 0,
            total_logs_submitted: totals.total_logs_submitted || 0,
            logs_last_24h:       recentLogs.count           || 0
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── GET /api/agents ────────────────────────────────────────────────────────

router.get('/agents', async (req, res) => {
    try {
        const agents = await query(`SELECT * FROM agents ORDER BY full_name`);

        // Attach schools and candidate counts to each agent
        const enriched = await Promise.all(agents.map(async (agent) => {
            const [schools, candidateStats] = await Promise.all([
                query(`SELECT id, school_name, portal_email FROM agent_schools WHERE agent_id = ?`, [agent.id]),
                queryOne(`
                    SELECT
                        COUNT(*) AS total,
                        SUM(CASE WHEN status = 'CBT_ENROLLED' THEN 1 ELSE 0 END) AS enrolled
                    FROM tracked_candidates WHERE agent_id = ?
                `, [agent.id])
            ]);
            return { ...agent, schools, candidate_total: candidateStats.total || 0, candidate_enrolled: candidateStats.enrolled || 0 };
        }));

        res.json(enriched);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── POST /api/agents ───────────────────────────────────────────────────────

router.post('/agents', async (req, res) => {
    const { full_name, email, phone, staff_tag } = req.body;
    if (!full_name || !email) return res.status(400).json({ error: 'full_name and email are required.' });

    try {
        const result = await run(
            `INSERT INTO agents (full_name, email, phone, staff_tag) VALUES (?, ?, ?, ?)`,
            [full_name, email, phone || '', staff_tag || '']
        );
        const agent = await queryOne(`SELECT * FROM agents WHERE id = ?`, [result.lastID]);
        res.status(201).json(agent);
    } catch (err) {
        if (err.message.includes('UNIQUE')) return res.status(409).json({ error: 'An agent with that email already exists.' });
        res.status(500).json({ error: err.message });
    }
});

// ── DELETE /api/agents/:id ─────────────────────────────────────────────────

router.delete('/agents/:id', async (req, res) => {
    try {
        await run(`DELETE FROM agents WHERE id = ?`, [req.params.id]);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── GET /api/agents/:id/schools ────────────────────────────────────────────

router.get('/agents/:id/schools', async (req, res) => {
    try {
        const schools = await query(
            `SELECT id, school_name, portal_email FROM agent_schools WHERE agent_id = ?`,
            [req.params.id]
        );
        res.json(schools);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── POST /api/agents/:id/schools ───────────────────────────────────────────

router.post('/agents/:id/schools', async (req, res) => {
    const { school_name, portal_email, portal_password } = req.body;
    if (!school_name || !portal_email || !portal_password)
        return res.status(400).json({ error: 'school_name, portal_email, and portal_password are required.' });

    try {
        const result = await run(
            `INSERT INTO agent_schools (agent_id, school_name, portal_email, portal_password_encrypted) VALUES (?, ?, ?, ?)`,
            [req.params.id, school_name, portal_email, portal_password]
        );
        const school = await queryOne(`SELECT id, school_name, portal_email FROM agent_schools WHERE id = ?`, [result.lastID]);
        res.status(201).json(school);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── GET /api/candidates ────────────────────────────────────────────────────

router.get('/candidates', async (req, res) => {
    const { agent_id, status } = req.query;
    let sql = `
        SELECT
            tc.*,
            a.full_name   AS agent_name,
            a.staff_tag,
            s.school_name
        FROM tracked_candidates tc
        JOIN agents       a ON a.id = tc.agent_id
        JOIN agent_schools s ON s.id = tc.school_id
        WHERE 1=1
    `;
    const params = [];
    if (agent_id) { sql += ` AND tc.agent_id = ?`;  params.push(agent_id); }
    if (status)   { sql += ` AND tc.status = ?`;     params.push(status); }
    sql += ` ORDER BY tc.logs_completed DESC`;

    try {
        res.json(await query(sql, params));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── GET /api/logs ──────────────────────────────────────────────────────────

router.get('/logs', async (req, res) => {
    const limit = Math.min(parseInt(req.query.limit) || 50, 200);
    try {
        res.json(await query(
            `SELECT * FROM execution_logs ORDER BY log_date DESC LIMIT ?`,
            [limit]
        ));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ── POST /api/pipeline/run ─────────────────────────────────────────────────
// Triggers an immediate pipeline run (same as --now flag, but via the API)

router.post('/pipeline/run', async (req, res) => {
    try {
        const { runDailyPipeline } = require('../scheduler/dailyCron');
        res.json({ success: true, message: 'Pipeline triggered. Check logs for progress.' });
        // Run after response is sent so the HTTP response isn't held open
        setImmediate(() => runDailyPipeline());
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
