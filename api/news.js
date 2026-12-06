// GET /api/news — latest Indian market headlines from free RSS feeds, with a simple word-based sentiment score.
import { getText, cached, send } from "./_lib.js";

const FEEDS = [
  { src: "Economic Times", u: "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms" },
  { src: "Livemint", u: "https://www.livemint.com/rss/markets" },
  { src: "Business Standard", u: "https://www.business-standard.com/rss/markets-106.rss" },
  { src: "Moneycontrol", u: "https://www.moneycontrol.com/rss/marketreports.xml" },
  { src: "Google News", u: "https://news.google.com/rss/search?q=Sensex+OR+Nifty+when:2d&hl=en-IN&gl=IN&ceid=IN:en" }
];

const POS = ["rally","rallies","gain","gains","surge","surges","jump","jumps","rise","rises","soar","record high","upgrade","upgrades","beats","strong","inflow","inflows","bullish","recover","recovers","rebound","rebounds","higher","buy","boost","cut rates","rate cut","eases","trade deal","outperform"];
const NEG = ["fall","falls","drop","drops","slump","slumps","crash","decline","declines","sell-off","selloff","downgrade","misses","weak","outflow","outflows","bearish","plunge","plunges","slide","slides","lower","rate hike","hikes","loss","losses","tumble","tumbles","sink","sinks","concern","fears","war","tariff","volatile","pressure"];

function decode(s) {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(+d)).trim();
}
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, "i")); return m ? decode(m[1]) : ""; };

export function score(title) {
  const t = ` ${title.toLowerCase()} `;
  const has = w => new RegExp(`[^a-z]${w.replace(/[-]/g, "\\-")}[^a-z]`).test(t);
  const p = POS.filter(has).length, n = NEG.filter(has).length;
  return p > n ? 1 : n > p ? -1 : 0;
}

export function parse(xml, src) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(m => {
    const x = m[0];
    let h = tag(x, "title"), u = tag(x, "link"), d = Date.parse(tag(x, "pubDate"));
    let source = src;
    if (src === "Google News") { const s = tag(x, "source"); if (s) source = s; h = h.replace(/\s+-\s+[^-]+$/, ""); }
    return { h, u, ts: Number.isFinite(d) ? d : 0, src: source, sent: score(h) };
  }).filter(n => n.h && /^https?:\/\//.test(n.u));
}

export default async function handler(req, res) {
  const items = await cached("news", 5 * 60 * 1000, async () => {
    const all = await Promise.allSettled(FEEDS.map(async f => parse(await getText(f.u, 6000), f.src)));
    const seen = new Set(), out = [];
    for (const r of all) if (r.status === "fulfilled") for (const n of r.value) {
      const key = n.h.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 60);
      if (!seen.has(key)) { seen.add(key); out.push(n); }
    }
    const cutoff = Date.now() - 3 * 86400e3;
    return out.filter(n => !n.ts || n.ts > cutoff).sort((a, b) => b.ts - a.ts).slice(0, 40);
  });
  send(res, items.length ? 200 : 502, { ok: items.length > 0, items, method: "Headlines from public RSS feeds; sentiment = positive vs negative market words in the headline (rough guide)." }, 300);
}
