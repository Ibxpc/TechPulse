// TechPulse WhatsApp Bot — Single file, Twilio-powered
require("dotenv").config();
const express = require("express");
const axios   = require("axios");
const cron    = require("node-cron");

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// ── Config ────────────────────────────────────────────────────────────────────
const ANTHROPIC_KEY  = process.env.ANTHROPIC_API_KEY;
const TWILIO_SID     = process.env.TWILIO_ACCOUNT_SID;
const TWILIO_TOKEN   = process.env.TWILIO_AUTH_TOKEN;
const TWILIO_FROM    = process.env.TWILIO_WHATSAPP_FROM;  // e.g. whatsapp:+14155238886
const YOUR_NUMBER    = process.env.YOUR_WHATSAPP_NUMBER;  // e.g. whatsapp:+1234567890
const PORT           = process.env.PORT || 3000;

// ── Viral alert daily cap ─────────────────────────────────────────────────────
let viralSentToday = 0;
let lastDay = new Date().getDate();
const MAX_VIRAL = 3;

function checkReset() {
  const today = new Date().getDate();
  if (today !== lastDay) { viralSentToday = 0; lastDay = today; }
}

// ── Ask Claude (with web search) ─────────────────────────────────────────────
async function askClaude(prompt) {
  const res = await axios.post(
    "https://api.anthropic.com/v1/messages",
    {
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      system: `You are TechPulse — a tech news bot for WhatsApp. 
Use web search to find REAL current news. 
Only include stories confirmed by 2+ trusted sources (The Verge, Ars Technica, Tom's Hardware, GSMArena, IGN, TechCrunch, Engadget, etc).
Format replies for WhatsApp: use *bold*, _italic_. Keep it concise and punchy.
For news lists always include: headline, 2-line summary, sources confirmed, viral score /100, and content angle.`,
      messages: [{ role: "user", content: prompt }],
    },
    {
      headers: {
        "x-api-key": ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
      },
      timeout: 55000,
    }
  );

  return (res.data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

// ── Send a WhatsApp message via Twilio ────────────────────────────────────────
async function sendWA(to, body) {
  // Split long messages (WhatsApp 4096 char limit)
  const chunks = [];
  while (body.length > 0) {
    if (body.length <= 4000) { chunks.push(body); break; }
    const cut = body.lastIndexOf("\n\n", 4000);
    chunks.push(body.slice(0, cut > 0 ? cut : 4000));
    body = body.slice(cut > 0 ? cut : 4000).trim();
  }

  const client = require("twilio")(TWILIO_SID, TWILIO_TOKEN);
  for (const chunk of chunks) {
    await client.messages.create({ from: TWILIO_FROM, to, body: chunk });
    if (chunks.length > 1) await new Promise(r => setTimeout(r, 600));
  }
}

// ── TwiML reply helper (instant response to Twilio webhook) ──────────────────
function twiml(res, text) {
  res.type("text/xml");
  // TwiML doesn't handle long messages well — we send async and ack empty
  res.send(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`);
}

// ── Command handlers ──────────────────────────────────────────────────────────
const COMMANDS = {
  async news(from) {
    return askClaude(
      "Find the 5 most recent verified tech news stories today (PC Hardware, Software, Phones, Gaming, AI). " +
      "Each must be confirmed by 2+ sources. Format as a WhatsApp message with viral score and content angle."
    );
  },
  async viral(from) {
    return askClaude(
      "Find today's 3 most viral tech stories (score 80+). " +
      "Cross-check each against multiple sources. Show viral score, why it's blowing up, and the content angle for creators."
    );
  },
  async digest(from) {
    return askClaude(
      "Give me a full tech news digest: top story per category (PC Hardware, Software, Phones, Gaming, AI). " +
      "All stories must be verified by 2+ sources. Include viral scores and article links."
    );
  },
  async hardware(from) {
    return askClaude("Find today's top 4 verified PC Hardware news stories (confirmed by 2+ sources). Include viral scores.");
  },
  async software(from) {
    return askClaude("Find today's top 4 verified Software/App news stories (confirmed by 2+ sources). Include viral scores.");
  },
  async phones(from) {
    return askClaude("Find today's top 4 verified Smartphone news stories (confirmed by 2+ sources). Include viral scores.");
  },
  async gaming(from) {
    return askClaude("Find today's top 4 verified Gaming news stories (confirmed by 2+ sources). Include viral scores.");
  },
  async ai(from) {
    return askClaude("Find today's top 4 verified AI/ML news stories (confirmed by 2+ sources). Include viral scores.");
  },
  async help() {
    return `━━━━━━━━━━━━━━━
*⚡ TechPulse Commands*
━━━━━━━━━━━━━━━

*NEWS* — Latest verified stories
*VIRAL* — Today's hottest (80+ score)
*DIGEST* — Full daily digest

*HARDWARE* — PC Hardware
*SOFTWARE* — Apps & OS
*PHONES* — Smartphones
*GAMING* — Games
*AI* — Artificial Intelligence

_All stories verified by 2+ sources ✅_
_Max 3 viral alerts/day 🔔_
━━━━━━━━━━━━━━━`;
  },
};

// ── Webhook: incoming WhatsApp messages ───────────────────────────────────────
app.post("/webhook", async (req, res) => {
  const from    = req.body.From;                         // e.g. whatsapp:+1234567890
  const message = (req.body.Body || "").trim().toLowerCase();

  console.log(`[bot] Message from ${from}: "${message}"`);

  // Respond to Twilio immediately (must be < 5s)
  twiml(res, "");

  // Handle command async
  const handler = COMMANDS[message] || COMMANDS["help"];
  try {
    const typing = message === "digest"
      ? "📰 _Building full digest (~60s)..._"
      : message === "news" || message === "viral"
        ? "🔍 _Fetching verified news (~20s)..._"
        : null;

    if (typing) await sendWA(from, typing);

    const reply = await handler(from);
    await sendWA(from, reply);
  } catch (err) {
    console.error("[bot] Error:", err.message);
    await sendWA(from, "⚠️ _Something went wrong. Try again in a moment._");
  }
});

// ── Health check ──────────────────────────────────────────────────────────────
app.get("/", (req, res) => res.json({ status: "TechPulse bot running ✅" }));

// ── Scheduled jobs ────────────────────────────────────────────────────────────

// Morning digest — 8 AM
cron.schedule("0 8 * * *", async () => {
  console.log("[cron] Sending morning digest...");
  try {
    const msg = await askClaude(
      "Morning tech digest: top story per category (PC Hardware, Software, Phones, Gaming, AI), " +
      "all verified by 2+ sources. Include viral scores and links. Keep it punchy for WhatsApp."
    );
    await sendWA(YOUR_NUMBER, `*☀️ TechPulse Morning Digest*\n\n${msg}`);
  } catch (e) { console.error("[cron] Morning digest error:", e.message); }
});

// Viral check — every 3 hours
cron.schedule("0 */3 * * *", async () => {
  checkReset();
  if (viralSentToday >= MAX_VIRAL) return;
  console.log("[cron] Checking viral stories...");
  try {
    const msg = await askClaude(
      "Find ONE tech story from the last few hours with viral score 85+. " +
      "Must be verified by 2+ sources. Format as a punchy WhatsApp viral alert with score and content angle."
    );
    if (msg && msg.length > 50) {
      viralSentToday++;
      await sendWA(YOUR_NUMBER, `🔥 *VIRAL ALERT* (${viralSentToday}/${MAX_VIRAL} today)\n\n${msg}`);
    }
  } catch (e) { console.error("[cron] Viral check error:", e.message); }
});

// Evening wrap — 9 PM
cron.schedule("0 21 * * *", async () => {
  console.log("[cron] Evening wrap...");
  try {
    const msg = await askClaude(
      "Evening tech wrap: the 3 most viral tech stories of today, verified by 2+ sources. " +
      "Include viral scores and why they blew up. Short and punchy for WhatsApp."
    );
    await sendWA(YOUR_NUMBER, `🌙 *TechPulse Evening Wrap*\n\n${msg}`);
  } catch (e) { console.error("[cron] Evening wrap error:", e.message); }
});

app.listen(PORT, () => console.log(`🚀 TechPulse running on port ${PORT}`));
