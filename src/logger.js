/**
 * logger.js — Supabase Activity Log
 * Every action OpenClaw takes gets written here.
 * This is the data source for the "AI Activity Log" feed on the dashboard.
 */

const { createClient } = require('@supabase/supabase-js');
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

/**
 * Log an activity to Supabase → appears live on the dashboard Activity Feed
 * @param {string} action - Short machine-readable action type (e.g. 'SMS_SENT')
 * @param {string} description - Human-readable description shown in the feed
 * @param {string} icon - Icon key: 'message' | 'zap' | 'calendar' | 'home' | 'phone' | 'trending'
 */
async function logActivity(action, description, icon = 'activity') {
    const { error } = await supabase.from('activity_log').insert({
        action,
        description,
        icon,
        created_at: new Date().toISOString()
    });

    if (error) {
        console.error(`[LOGGER] Failed to log activity "${action}":`, error.message);
    } else {
        console.log(`[LOGGER] ✓ ${action}: ${description.slice(0, 60)}`);
    }
}

module.exports = { logActivity };
