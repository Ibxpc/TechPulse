# ⚡ TechPulse WhatsApp Bot — 3-Step Setup

## STEP 1 — Join Twilio WhatsApp Sandbox (2 min)

1. Go to **twilio.com** → sign up free (no credit card needed)
2. In the dashboard go to **Messaging → Try it out → Send a WhatsApp message**
3. On your phone, **WhatsApp the number shown** (e.g. +1 415 523 8886)
   with the message shown (e.g. `join happy-elephant`)
4. You'll get a confirmation — you're in the sandbox ✅
5. Copy your **Account SID** and **Auth Token** from the dashboard

---

## STEP 2 — Deploy to Railway (3 min)

1. Push this folder to a **GitHub repo** (just drag-and-drop on github.com)
2. Go to **railway.app** → New Project → Deploy from GitHub → pick your repo
3. Add these **environment variables** in Railway's Variables tab:

```
ANTHROPIC_API_KEY     → get from console.anthropic.com
TWILIO_ACCOUNT_SID    → from Twilio dashboard
TWILIO_AUTH_TOKEN     → from Twilio dashboard
TWILIO_WHATSAPP_FROM  → whatsapp:+14155238886  (Twilio's sandbox number)
YOUR_WHATSAPP_NUMBER  → whatsapp:+1YOURNUMBER  (your number)
```

4. Hit **Deploy** — Railway gives you a public URL like `https://techpulse-xxx.up.railway.app`

---

## STEP 3 — Connect Webhook (30 sec)

1. In Twilio → **Messaging → Sandbox settings**
2. Set **"When a message comes in"** to:
   `https://techpulse-xxx.up.railway.app/webhook`
3. Click **Save** ✅

---

## 🎉 Done! Text your bot:

Send any of these to the Twilio sandbox number:
- `news` — Latest verified tech stories
- `viral` — Today's hottest stories  
- `digest` — Full daily digest
- `hardware` / `software` / `phones` / `gaming` / `ai`
- `help` — All commands

**Auto-alerts fire at:** 8 AM (digest), every 3h (viral check), 9 PM (wrap)
**Max 3 viral alerts per day.**
