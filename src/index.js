/**
 * OpenClaw Agent — Main Entry Point
 * AJ Scales Real Estate Growth System
 * 
 * Channels handled:
 *   - Twilio SMS (inbound + outbound)
 *   - Meta Messenger (Instagram DM + Facebook DM)
 *   - Supabase activity log (feeds the dashboard)
 *   - OpenAI GPT (the AI brain)
 */

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');

const { handleTwilioInbound } = require('./sms');
const { handleMetaWebhook, verifyMetaWebhook } = require('./meta');
const { logActivity } = require('./logger');
const { pollNewLeads } = require('./poller');

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true })); // Required for Twilio webhooks

// ─── Health Check ──────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
    res.json({
        status: 'online',
        agent: `${process.env.AGENT_NAME} — AI Assistant for ${process.env.AGENT_REAL_ESTATE_AGENT}`,
        timestamp: new Date().toISOString()
    });
});

// ─── Twilio SMS Inbound ────────────────────────────────────────────────────────
// Twilio sends a POST to this URL when someone texts the agent number
app.post('/webhook/sms', handleTwilioInbound);

// ─── Meta (Instagram + Facebook DM) Webhook ───────────────────────────────────
// Verification GET (one-time setup)
app.get('/webhook/meta', verifyMetaWebhook);
// Incoming DM events POST
app.post('/webhook/meta', handleMetaWebhook);

// ─── Background Jobs (cron) ───────────────────────────────────────────────────
// Every 2 minutes: check for new leads in Supabase with no last_touch → auto-text
cron.schedule('*/2 * * * *', async () => {
    console.log('[CRON] Polling Supabase for new uncontacted leads...');
    await pollNewLeads();
});

// Every Monday at 8:00 AM: generate weekly summary log
cron.schedule('0 8 * * 1', async () => {
    await logActivity('WEEKLY_REPORT', `Weekly report compiled for ${process.env.AGENT_REAL_ESTATE_AGENT}`, 'trending');
    console.log('[CRON] Weekly report logged.');
});

// ─── Start Server ─────────────────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`\n🤖 OpenClaw Agent is LIVE on port ${PORT}`);
    console.log(`   Agent: ${process.env.AGENT_NAME} for ${process.env.AGENT_REAL_ESTATE_AGENT}`);
    console.log(`   SMS:   Twilio → /webhook/sms`);
    console.log(`   DMs:   Meta   → /webhook/meta`);
    console.log(`   DB:    Supabase → ${process.env.SUPABASE_URL}\n`);
    logActivity('AGENT_ONLINE', `OpenClaw agent started — ${process.env.AGENT_NAME} is now active`, 'zap');
});
