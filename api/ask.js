// POST /api/ask {q, code}  — ask Claude (with live web search) about a stock, sector or news.
// GET  /api/ask?brief=1    — Claude's daily market brief, cached at Vercel's edge for 6 hours.
// Needs env ANTHROPIC_API_KEY. Optional: ACCESS_CODE (protects your credits), CLAUDE_MODEL.
import { send } from "./_lib.js";

const SYSTEM = `You are a careful research assistant for a beginner investor in the Indian stock market (NSE/BSE).
Always search the web for current information before answering; prefer Indian financial news sites, NSE/BSE filings, RBI and company announcements from the last few days.
Write in simple English. Lead with the answer. Give exact numbers with their dates. Cover: what happened, why it matters, risks, and what to watch next.
For a specific stock, cover recent results, valuation (P/E vs history and peers), debt, news, and whether it suits a long-term investor — as considerations, not orders.
Never guarantee returns or tell the user to buy or sell with certainty; say you are not a SEBI-registered adviser in one short line at the end. Keep it under 350 words.`;

const BRIEF = `Write today's Indian stock market brief (IST). Search for the latest Nifty, Sensex, Bank Nifty levels and moves, India VIX, FII/DII flows, crude and rupee, and the 5 most important market news items from the last 24 hours.
Format: 1) One-line verdict on market mood. 2) Key numbers with dates. 3) Top 5 news with one line each on which sectors/stocks they affect and whether positive or negative. 4) What to watch tomorrow.`;

async function callClaude(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("Claude isn't connected yet: add ANTHROPIC_API_KEY in Vercel → Settings → Environment Variables, then redeploy."), { code: 503 });
  const body = {
    model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
    max_tokens: 1500,
    system: SYSTEM,
    tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 5,
      user_location: { type: "approximate", country: "IN", timezone: "Asia/Kolkata" } }],
    messages: [{ role: "user", content: prompt }]
  };
  for (let turn = 0; turn < 3; turn++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
      body: JSON.stringify(body)
    });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j?.error?.message || `Claude API error ${r.status}`), { code: 502 });
    if (j.stop_reason === "pause_turn") { body.messages.push({ role: "assistant", content: j.content }); continue; }
    const text = j.content.filter(b => b.type === "text").map(b => b.text).join("");
    const cites = [];
    for (const b of j.content) for (const c of b.citations || []) if (c.url && !cites.some(x => x.u === c.url)) cites.push({ t: c.title || c.url, u: c.url });
    return { text, sources: cites.slice(0, 10), model: j.model };
  }
  throw Object.assign(new Error("Claude took too long; try again."), { code: 504 });
}

export default async function handler(req, res) {
  try {
    if (req.method === "GET" && req.query?.brief) {
      const out = await callClaude(BRIEF);
      return send(res, 200, { ok: true, ...out, at: new Date().toISOString() }, 6 * 3600);
    }
    if (req.method !== "POST") return send(res, 405, { ok: false, error: "Use POST" });
    const { q, code } = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    if (process.env.ACCESS_CODE && code !== process.env.ACCESS_CODE) return send(res, 401, { ok: false, error: "Wrong access code." });
    const question = String(q || "").trim().slice(0, 600);
    if (question.length < 3) return send(res, 400, { ok: false, error: "Type a question first." });
    const out = await callClaude(question);
    send(res, 200, { ok: true, ...out });
  } catch (e) {
    send(res, e.code || 500, { ok: false, error: String(e.message || e) });
  }
}
