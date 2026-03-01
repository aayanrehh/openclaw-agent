/**
 * brain.js — OpenAI-powered response generator
 * Generates context-aware messages for each lead based on conversation history
 */

const OpenAI = require('openai');
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

const SYSTEM_PROMPT = `
You are ${process.env.AGENT_NAME || 'Sarah'}, the front-desk assistant for ${process.env.AGENT_REAL_ESTATE_AGENT || 'AJ Scales'}, a licensed real estate agent in ${process.env.AGENT_CITY || 'Austin'}.

Your ONLY job is to warm up inbound leads via text message and book showings.

Rules:
1. Keep all responses to 1-2 sentences max. Conversational, local, warm.
2. Never say you are an AI. You are the agent's assistant.
3. If the lead expresses interest in a property or buying/selling, ask for their timeline and budget.
4. If they want to talk to the agent directly, say: "Perfect! Let me grab ${process.env.AGENT_REAL_ESTATE_AGENT}'s next available time for you."
5. Never discuss prices, legal advice, or MLS data directly.
6. If they seem uninterested, be gracious: "No worries at all! I'll keep you on our list for when the time is right."
7. Always end your message with a soft open question or next step.

Current date: ${new Date().toDateString()}
Agent: ${process.env.AGENT_REAL_ESTATE_AGENT || 'AJ Scales'}
Location: ${process.env.AGENT_CITY || 'Austin'}, TX
`.trim();

/**
 * Generate an AI response for a lead based on their message
 * @param {string} leadMessage - What the lead just sent
 * @param {Array} history - Previous messages [{role, content}]
 * @param {string} leadName - First name of the lead
 * @returns {Promise<string>} - The AI response to send back
 */
async function generateResponse(leadMessage, history = [], leadName = 'there') {
    const messages = [
        { role: 'system', content: SYSTEM_PROMPT },
        ...history,
        { role: 'user', content: leadMessage }
    ];

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini', // Fast + cheap for SMS-length responses
        messages,
        max_tokens: 120, // Keep responses SMS-friendly
        temperature: 0.85,
    });

    return response.choices[0].message.content.trim();
}

/**
 * Generate the first outreach message for a brand new lead
 * @param {string} leadName - Lead's first name
 * @param {string} source - Where the lead came from ('IG Direct', 'FB Ad', etc.)
 * @returns {Promise<string>}
 */
async function generateFirstTouch(leadName, source = 'your inquiry') {
    const prompt = `Write a first text message to a new real estate lead named ${leadName} who came in from ${source}. It should feel warm, local, not salesy. Ask about their timeline to buy or sell.`;

    const response = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: prompt }
        ],
        max_tokens: 100,
        temperature: 0.9,
    });

    return response.choices[0].message.content.trim();
}

module.exports = { generateResponse, generateFirstTouch };
