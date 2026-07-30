const nodemailer = require('nodemailer');
require('dotenv').config();

/**
 * Creates a reusable transporter object using SMTP transport
 */
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: process.env.SMTP_PORT || 587,
    secure: process.env.SMTP_PORT == 465, // true for 465, false for other ports
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
    }
});

/**
 * Sends an email notification using Nodemailer.
 * 
 * @param {string} to - The recipient email address
 * @param {string} subject - The subject of the email
 * @param {string} text - The text body of the email
 */
async function sendEmail(to, subject, text) {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.warn(`\n[Email Warning] SMTP credentials not configured in .env.`);
        console.warn(`Would have sent: "${subject}" to ${to}`);
        console.warn(`Content: ${text}\n`);
        return;
    }
    
    try {
        const info = await transporter.sendMail({
            from: `"DSSP Automator" <${process.env.FROM_EMAIL || process.env.SMTP_USER}>`,
            to: to,
            subject: subject,
            text: text
        });
        console.log(`[Email Sent] Message sent to ${to}: ${info.messageId}`);
    } catch (error) {
        console.error(`[Email Error] Failed to send email to ${to}:`, error.message);
    }
}

/**
 * Sends a notification to an agent about a candidate's CBT enrollment.
 * 
 * @param {Object} agent - The agent object { id, full_name, email, phone, staff_tag }
 * @param {string} candidateName - The name of the candidate
 */
async function sendCBTEnrollmentNotification(agent, candidateName) {
    const subject = `[DSSP Automator] CBT Enrollment Alert: ${candidateName}`;
    const text = `Hello ${agent.full_name},\n\nGood news! Candidate "${candidateName}" (Tag: ${agent.staff_tag}) has successfully reached 25 days of training logs and has been automatically enrolled for CBT on the DSSP portal.\n\nDSSP Log Automator System`;
    
    console.log(`\n====================================================`);
    console.log(`[ALERT] CBT Enrollment Triggered for ${candidateName}`);
    console.log(`====================================================\n`);
    
    await sendEmail(agent.email, subject, text);
}

/**
 * Sends a notification to an agent about a daily log being processed.
 * 
 * @param {Object} agent - The agent object
 * @param {string} candidateName - The name of the candidate
 * @param {number} logCount - Current logs count after this update
 */
async function sendDailyLogNotification(agent, candidateName, logCount) {
    const subject = `[DSSP Automator] Daily Log Submitted: ${candidateName}`;
    const text = `Hello ${agent.full_name},\n\nA daily training log was successfully submitted on the DSSP portal for candidate "${candidateName}" (Tag: ${agent.staff_tag}).\n\nThey now have ${logCount} training logs completed out of 25.\n\nDSSP Log Automator System`;
    
    console.log(`[ALERT] Daily Log Processed for ${candidateName} (Count: ${logCount}/25)`);
    
    await sendEmail(agent.email, subject, text);
}

module.exports = {
    sendCBTEnrollmentNotification,
    sendDailyLogNotification
};
