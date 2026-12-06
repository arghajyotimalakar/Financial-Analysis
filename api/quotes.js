// GET /api/quotes?symbols=TCS,INFY,M&M  — live price, previous close and 52-week high/low (NSE, via free Yahoo data).
import { chart, pool, send, round, istLabel } from "./_lib.js";

export default async function handler(req, res) {
  const raw = String(req.query?.symbols || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
  const symbols = [...new Set(raw)].filter(s => /^[A-Z0-9&\-]{1,20}$/.test(s)).slice(0, 60);
  if (!symbols.length) return send(res, 400, { ok: false, error: "Pass ?symbols=TCS,INFY" });
  const got = await pool(symbols, 10, s => chart(`${s}.NS`, "1y"));
  const quotes = {};
  symbols.forEach((s, i) => {
    const c = got[i];
    if (!c || c.error) { quotes[s] = { error: c?.error || "unavailable" }; return; }
    const year = c.bars.filter(b => b.t > c.time - 365 * 86400);
    const hi = Math.max(...year.map(b => b.h ?? b.c), c.price);
    const lo = Math.min(...year.map(b => b.l ?? b.c), c.price);
    quotes[s] = { p: round(c.price), prev: round(c.prev), chg: c.prev ? round((c.price / c.prev - 1) * 100) : null, hi: round(hi), lo: round(lo), at: istLabel(c.time) };
  });
  send(res, 200, { ok: true, quotes, source: "Yahoo Finance (free, may be delayed ~15 min)" }, 180);
}
