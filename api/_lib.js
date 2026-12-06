// Shared helpers for the API routes (files starting with "_" are not exposed as routes on Vercel).

const UA = "Mozilla/5.0 (compatible; NiftyPlaybook/1.0)";
const memo = new Map(); // per-instance cache: key -> {t, v}

export async function cached(key, ttlMs, fn) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = await fn();
  memo.set(key, { t: Date.now(), v });
  return v;
}

export async function getText(url, timeoutMs = 8000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

// Free daily price history from Yahoo Finance's public chart endpoint (no API key).
export async function chart(symbol, range = "1y") {
  return cached(`c:${symbol}:${range}`, 4 * 60 * 1000, async () => {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d&includePrePost=false`;
    let txt;
    try { txt = await getText(url); }
    catch { txt = await getText(url.replace("query1", "query2")); }
    const res = JSON.parse(txt)?.chart?.result?.[0];
    if (!res) throw new Error(`no data for ${symbol}`);
    const q = res.indicators?.quote?.[0] || {};
    const ts = res.timestamp || [];
    const bars = ts.map((t, i) => ({ t, o: q.open?.[i], h: q.high?.[i], l: q.low?.[i], c: q.close?.[i] }))
      .filter(b => Number.isFinite(b.c));
    const m = res.meta || {};
    const price = Number.isFinite(m.regularMarketPrice) ? m.regularMarketPrice : bars.at(-1)?.c;
    const lastBarDay = bars.length ? istDay(bars.at(-1).t) : null;
    const tradeDay = m.regularMarketTime ? istDay(m.regularMarketTime) : lastBarDay;
    // previous close = last completed session's close
    const prev = lastBarDay === tradeDay ? bars.at(-2)?.c : bars.at(-1)?.c;
    return { symbol, price, prev, time: m.regularMarketTime || bars.at(-1)?.t, currency: m.currency, bars };
  });
}

export function istDay(sec) {
  return new Date((sec + 19800) * 1000).toISOString().slice(0, 10);
}

export function istLabel(sec) {
  const d = new Date((sec + 19800) * 1000);
  const mon = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][d.getUTCMonth()];
  const hh = String(d.getUTCHours()).padStart(2, "0"), mm = String(d.getUTCMinutes()).padStart(2, "0");
  return { date: `${d.getUTCDate()} ${mon} ${d.getUTCFullYear()}`, short: `${d.getUTCDate()} ${mon}`, time: `${hh}:${mm}` };
}

// Run async jobs with limited concurrency.
export async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      try { out[k] = await fn(items[k]); } catch (e) { out[k] = { error: String(e.message || e) }; }
    }
  }));
  return out;
}

export function send(res, status, body, cacheSeconds = 0) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (cacheSeconds) res.setHeader("Cache-Control", `public, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 4}`);
  else res.setHeader("Cache-Control", "no-store");
  res.status(status).send(JSON.stringify(body));
}

export const round = (x, d = 2) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
