# Nifty Playbook

A website for learning and tracking the Indian stock market. It gets its data like this:

- **Live, free data on every visit:** Nifty, Sensex, Bank Nifty, India VIX, 50 large-cap stocks, ETFs, gold, silver, USD/INR and Brent crude, from Yahoo Finance's public chart data. Prices may lag by about 15 minutes.
- **Trend signals calculated live:** 5, 10, 20, 50 and 200-day moving averages, 14-day RSI and weekly pivot levels, which drive the "Up or down?" panel and the "Buy today?" calls.
- **News:** headlines from Economic Times, Livemint, Business Standard, Moneycontrol and Google News RSS feeds, each tagged with a rough sentiment.
- **Claude:** one tap opens your question in the Claude app, with today's numbers attached, for live, sourced research.

You deploy it once. Nothing has to be pushed to GitHub each day.

## Files

| File | What it does |
|---|---|
| `index.html` | The whole website (scorecard, direction panel, ETFs, news, Ask Claude, guide) |
| `fundamentals.json` | The 50 stocks' quality, growth, P/E and dividend data from Screener.in. Update it once a quarter after results. |
| `api/market.js` | Indices, trend indicators, pivots, metals, rupee, crude and ETFs |
| `api/quotes.js` | Live prices and 52-week high/low for the stocks |
| `api/news.js` | News headlines with sentiment |
| `api/ask.js` | Claude research and the daily brief |

## Deploy on Vercel (one time, about 5 minutes)

**Option A: Vercel website, with GitHub**
1. Create a new GitHub repo, for example `nifty-playbook`, and upload all the files in this folder, keeping the `api` folder.
2. On vercel.com, choose **Add New → Project**, import the repo and click **Deploy**. No build settings are needed.

**Option B: Vercel CLI, no GitHub**
```bash
npm i -g vercel
cd nifty-playbook
vercel          # first time: log in and accept the defaults
vercel --prod   # publish to your live link
```

Your site is now live at `https://<project>.vercel.app`, and the free data works straight away.

## Ask Claude (free with your Claude account)

The **Ask in Claude** and **Get today's brief in Claude** buttons open claude.ai (or the Claude app) with your question already typed in, along with today's market numbers. No API key or extra cost is needed. As a backup, the question is also copied to your clipboard, so you can paste it if Claude opens empty.

`api/ask.js` is kept for later: if you ever add an `ANTHROPIC_API_KEY`, the site could show answers on the page itself.

## Keeping it accurate

- **Prices, trend, gold and news:** automatic.
- **`fundamentals.json`:** after each quarterly results season (Jan, Apr, Jul, Oct), refresh `pe`, `q` (ROE or ROCE), `g` (5-year profit growth) and `dy` from screener.in, or ask Claude to do it. P/E and dividend yield already adjust daily to the live price.
- **RBI repo rate:** edit `macro.repo` in `fundamentals.json` after each RBI policy meeting.

## Notes

- Yahoo's chart endpoint is free and unofficial. If it ever changes, only `api/_lib.js` (`chart()`) needs updating.
- This site only reads data. It never places trades. This is research, not investment advice.
