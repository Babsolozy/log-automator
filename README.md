# DSSP Log Automator (DLA)

## Course Context
**CSC 392 - LASU Computer Science SIWES Capstone**

This project is developed as part of the SIWES (Students Industrial Work Experience Scheme) capstone for the Computer Science department at Lagos State University (LASU).

## Problem Statement
The Federal Road Safety Corps (FRSC) Driving School Standardization Programme (DSSP) requires agents to manually log daily training sessions for enrolled candidates until they reach the required 25 sessions. Managing multiple candidates across different driving schools is a tedious, repetitive, and time-consuming manual process that is highly prone to human error and missed deadlines. This manual bottleneck delays candidates from proceeding to the Computer Based Test (CBT) phase.

DSSP Log Automator (DLA) is a Node.js microservice designed to automate the daily logging of training sessions for candidates on the FRSC DSSP portal and automatically trigger CBT enrollment when the required 25 sessions are reached. 

## System Architecture
DLA is built as a lightweight Node.js microservice utilizing the following stack:
- **Express.js**: For the core application server and health-check routing.
- **SQLite3**: For fast, zero-configuration local relational data storage.
- **Node-cron**: For scheduling background daily automation pipelines.
- **Axios & Cheerio**: For dispatching HTTP requests and parsing DOM elements to robustly scrape the DSSP portal.

The application automatically runs a daily pipeline at 08:00 AM that:
1. Authenticates active agents on the DSSP portal.
2. Scrapes the list of enrolled trainees filtered by specific staff tags.
3. Automatically posts training logs for candidates with less than 25 completed sessions.
4. Triggers CBT enrollment and sends alerts for candidates who have successfully reached 25 completed sessions.

## Database Schema
The SQLite database stores state, tracks candidate progress, and logs execution. 
- **`agents`**: Stores agent details (`id`, `full_name`, `email`, `phone`, `staff_tag`).
- **`agent_schools`**: Links agents to driving school DSSP portal accounts (`id`, `agent_id`, `school_name`, `portal_email`, `portal_password_encrypted`).
- **`tracked_candidates`**: Tracks candidate training progress and status (`id`, `agent_id`, `school_id`, `trainee_id`, `candidate_name`, `logs_completed`, `target_logs`, `status`).
- **`execution_logs`**: Logs actions taken by the automator (e.g., CBT enrollment) (`id`, `trainee_id`, `log_date`, `status`, `message`).

## Setup & Installation Steps
1. Clone the repository and navigate into the project directory.
2. Install the required Node.js dependencies:
   ```bash
   npm install
   ```
3. Copy the example environment variables file and configure it:
   ```bash
   cp .env.example .env
   ```
4. Update `.env` with your desired port and database path (if different from default).

## Running the Service
To start the standard service with the daily background scheduler active:
```bash
node src/index.js
```

### Manual Pipeline Execution
If you need to test the pipeline immediately without waiting for the daily 08:00 AM cron schedule, you can start the application with the `--now` flag:
```bash
node src/index.js --now
```
This will start the Express server and immediately execute one run of the automated logging pipeline, then keep the process running.
