require('dotenv').config();
const express = require('express');

// Require the database to ensure it initializes
const db = require('./config/database');

// Require the scheduler so the cron jobs are registered and started
const { runDailyPipeline } = require('./scheduler/dailyCron');

const app = express();
const PORT = process.env.PORT || 3000;

// Basic status route
app.get('/', (req, res) => {
    res.json({
        status: "DLA Service Running",
        timestamp: new Date()
    });
});

// Start the Express server
app.listen(PORT, async () => {
    console.log(`=========================================`);
    console.log(`DSSP Log Automator running on port ${PORT}`);
    console.log(`=========================================`);
    
    // Check for command-line arguments to trigger an immediate run
    const args = process.argv.slice(2);
    if (args.includes('--now')) {
        console.log('\n[!] Manual execution flag "--now" detected.');
        console.log('Triggering the daily pipeline immediately for manual testing...\n');
        setTimeout(() => {
            runDailyPipeline();
        }, 1500); // 1.5s delay to ensure SQLite tables are fully initialized first
    }
});
