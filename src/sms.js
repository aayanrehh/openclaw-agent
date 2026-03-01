/**
 * sms.js — Twilio SMS handler
 * Handles both inbound messages from leads AND outbound first touches
 */

const twilio = require('twilio');
const { createClient } = require('@supabase/supabase-js');
const { generateResponse, generateFirstTouch } = require('./brain');
const { logActivity } = require('./logger');

const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

/**
 * Twilio sends a POST here when someone replies to the agent's number
 */
async function handleTwilioInbound(req, res) {
    // Twilio sends form-encoded body
    const from = req.body.From;   // lead's phone number
    const body = req.body.Body;   // their message text

    console.log(`[SMS IN] From: ${from} — "${body}"`);

    try {
        // 1. Look up the lead in Supabase by phone
        const { data: lead } = await supabase
            .from('leads')
            .select('*')
            .eq('phone', from)
            .single();

        const leadName = lead?.name?.split(' ')[0] || 'there';

        // 2. Generate AI response using conversation context
        const aiReply = await generateResponse(body, [], leadName);

        // 3. Send the reply back via Twilio
        await twilioClient.messages.create({
            body: aiReply,
            from: process.env.TWILIO_FROM_NUMBER,
            to: from
        });

        // 4. Update last_touch in Supabase
        if (lead?.id) {
            await supabase
                .from('leads')
                .update({ last_touch: 'Just now', status: lead.status === 'Inquiry' ? 'Contacted' : lead.status })
                .eq('id', lead.id);
        }

        // 5. Log to activity feed (shows on dashboard)
        await logActivity(
            'SMS_REPLY',
            `Replied to ${leadName} via SMS: "${aiReply.slice(0, 60)}..."`,
            'message'
        );

        // Twilio expects a 200 TwiML response
        res.set('Content-Type', 'text/xml');
        res.send('<Response></Response>');

    } catch (err) {
        console.error('[SMS ERROR]', err.message);
        res.sendStatus(500);
    }
}

/**
 * Send the FIRST outreach SMS to a new lead
 * Called by the poller when a new Supabase lead has no last_touch
 */
async function sendFirstTouchSMS(lead) {
    if (!lead.phone) {
        console.log(`[SMS] Skipping ${lead.name} — no phone number`);
        return;
    }

    const firstName = lead.name?.split(' ')[0] || 'there';
    const message = await generateFirstTouch(firstName, lead.source || 'your inquiry');

    await twilioClient.messages.create({
        body: message,
        from: process.env.TWILIO_FROM_NUMBER,
        to: lead.phone
    });

    // Mark lead as contacted in Supabase
    await supabase
        .from('leads')
        .update({ status: 'Contacted', last_touch: 'Just now', intent: 'Unknown' })
        .eq('id', lead.id);

    // Log to activity feed
    await logActivity(
        'SMS_SENT',
        `First-touch SMS sent to ${lead.name} (${lead.source}) — qualification started`,
        'message'
    );

    console.log(`[SMS OUT] Sent to ${lead.name} at ${lead.phone}`);
}

module.exports = { handleTwilioInbound, sendFirstTouchSMS };
