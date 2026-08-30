/**
 * Seeds the database with initial test data, if configured via environment variables.
 *
 * IMPORTANT: This file previously contained a hardcoded real agent name, email,
 * phone number, and a plaintext DSSP portal password. That data has been removed.
 * Never commit real credentials or personal data to source control.
 *
 * To seed a local dev agent, set these optional variables in your .env:
 *   SEED_AGENT_NAME, SEED_AGENT_EMAIL, SEED_AGENT_PHONE, SEED_STAFF_TAG,
 *   SEED_SCHOOL_NAME, SEED_PORTAL_EMAIL, SEED_PORTAL_PASSWORD
 *
 * If SEED_AGENT_EMAIL is not set, seeding is skipped entirely.
 *
 * @param {Object} db - The sqlite3 database instance
 */
function seedDatabase(db) {
    return new Promise((resolve, reject) => {
        const {
            SEED_AGENT_NAME,
            SEED_AGENT_EMAIL,
            SEED_AGENT_PHONE,
            SEED_STAFF_TAG,
            SEED_SCHOOL_NAME,
            SEED_PORTAL_EMAIL,
            SEED_PORTAL_PASSWORD
        } = process.env;

        if (!SEED_AGENT_EMAIL) {
            console.log('No SEED_AGENT_EMAIL configured. Skipping database seed.');
            return resolve();
        }

        const testAgents = [
            {
                agent: [SEED_AGENT_NAME || 'Test Agent', SEED_AGENT_EMAIL, SEED_AGENT_PHONE || '', SEED_STAFF_TAG || ''],
                school: [SEED_SCHOOL_NAME || 'Test Driving School', SEED_PORTAL_EMAIL || SEED_AGENT_EMAIL, SEED_PORTAL_PASSWORD || '']
            }
        ];

        let pending = testAgents.length;
        if (pending === 0) return resolve();

        db.serialize(() => {
            testAgents.forEach((data) => {
                const email = data.agent[1];

                db.get('SELECT id FROM agents WHERE email = ?', [email], (err, row) => {
                    if (err) {
                        console.error(`Error checking agent ${email}:`, err.message);
                        if (--pending === 0) resolve();
                        return;
                    }

                    if (!row) {
                        console.log(`Agent ${email} not found. Seeding...`);
                        const insertAgentQuery = `INSERT INTO agents (full_name, email, phone, staff_tag) VALUES (?, ?, ?, ?)`;

                        db.run(insertAgentQuery, data.agent, function (err) {
                            if (err) {
                                console.error(`Error seeding agent ${email}:`, err.message);
                                if (--pending === 0) resolve();
                                return;
                            }

                            const agentId = this.lastID;
                            const insertSchoolQuery = `INSERT INTO agent_schools (agent_id, school_name, portal_email, portal_password_encrypted) VALUES (?, ?, ?, ?)`;
                            const schoolData = [agentId, ...data.school];

                            db.run(insertSchoolQuery, schoolData, (err) => {
                                if (err) console.error(`Error seeding school for ${email}:`, err.message);
                                else console.log(`Successfully seeded agent and school for ${email}.`);

                                if (--pending === 0) resolve();
                            });
                        });
                    } else {
                        console.log(`Agent ${email} already exists. Skipping seed for them.`);
                        if (--pending === 0) resolve();
                    }
                });
            });
        });
    });
}

module.exports = seedDatabase;
