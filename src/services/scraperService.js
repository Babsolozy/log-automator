const axios = require('axios');
const cheerio = require('cheerio');

/**
 * Scrapes enrolled trainees from the DSSP portal and filters by a specific staff tag.
 * 
 * @param {string} sessionCookie - The active session cookie for authentication.
 * @param {string} staffTag - The tag to search for in the email/tag column (case-insensitive).
 * @returns {Promise<Array>} Array of candidate objects { traineeId, candidateName, sessionCount }
 */
async function scrapeTraineesByTag(sessionCookie, staffTag) {
    try {
        const headers = {
            'Cookie': sessionCookie,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
        };

        const candidates = [];
        const lowerCaseTag = staffTag.toLowerCase();
        const pageSize = 100;
        const maxPages = 50; // safety cap so a malformed response can't loop forever

        for (let page = 1; page <= maxPages; page++) {
            // Fetch with aggressive pagination but NO server-side keyword filtering
            const url = `https://dssp.frsc.gov.ng/Trainee?pgsize=${pageSize}&page=${page}&keywords=`;
            const response = await axios.get(url, { headers });
            const $ = cheerio.load(response.data);

            // Target the rows inside the main data table (#myTable or fallback to any table)
            const rows = $('#myTable tbody tr').length > 0 ? $('#myTable tbody tr') : $('table tr');

            let dataRowCount = 0;

            rows.each((index, element) => {
                // Skip header row
                if ($(element).find('th').length > 0) return;

                const tds = $(element).find('td');
                if (tds.length < 8) return; // Ensure full row exists

                dataRowCount++;

            // Extract text from the Email / Tag column (Index 6)
            const tagColumnText = $(tds[6]).text().toLowerCase();
            const fullRowText = $(element).text().toLowerCase();

            // Check if either the email column or the overall row contains the staff tag
            if (tagColumnText.includes(lowerCaseTag) || fullRowText.includes(lowerCaseTag)) {
                
                // DSSP Exact Table Index Mapping:
                // Index 2: Candidate Name
                // Index 7: Training Sessions Count
                const candidateName = $(tds[2]).text().trim(); 
                const sessionText = $(tds[7]).text().trim();   
                
                // Parse session count cleanly
                const sessionCount = parseInt(sessionText, 10) || 0;

                // Extract traineeId dynamically from the 'Enroll for CBT' link or action buttons
                let traineeId = $(element).attr('data-id') || $(element).attr('data-trainee-id');
                
                if (!traineeId) {
                    // Search all anchor tags in the row for CBT enrollment or generic traineeId params
                    $(element).find('a').each((_, aTag) => {
                        const href = $(aTag).attr('href');
                        const linkText = $(aTag).text().toLowerCase();
                        
                        if (href) {
                            // Specifically look for CBT enrollment links first
                            if (href.includes('CBT/Enroll') || linkText.includes('cbt')) {
                                const match = href.match(/TraineeId=([^&]+)/i);
                                if (match && match[1]) {
                                    traineeId = match[1];
                                }
                            }
                            
                            // Fallback to standard TraineeId query param
                            if (!traineeId && href.includes('TraineeId=')) {
                                const match = href.match(/TraineeId=([^&]+)/i);
                                if (match && match[1]) {
                                    traineeId = match[1];
                                }
                            }
                        }
                    });

                    // Final fallback: attempt to extract from generic action routes (e.g. /Trainee/Details/123)
                    if (!traineeId) {
                        $(element).find('a').each((_, aTag) => {
                            const href = $(aTag).attr('href');
                            if (href && !traineeId) {
                                const segments = href.split('/').filter(Boolean);
                                const lastSegment = segments[segments.length - 1];
                                if (/^\d+$/.test(lastSegment)) {
                                    traineeId = lastSegment;
                                }
                            }
                        });
                    }
                }

                    candidates.push({
                        traineeId: traineeId || 'UNKNOWN_ID',
                        candidateName: candidateName || 'Unknown Name',
                        sessionCount
                    });
                }
            });

            // Stop paginating once a page comes back with fewer rows than a full
            // page (or none at all) - that means we've reached the last page.
            if (dataRowCount < pageSize) {
                break;
            }
        }

        console.log(`[SCRAPER] Found ${candidates.length} candidates matching tag "${staffTag}" across the roster.`);

        return candidates;
    } catch (error) {
        console.error(`Error in scrapeTraineesByTag: ${error.message}`);
        throw error;
    }
}

module.exports = {
    scrapeTraineesByTag
};