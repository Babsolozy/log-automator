/**
 * Services to handle alerts and notifications for the log automator.
 */

/**
 * Sends a notification to an agent about a candidate's CBT enrollment.
 * 
 * @param {Object} agent - The agent object { id, full_name, email, phone, staff_tag }
 * @param {string} candidateName - The name of the candidate
 */
async function sendCBTEnrollmentNotification(agent, candidateName) {
    // For now, this is a placeholder that logs to the console.
    // This could easily be expanded to send an email via Nodemailer, an SMS via Twilio,
    // or a webhook message (e.g., Slack/Discord).
    
    const message = `[ALERT] CBT Enrollment Triggered! Candidate "${candidateName}" (managed by ${agent.full_name}, Tag: ${agent.staff_tag}) has reached 25 days of logs and is now enrolled for CBT.`;
    
    console.log('\n====================================================');
    console.log(message);
    console.log(`Notification sent to agent email: ${agent.email}`);
    console.log('====================================================\n');
    
    // Example: Webhook implementation
    // if (process.env.WEBHOOK_URL) {
    //     await axios.post(process.env.WEBHOOK_URL, { text: message });
    // }
}

module.exports = {
    sendCBTEnrollmentNotification
};
