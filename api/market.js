// GET /api/market — indices, trend indicators, pivots, gold/silver, rupee, crude, ETFs.
import { chart, pool, send, round, istLabel, istDay } from "./_lib.js";

const sma = (a, n) => (a.length >= n ? a.slice(-n).reduce((s, x) => s + x, 0) / n : null);

function rsi(closes, n = 14) {
  if (closes.length <= n) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; d > 0 ? (g += d) : (l -= d); }
  g /= n; l /= n;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  return l === 0 ? 100 : 100 - 100 / (1 + g / l);
}

// Classic pivots from a high/low/close
const pivots = (h, l, c) => { const p = (h + l + c) / 3; return { p, r1: 2 * p - l, s1: 2 * p - h, r2: p + (h - l), s2: p - (h - l) }; };

// Previous completed ISO week's high/low/close (Mon–Fri), in IST
function lastWeek(bars) {
  const wk = b => { const d = new Date((b.t + 19800) * 1000); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };
  const cur = wk(bars.at(-1)), groups = {};
  for (const b of bars) (groups[wk(b)] ||= []).push(b);
  const keys = Object.keys(groups).sort();
  const nowDow = (new Date(Date.now() + 19800e3).getUTCDay() + 6) % 7; // 5,6 = weekend
  const key = nowDow >= 5 ? cur : keys[keys.indexOf(cur) - 1];
  const g = groups[key] || groups[cur];
  return { h: Math.max(...g.map(b => b.h ?? b.c)), l: Math.min(...g.map(b => b.l ?? b.c)), c: g.at(-1).c };
}

const IDX = { nifty: "^NSEI", sensex: "^BSESN", bankNifty: "^NSEBANK", vix: "^INDIAVIX", usdinr: "INR=X", brent: "BZ=F", gold: "GC=F", silver: "SI=F" };
const ETFS = ["NIFTYBEES.NS", "BANKBEES.NS", "GOLDBEES.NS", "JUNIORBEES.NS", "SILVERBEES.NS"];

export default async function handler(req, res) {
  try {
    const keys = Object.keys(IDX);
    const got = await pool(keys, 8, k => chart(IDX[k], k === "nifty" ? "2y" : "1y"));
    const M = Object.fromEntries(keys.map((k, i) => [k, got[i]]));
    const n = M.nifty;
    if (!n || n.error) throw new Error("Nifty data unavailable: " + (n?.error || ""));

    const closes = n.bars.map(b => b.c);
    // include the live price as "today" if the last bar is not today yet
    const px = n.price;
    const chg = (o) => (o && !o.error && o.prev ? round((o.price / o.prev - 1) * 100, 2) : null);
    const oneYear = n.bars.filter(b => b.t > n.time - 365 * 86400);
    const recBar = n.bars.reduce((a, b) => (b.c > a.c ? b : a));
    const lowBar = oneYear.reduce((a, b) => (b.c < a.c ? b : a));
    const last6 = n.bars.slice(-6);
    const lw = lastWeek(n.bars);
    const wp = pivots(lw.h, lw.l, lw.c);
    const nowIst = new Date(Date.now() + 19800e3), todayIst = nowIst.toISOString().slice(0, 10);
    const liveSession = istDay(n.bars.at(-1).t) === todayIst && (nowIst.getUTCHours() * 60 + nowIst.getUTCMinutes()) < 15 * 60 + 30;
    const yb = liveSession ? n.bars.at(-2) : n.bars.at(-1);
    const dp = pivots(yb.h ?? yb.c, yb.l ?? yb.c, yb.c);

    const fx = M.usdinr?.price;
    const goldInr10g = M.gold?.price && fx ? (M.gold.price * fx / 31.1035) * 10 : null;
    const silverInrKg = M.silver?.price && fx ? (M.silver.price * fx / 31.1035) * 1000 : null;

    const etf = await pool(ETFS, 5, s => chart(s, "1y"));

    const t = istLabel(n.time);
    send(res, 200, {
      ok: true,
      asOfSec: n.time,
      asOf: `${t.date}, last trade ${t.time} IST`,
      nifty: round(px), niftyChg: chg(n),
      sensex: round(M.sensex?.price), sensexChg: chg(M.sensex),
      bankNifty: round(M.bankNifty?.price), bankNiftyChg: chg(M.bankNifty),
      vix: round(M.vix?.price), vixChg: chg(M.vix),
      usdinr: round(fx), brent: round(M.brent?.price), brentChg: chg(M.brent),
      record: round(recBar.c), recordDate: istLabel(recBar.t).date,
      low: round(lowBar.c), lowDate: istLabel(lowBar.t).date,
      trend: {
        closes: last6.map(b => ({ d: istLabel(b.t).short, v: round(b.c) })),
        dma5: round(sma(closes, 5)), dma10: round(sma(closes, 10)), dma20: round(sma(closes, 20)),
        dma50: round(sma(closes, 50)), dma200: round(sma(closes, 200)), rsi: round(rsi(closes), 1),
        weekLow: Math.round(wp.s1), weekHigh: Math.round(wp.r1), downBreak: Math.round(wp.s2), upBreak: Math.round(wp.r2),
        dayS1: Math.round(dp.s1), dayR1: Math.round(dp.r1),
        method: "Moving averages and 14-day RSI from Nifty daily closes; range = weekly classic pivots (S1–R1) from last week's high/low/close."
      },
      metals: {
        gold10g: round(goldInr10g, 0), gold22_10g: round(goldInr10g ? goldInr10g * 22 / 24 : null, 0), goldChg: chg(M.gold),
        silverKg: round(silverInrKg, 0), silverChg: chg(M.silver),
        note: "International spot converted at the live USD/INR rate. Indian retail prices are higher (import duty, GST, making charges)."
      },
      etfs: ETFS.map((s, i) => { const e = etf[i]; return { t: s.replace(".NS", ""), p: e && !e.error ? round(e.price) : null, chg: chg(e), d: e && !e.error ? istLabel(e.time).short : "" }; }),
      sources: [{ t: "Yahoo Finance chart data (free, may be delayed ~15 min)", u: "https://finance.yahoo.com/quote/%5ENSEI/" }]
    }, 180);
  } catch (e) {
    send(res, 502, { ok: false, error: String(e.message || e) });
  }
}

export const _test = { rsi, sma, pivots, lastWeek };
