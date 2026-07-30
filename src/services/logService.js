const axios = require('axios');
const qs = require('qs');
const db = require('../config/database');

/**
 * Posts a training log to the DSSP portal.
 * 
 * @param {string} sessionCookie - The active session cookie for authentication.
 * @param {string} traineeId - The ID of the trainee to log.
 * @param {string} [logDate] - The date of the log (YYYY-MM-DD). Defaults to today's date if not provided.
 * @returns {Promise<Object>} An object indicating success and containing the response data.
 */
async function postDSSPTrainingLog(sessionCookie, traineeId, logDate) {
    try {
        const url = 'https://dssp.frsc.gov.ng/Trainee/LogTraining';
        
        const dateToUse = logDate || new Date().toISOString().split('T')[0];

        const formData = qs.stringify({
            'LogDetails[TraineeId]': traineeId,
            'LogDetails[TrainingDate]': dateToUse,
            'LogDetails[InstructorId]': '1', // Default instructor ID
            'LogDetails[TrainingOptionId]': '1' // Default training option
        });

        const headers = {
            'Cookie': sessionCookie,
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/javascript, */*; q=0.01',
            'X-Requested-With': 'XMLHttpRequest' // Standard for AJAX forms
        };

        const response = await axios.post(url, formData, { headers });
        return { success: true, response: response.data };
    } catch (error) {
        console.error(`Error posting training log for ${traineeId}:`, error.message);
        throw error;
    }
}

/**
 * Triggers CBT enrollment for a candidate.
 * 
 * @param {string} sessionCookie - The active session cookie for authentication.
 * @param {string} traineeId - The ID of the trainee.
 * @returns {Promise<Object>} An object indicating success.
 */
async function triggerCBTEnrollment(sessionCookie, traineeId) {
    try {
        const url = `https://dssp.frsc.gov.ng/CBT/Enroll?TraineeId=${traineeId}`;
        
        const headers = {
            'Cookie': sessionCookie,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': '*/*'
        };

        const response = await axios.get(url, { headers });
        
        // Ensure the HTTP response body is fully executed/consumed by the server connection
        const responseBody = response.data; 
        
        console.log(`CBT Enrollment triggered for ${traineeId}. Response status: ${response.status}. Body size: ${responseBody ? responseBody.length : 0} bytes.`);
        return { success: true, responseData: responseBody };
    } catch (error) {
        console.error(`Error triggering CBT enrollment for ${traineeId}:`, error.message);
        throw error;
    }
}

/**
 * Helper function to increment a candidate's log count and update their status if they reach the target.
 * 
 * @param {string} traineeId - The ID of the trainee in the database.
 * @returns {Promise<boolean>} True if the operation was successful.
 */
function updateCandidateProgress(traineeId) {
    return new Promise((resolve, reject) => {
        const incrementQuery = `UPDATE tracked_candidates SET logs_completed = logs_completed + 1 WHERE trainee_id = ?`;
        
        db.run(incrementQuery, [traineeId], function (err) {
            if (err) {
                console.error(`Database error incrementing logs for ${traineeId}:`, err.message);
                return reject(err);
            }
            
            // Fetch the updated count to check if target (25) is reached
            db.get(`SELECT logs_completed FROM tracked_candidates WHERE trainee_id = ?`, [traineeId], (err, row) => {
                if (err) {
                    console.error(`Database error fetching logs_completed for ${traineeId}:`, err.message);
                    return reject(err);
                }

                if (row && row.logs_completed >= 25) {
                    // Update status to CBT_ENROLLED
                    const updateStatusQuery = `UPDATE tracked_candidates SET status = 'CBT_ENROLLED' WHERE trainee_id = ?`;
                    db.run(updateStatusQuery, [traineeId], (err) => {
                        if (err) {
                            console.error(`Failed to update status to CBT_ENROLLED for ${traineeId}:`, err);
                        } else {
                            console.log(`Candidate ${traineeId} status updated to CBT_ENROLLED.`);
                        }
                    });

                    // Record this milestone in execution_logs
                    const logExecutionQuery = `INSERT INTO execution_logs (trainee_id, status, message) VALUES (?, ?, ?)`;
                    db.run(logExecutionQuery, [traineeId, 'CBT_ENROLLED', 'Candidate successfully reached 25 logs and is marked for CBT.'], (err) => {
                        if (err) console.error(`Failed to insert execution log for ${traineeId}:`, err);
                    });
                }
                
                resolve(true);
            });
        });
    });
}

/**
 * General utility function to record an execution log into the database.
 * 
 * @param {string} traineeId 
 * @param {string} status 
 * @param {string} message 
 */
function recordExecutionLog(traineeId, status, message) {
    return new Promise((resolve, reject) => {
        const query = `INSERT INTO execution_logs (trainee_id, status, message) VALUES (?, ?, ?)`;
        db.run(query, [traineeId, status, message], function (err) {
            if (err) {
                console.error(`Database error logging execution for ${traineeId}:`, err.message);
                return reject(err);
            }
            resolve(this.lastID);
        });
    });
}

module.exports = {
    postDSSPTrainingLog,
    triggerCBTEnrollment,
    updateCandidateProgress,
    recordExecutionLog
};
