const axios = require('axios');
const cheerio = require('cheerio');
const qs = require('qs');

/**
 * Authenticates a school portal account on the DSSP portal.
 * 
 * @param {string} email - The portal email
 * @param {string} password - The portal password
 * @returns {Promise<string>} The full authenticated session cookie string
 */
async function authenticateDSSP(email, password) {
    try {
        const loginUrl = 'https://dssp.frsc.gov.ng/Account/Login';
        
        const baseHeaders = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5'
        };

        // 1. GET request for initial cookie and verification token
        const getResponse = await axios.get(loginUrl, { headers: baseHeaders });
        
        let initialCookie = '';
        if (getResponse.headers['set-cookie']) {
            initialCookie = getResponse.headers['set-cookie'].map(c => c.split(';')[0]).join('; ');
        }

        const $ = cheerio.load(getResponse.data);
        const verificationToken = $('input[name="__RequestVerificationToken"]').val();

        if (!verificationToken) {
            throw new Error("Could not find __RequestVerificationToken on the login page.");
        }

        // 2. POST request to submit login
        const formData = qs.stringify({
            'Email': email,
            'Password': password,
            '__RequestVerificationToken': verificationToken
        });

        const postHeaders = {
            ...baseHeaders,
            'Cookie': initialCookie,
            'Content-Type': 'application/x-www-form-urlencoded'
        };

        let postResponse;
        try {
            // We use maxRedirects: 0 because a successful ASP.NET login usually returns a 302 Redirect
            postResponse = await axios.post(loginUrl, formData, { 
                headers: postHeaders,
                maxRedirects: 0 
            });
        } catch (error) {
            if (error.response && (error.response.status === 302 || error.response.status === 301)) {
                postResponse = error.response;
            } else {
                console.log(`[Auth Failed] Failed to authenticate ${email}. Status: ${error.response ? error.response.status : 'Unknown'}`);
                throw error;
            }
        }

        // 3. Extract the authenticated session cookie
        let finalCookies = [];
        if (postResponse.headers['set-cookie']) {
            finalCookies = postResponse.headers['set-cookie'].map(c => c.split(';')[0]);
        }
        
        // Include initial cookies (like ASP.NET_SessionId) if they weren't re-set in the POST
        if (initialCookie) {
            initialCookie.split('; ').forEach(cookie => {
                const cookieName = cookie.split('=')[0];
                if (!finalCookies.some(c => c.startsWith(cookieName + '='))) {
                    finalCookies.push(cookie);
                }
            });
        }

        const sessionCookieStr = finalCookies.join('; ');

        // 4. Verify the redirect actually leaves the login page. ASP.NET login forms
        // frequently respond with a 302 for BOTH success and failure (e.g. bad
        // credentials redirect back to /Account/Login with an error banner), so a
        // 302 status alone is not proof of a successful login.
        const redirectLocation = (postResponse.headers && postResponse.headers.location) || '';
        const redirectedBackToLogin = /\/Account\/Login/i.test(redirectLocation);

        if (postResponse.status === 302 && sessionCookieStr && !redirectedBackToLogin) {
            console.log(`[Auth Success] Authenticated ${email} successfully.`);
            return sessionCookieStr;
        } else {
            console.log(`[Auth Failed] Failed to authenticate ${email}. Status: ${postResponse.status}, Redirect: ${redirectLocation || 'none'}`);
            throw new Error(`Login failed for ${email}. The portal likely rejected the credentials (redirected to: ${redirectLocation || 'unknown'}).`);
        }

    } catch (error) {
        console.error(`[Auth Failed] Error during authentication for ${email}:`, error.message);
        throw error;
    }
}

module.exports = {
    authenticateDSSP
};
