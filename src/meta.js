/**
 * meta.js — Meta Messenger Platform webhook handler
 * Handles Instagram DMs and Facebook DMs via the official Meta Graph API
 * 
 * Prerequisites:
 * - Instagram Professional (Business) Account linked to a Facebook Page
 * - Meta App with instagram_manage_messages + pages_messaging permissions
 * - This server URL registered as the webhook endpoint in Meta App Dashboard
 */

const { createClient } = require('@supabase/supabase-js');
const { generateResponse } = require('./brain');
const { logActivity } = require('./logger');

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const META_API_URL = 'https://graph.facebook.com/v19.0';

/**
 * One-time webhook verification (Meta sends a GET to confirm the URL)
 */
function verifyMetaWebhook(req, res) {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
        console.log('[META] Webhook verified ✓');
        res.status(200).send(challenge);
    } else {
        console.error('[META] Webhook verification failed — check META_VERIFY_TOKEN in .env');
        res.sendStatus(403);
    }
}

/**
 * Handle incoming DM events from Instagram or Facebook
 */
async function handleMetaWebhook(req, res) {
    const body = req.body;

    if (body.object !== 'instagram' && body.object !== 'page') {
        return res.sendStatus(404);
    }

    try {
        for (const entry of body.entry || []) {
            const events = entry.messaging || entry.changes || [];

            for (const event of events) {
                // Instagram DM uses event.value.messages; Facebook uses event.message
                const messaging = event.message ? event : event.value?.messages?.[0];
                if (!messaging) continue;

                const senderId = event.sender?.id || messaging.from?.id;
                const messageText = event.message?.text || messaging.text?.body || '';

                if (!messageText || !senderId) continue;

                console.log(`[META DM] From: ${senderId} — "${messageText}"`);

                // 1. Save lead to Supabase (upsert — don't duplicate)
                const refId = `META-${senderId.toString().slice(-6)}`;
                await supabase.from('leads').upsert({
                    reference_id: refId,
                    name: 'Instagram Lead',
                    status: 'Contacted',
                    source: body.object === 'instagram' ? 'IG Direct' : 'FB Messenger',
                    intent: 'Unknown',
                    last_touch: 'Just now',
                    value: 'Pending'
                }, { onConflict: 'reference_id' });

                // 2. Generate AI response
                const aiReply = await generateResponse(messageText, [], 'there');

                // 3. Send reply via Meta Graph API
                await sendMetaDMReply(senderId, aiReply);

                // 4. Log to activity feed
                await logActivity(
                    'DM_RECEIVED',
                    `${body.object === 'instagram' ? 'Instagram' : 'Facebook'} DM from ${refId} — AI replied`,
                    'zap'
                );
            }
        }
    } catch (err) {
        console.error('[META ERROR]', err.message);
    }

    // Always respond 200 quickly — Meta will retry if you don't
    res.sendStatus(200);
}

/**
 * Send a reply back to a user via Meta Messenger API
 */
async function sendMetaDMReply(recipientId, text) {
    const response = await fetch(`${META_API_URL}/me/messages?access_token=${process.env.META_PAGE_TOKEN}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            recipient: { id: recipientId },
            message: { text }
        })
    });

    if (!response.ok) {
        const err = await response.text();
        console.error('[META REPLY ERROR]', err);
        throw new Error(`Meta API error: ${err}`);
    }

    console.log(`[META DM OUT] Replied to ${recipientId}`);
}

module.exports = { handleMetaWebhook, verifyMetaWebhook };
