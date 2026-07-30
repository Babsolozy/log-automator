/**
 * Seeds the database with initial test data.
 * Checks for each agent individually to avoid duplicates.
 * @param {Object} db - The sqlite3 database instance
 */
function seedDatabase(db) {
    return new Promise((resolve, reject) => {
        const testAgents = [
            {
                agent: ["Adedamola Nurudeen", "nurudeen@example.com", "07041018730", "Nurudeen"],
                school: ["Logistics Driving School", "logisticlagosds@gmail.com", "Unity678"]
            },
            {
                agent: ["Seun", "seun@example.com", "08000000000", "seun"],
                school: ["Equity Driving School", "logisticlagosds@gmail.com", "your_password_here"] // Used Equity for variety, but same portal credentials
            }
        ];

        let pending = testAgents.length;
        if (pending === 0) return resolve();

        db.serialize(() => {
            testAgents.forEach((data) => {
                const email = data.agent[1];
                
                // Check if the agent already exists by email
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
