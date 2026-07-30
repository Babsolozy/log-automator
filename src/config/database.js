const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');
const seedDatabase = require('./seed');

const dbPath = process.env.DB_PATH || path.join(__dirname, '../../data/dssp-log-automator.sqlite');
const dataDir = path.dirname(dbPath);

if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        db.run('PRAGMA foreign_keys = ON');
        initTables();
    }
});

function initTables() {
    const agentsTable = `
        CREATE TABLE IF NOT EXISTS agents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            phone TEXT,
            staff_tag TEXT
        );
    `;

    const agentSchoolsTable = `
        CREATE TABLE IF NOT EXISTS agent_schools (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            agent_id INTEGER NOT NULL,
            school_name TEXT NOT NULL,
            portal_email TEXT NOT NULL,
            portal_password_encrypted TEXT NOT NULL,
            FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE CASCADE
        );
    `;

    const trackedCandidatesTable = `
        CREATE TABLE IF NOT EXISTS tracked_candidates (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            agent_id INTEGER NOT NULL,
            school_id INTEGER NOT NULL,
            trainee_id TEXT NOT NULL,
            candidate_name TEXT NOT NULL,
            logs_completed INTEGER DEFAULT 0,
            target_logs INTEGER DEFAULT 25,
            status TEXT DEFAULT 'IN_PROGRESS',
            FOREIGN KEY (agent_id) REFERENCES agents (id) ON DELETE CASCADE,
            FOREIGN KEY (school_id) REFERENCES agent_schools (id) ON DELETE CASCADE
        );
    `;

    const executionLogsTable = `
        CREATE TABLE IF NOT EXISTS execution_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            trainee_id TEXT NOT NULL,
            log_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            status TEXT NOT NULL,
            message TEXT
        );
    `;

    db.serialize(() => {
        db.run(agentsTable, (err) => { if (err) console.error("Error creating agents table:", err); });
        db.run(agentSchoolsTable, (err) => { if (err) console.error("Error creating agent_schools table:", err); });
        db.run(trackedCandidatesTable, (err) => { if (err) console.error("Error creating tracked_candidates table:", err); });
        db.run(executionLogsTable, (err) => { if (err) console.error("Error creating execution_logs table:", err); });
        
        // Seed database if empty
        seedDatabase(db).catch(err => console.error("Database seed failed:", err.message));
    });
}

module.exports = db;
