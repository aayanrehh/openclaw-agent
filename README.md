# OpenClaw Agent — AJ Scales Real Estate Growth System

An autonomous AI agent server that handles lead follow-up for real estate agents via SMS, Instagram DMs, and Facebook DMs — and logs every action to the dashboard in real-time.

## Architecture

```
New Lead → Supabase DB
              ↓ (poller, every 2 min)
         OpenClaw Agent
         ├── SMS (Twilio) → GPT-4o-mini response
         ├── IG DM (Meta API) → GPT-4o-mini response
         └── Activity Log → Supabase → Dashboard Feed
```

## Quick Deploy to Hostinger VPS

### 1. SSH into your VPS
```bash
ssh root@YOUR_VPS_IP
```

### 2. Install Node.js + PM2
```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs
npm install -g pm2
```

### 3. Clone and install
```bash
cd /opt
git clone https://github.com/aayanrehh/openclaw-agent.git
cd openclaw-agent
npm install
```

### 4. Configure environment
```bash
cp .env.example .env
nano .env   # Fill in all API keys
```

### 5. Run with PM2 (keeps alive 24/7, auto-restarts)
```bash
pm2 start npm --name "openclaw" -- run start
pm2 save
pm2 startup   # Copy and run the command it prints
```

### 6. Point your domain/subdomain to the VPS
- Add an A record: `agent.yourdomain.com` → `YOUR_VPS_IP`
- Or use the raw IP for now: `http://YOUR_VPS_IP:3001`

### 7. Register webhook URLs in Twilio + Meta
- **Twilio:** SMS Webhook URL → `http://YOUR_VPS_IP:3001/webhook/sms`
- **Meta App Dashboard:** Callback URL → `http://YOUR_VPS_IP:3001/webhook/meta` with Verify Token matching `META_VERIFY_TOKEN` in .env

## Required API Keys

| Service | Where to Get It | Cost |
|---|---|---|
| Supabase Service Key | Supabase Dashboard → Settings → API | Free |
| Twilio Account SID + Auth Token | twilio.com/console | Free trial; $1/mo per number |
| Meta Page Access Token | developers.facebook.com → Your App → Messenger | Free |
| OpenAI API Key | platform.openai.com/api-keys | ~$0.01 per conversation |

## Supabase Tables Required

Run this in your Supabase SQL Editor:

```sql
-- Activity log for the dashboard feed
CREATE TABLE IF NOT EXISTS public.activity_log (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    action TEXT NOT NULL,
    description TEXT NOT NULL,
    icon TEXT DEFAULT 'activity',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE public.activity_log DISABLE ROW LEVEL SECURITY;
```

The `leads` table is already created. Make sure the `phone` column exists:
```sql
ALTER TABLE public.leads ADD COLUMN IF NOT EXISTS phone TEXT;
```

## File Structure

```
openclaw-agent/
├── src/
│   ├── index.js      # Express server + cron jobs
│   ├── brain.js      # OpenAI GPT response generator
│   ├── sms.js        # Twilio inbound + outbound SMS
│   ├── meta.js       # Instagram + Facebook DM webhook
│   ├── logger.js     # Supabase activity log writer
│   └── poller.js     # New lead detection + auto-contact
├── .env.example
├── package.json
└── README.md
```

## Testing Locally

```bash
npm install
cp .env.example .env  # Fill in test keys

# Use ngrok to expose local server for webhook testing
npx ngrok http 3001

# Update Twilio + Meta webhook URLs to the ngrok URL
# Then run:
node src/index.js
```
