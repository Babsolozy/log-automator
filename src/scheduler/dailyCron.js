const cron = require('node-cron');
const db = require('../config/database');
const { scrapeTraineesByTag } = require('../services/scraperService');
const { postDSSPTrainingLog, triggerCBTEnrollment, updateCandidateProgress } = require('../services/logService');
const { sendCBTEnrollmentNotification, sendDailyLogNotification } = require('../services/notificationService');
const { authenticateDSSP } = require('../services/authService');

// Helper to delay execution (prevents rate limiting)
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Random delay between 3-5 seconds
const randomDelay = () => delay(Math.floor(Math.random() * 2000) + 3000);

// --- DB Helpers ---
function getActiveAgents() {
    return new Promise((resolve, reject) => {
        db.all(`SELECT * FROM agents`, [], (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

function getAgentSchools(agentId) {
    return new Promise((resolve, reject) => {
        db.all(`SELECT * FROM agent_schools WHERE agent_id = ?`, [agentId], (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

function getCandidate(traineeId) {
    return new Promise((resolve, reject) => {
        db.get(`SELECT * FROM tracked_candidates WHERE trainee_id = ?`, [traineeId], (err, row) => {
            if (err) return reject(err);
            resolve(row);
        });
    });
}

function upsertCandidate(agentId, schoolId, candidate) {
    return new Promise((resolve, reject) => {
        db.get(`SELECT id, logs_completed FROM tracked_candidates WHERE trainee_id = ?`, [candidate.traineeId], (err, row) => {
            if (err) return reject(err);
            if (row) {
                // If we want to strictly sync the scraped sessionCount from the portal, we can update it here.
                // However, our local DB is the source of truth for logs we trigger. 
                // We'll update the name just in case it changed.
                db.run(
                    `UPDATE tracked_candidates SET candidate_name = ? WHERE trainee_id = ?`,
                    [candidate.candidateName, candidate.traineeId],
                    (err) => err ? reject(err) : resolve(row.id)
                );
            } else {
                // Insert new candidate
                db.run(
                    `INSERT INTO tracked_candidates (agent_id, school_id, trainee_id, candidate_name, logs_completed, status) VALUES (?, ?, ?, ?, ?, 'IN_PROGRESS')`,
                    [agentId, schoolId, candidate.traineeId, candidate.candidateName, candidate.sessionCount],
                    function(err) {
                        if (err) return reject(err);
                        resolve(this.lastID);
                    }
                );
            }
        });
    });
}

/**
 * Main pipeline logic that runs daily.
 */
async function runDailyPipeline() {
    console.log(`\n[${new Date().toISOString()}] Starting daily DSSP log automation pipeline...`);
    
    try {
        const agents = await getActiveAgents();
        
        for (const agent of agents) {
            console.log(`Processing Agent: ${agent.full_name} (Tag: ${agent.staff_tag})`);
            const schools = await getAgentSchools(agent.id);
            
            for (const school of schools) {
                console.log(`  Processing School: ${school.school_name}`);
                
                try {
                    // Authenticate and get session cookie
                    const sessionCookie = await authenticateDSSP(school.portal_email, school.portal_password_encrypted);
                    await randomDelay();
                    
                    // Scrape candidates for this agent's tag
                    const candidates = await scrapeTraineesByTag(sessionCookie, agent.staff_tag);
                    console.log(`    Found ${candidates.length} candidates matching tag "${agent.staff_tag}".`);
                    
                    for (const candidate of candidates) {
                        // Store or update candidate in DB
                        await upsertCandidate(agent.id, school.id, candidate);
                        
                        // Fetch current DB state for candidate
                        const dbCandidate = await getCandidate(candidate.traineeId);
                        
                        if (dbCandidate.status === 'CBT_ENROLLED') {
                            console.log(`      -> Candidate ${candidate.candidateName} is already enrolled for CBT. Skipping.`);
                            continue;
                        }
                        
                        if (dbCandidate.logs_completed < 25) {
                            console.log(`      -> Initializing log sequence for ${candidate.candidateName} (Starting logs: ${dbCandidate.logs_completed}/25)`);
                            
                            // Post log to DSSP
                            await postDSSPTrainingLog(sessionCookie, candidate.traineeId);
                            
                            // Update DB count and mark CBT if reached 25
                            await updateCandidateProgress(candidate.traineeId); 
                            
                            await randomDelay();
                            
                            // Re-fetch to see if they just reached 25 after this run
                            const updatedCandidate = await getCandidate(candidate.traineeId);
                            if (updatedCandidate.logs_completed >= 25 && updatedCandidate.status === 'CBT_ENROLLED') {
                                console.log(`[CBT ENROLLMENT] Enrolled ${candidate.candidateName} for CBT (Logs: 25)`);
                                await triggerCBTEnrollment(sessionCookie, candidate.traineeId);
                                await sendCBTEnrollmentNotification(agent, candidate.candidateName);
                                await randomDelay();
                            } else {
                                // Just a standard daily log
                                console.log(`[DAILY LOG] Submitted log for ${candidate.candidateName} (Current logs: ${updatedCandidate.logs_completed}/25)`);
                                await sendDailyLogNotification(agent, candidate.candidateName, updatedCandidate.logs_completed);
                            }
                        } else if (dbCandidate.logs_completed >= 25 && dbCandidate.status !== 'CBT_ENROLLED') {
                            // Edge case: Candidate reached 25 logs but status wasn't updated or enrollment failed previously
                            console.log(`[CBT ENROLLMENT] Enrolled ${candidate.candidateName} for CBT (Logs: 25)`);
                            
                            await triggerCBTEnrollment(sessionCookie, candidate.traineeId);
                            
                            // Manually update status to CBT_ENROLLED
                            db.run(`UPDATE tracked_candidates SET status = 'CBT_ENROLLED' WHERE trainee_id = ?`, [candidate.traineeId]);
                            
                            await sendCBTEnrollmentNotification(agent, candidate.candidateName);
                            await randomDelay();
                        }
                    }
                } catch (schoolError) {
                    console.error(`  [ERROR] Failed processing school ${school.school_name}:`, schoolError.message);
                }
            }
        }
        
        console.log(`[${new Date().toISOString()}] Pipeline run completed successfully.\n`);
    } catch (error) {
        console.error('Error running daily pipeline:', error);
    }
}

// Schedule the task to run every day at 08:00 AM, Africa/Lagos time.
// Without an explicit timezone, node-cron uses the host machine's local time,
// so deploying to a server in a different timezone silently shifts the run time.
cron.schedule('0 8 * * *', () => {
    console.log('Running scheduled daily pipeline (08:00 AM Africa/Lagos)');
    runDailyPipeline();
}, {
    timezone: 'Africa/Lagos'
});

module.exports = {
    runDailyPipeline
};
