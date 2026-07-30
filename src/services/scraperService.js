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
        const url = 'https://dssp.frsc.gov.ng/Trainee/EnrolledTrainees';
        
        const headers = {
            'Cookie': sessionCookie,
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9'
        };

        const response = await axios.get(url, { headers });
        const $ = cheerio.load(response.data);
        
        const candidates = [];
        const lowerCaseTag = staffTag.toLowerCase();

        // Target the rows inside the main data table
        $('table tr').each((index, element) => {
            // Skip header row
            if ($(element).find('th').length > 0) return;

            const tds = $(element).find('td');
            if (tds.length === 0) return;

            // Extract text from all columns for checking
            const rowText = $(element).text().toLowerCase();
            
            // Check if the row contains the staff tag
            if (rowText.includes(lowerCaseTag)) {
                
                /*
                 * NOTE: Column indices (e.g. tds[1], tds[4]) are assumed here. 
                 * You will likely need to adjust these indices based on the actual 
                 * HTML table structure of the DSSP portal.
                 */
                const candidateName = $(tds[1]).text().trim(); // Assume name is in column 2
                const sessionText = $(tds[4]).text().trim();   // Assume session count is in column 5
                
                // Parse session count
                const sessionCount = parseInt(sessionText, 10) || 0;

                // Extract traineeId from a data attribute or action link
                let traineeId = $(element).attr('data-id') || $(element).attr('data-trainee-id');
                
                if (!traineeId) {
                    // Fallback: look for an 'a' tag with href in the row
                    const href = $(element).find('a').attr('href');
                    if (href) {
                        // Attempt to extract the last segment of the URL path (e.g. /Trainee/Details/12345)
                        const segments = href.split('/').filter(Boolean);
                        traineeId = segments[segments.length - 1];
                    }
                }

                candidates.push({
                    traineeId: traineeId || 'UNKNOWN_ID',
                    candidateName: candidateName || 'Unknown Name',
                    sessionCount
                });
            }
        });

        return candidates;
    } catch (error) {
        console.error(`Error in scrapeTraineesByTag: ${error.message}`);
        // Rethrow the error so it can be handled by the caller
        throw error;
    }
}

module.exports = {
    scrapeTraineesByTag
};
