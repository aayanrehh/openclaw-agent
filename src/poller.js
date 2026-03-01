/**
 * poller.js — New Lead Poller
 * Runs every 2 minutes (via cron in index.js).
 * Checks for new leads in Supabase that have never been contacted → sends first-touch SMS.
 */

const { createClient } = require('@supabase/supabase-js');
const { sendFirstTouchSMS } = require('./sms');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

// Track recently contacted leads to avoid duplicate texts (in-memory cache)
const recentlyContacted = new Set();

async function pollNewLeads() {
    try {
        // Find leads that:
        // 1. Have a phone number
        // 2. Status is still 'Inquiry' (untouched)
        // 3. Were created in the last 30 minutes (fresh leads)
        const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();

        const { data: newLeads, error } = await supabase
            .from('leads')
            .select('*')
            .eq('status', 'Inquiry')
            .not('phone', 'is', null)
            .gte('created_at', thirtyMinutesAgo);

        if (error) {
            console.error('[POLLER] Supabase query error:', error.message);
            return;
        }

        if (!newLeads || newLeads.length === 0) {
            console.log('[POLLER] No new uncontacted leads found.');
            return;
        }

        console.log(`[POLLER] Found ${newLeads.length} new lead(s) to contact.`);

        for (const lead of newLeads) {
            // Skip if we already sent to this lead this session
            if (recentlyContacted.has(lead.id)) continue;

            await sendFirstTouchSMS(lead);
            recentlyContacted.add(lead.id);

            // Clear from cache after 1 hour to allow re-polling edge cases
            setTimeout(() => recentlyContacted.delete(lead.id), 60 * 60 * 1000);

            // Stagger sends by 3 seconds to avoid Twilio rate limits
            await new Promise(resolve => setTimeout(resolve, 3000));
        }

    } catch (err) {
        console.error('[POLLER] Unexpected error:', err.message);
    }
}

module.exports = { pollNewLeads };
