# HostZero

A Solana terminal for exploring trading activity and preparing token distribution campaigns. The homepage uses public PumpSwap data via GeckoTerminal. Public markets are separate from the HostZero launch registry.

## Run

Serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/ . Run `node --test test.cjs` with Node 22 or newer. No build step or API key is required. GitHub Pages serves the root of gh-pages. Keep .nojekyll and bump query versions in index.html on deployment.

## Market feed

The scanner selects up to seven distinct symbols paired with SOL. The headline counts deduplicated wallets and observed fills from the most recent pool windows. These are neither lifetime totals nor platform launch metrics. Market identity is the mint and pool address. Pool rankings can change. The official mint, if configured and indexed with a supported SOL pair, takes priority.

Timestamps link to Solscan. Candles are calculated from available swaps in 1, 5, 15 or 60 second buckets. Missing periods are omitted. Quotes, FDV, volume, repeat activity, contact estimates and token rewards have different meanings. The guide describes the denominators.

Public API responses can be delayed. The terminal batches requests and caches recent public responses, pauses in hidden tabs and backs off after rate limiting. Snapshot bars show cumulative buys and sells by lookback period if swaps are unavailable. If initial pool discovery fails, the app requests SOL pairs from public DEX Screener profiles. It labels the fallback and keeps individual trades separate. For high traffic use a dedicated market proxy with upstream cache and quota management. Change the endpoint and CSP together.

## HostZero integration

Set `window.HOSTZERO` in config.js. Keep unannounced values empty. `mint` is the public Solana mint, `x` the handle without @, and `api` an optional HTTPS base URL without a trailing slash. Permit the exact API origin in index.html connect-src and allow the Pages origin on the server. Never put credentials in the client.

### GET /v1/dashboard

Return JSON with project "HostZero" and mint equal to the configured address or null when unset. Values are scoped to this product. Include only finalized, verified records and ensure fields are correctly typed before publishing. Use an empty array for an empty collection.

| Field | Fields per object |
| --- | --- |
| metrics | hosts, rewardsSol, costSol |
| launches, campaigns | name, symbol, mint, root, hosts, depth, status, signature |
| holders | wallet, balance, share, kind, rewards, signature |
| history | time (ISO UTC), count (number), oldest first |
| events | wallet, parent (nullable), generation, kind, signature |
| rewards | symbol, amount, signature |
| outcomes | name, delivered, repeat |

### POST /v1/launches or /v1/campaigns

Review opens a summary. If the API is configured, explicit submission sends JSON with an Idempotency-Key. Return 2xx JSON with requestId for an accepted request. Requests are intake only. Authorize independently before any privileged action. Validate all inputs and media server-side. Enforce size limits, deduplicate retries and never trust the browser as proof of identity or payment.

Common fields are name, audience, date and image. A launch includes symbol, description, website, X, Telegram, pair, buy, priority and distribution. An optional image is a data URL. For campaigns name is the mint, with sol, share, unit, rate and attribution. HTML form numbers arrive as strings. Drafts are unencrypted in browser storage. The client does not manage keys or sign, pay, deploy, or distribute tokens. No backend is included.

