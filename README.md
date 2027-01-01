# HostZero

A Solana terminal for exploring trading activity and preparing token distribution campaigns. Only the configured HostZero mint can supply terminal data. The project registry remains separate.

## Run

Serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/ . Run `node --test test.cjs` with Node 22 or newer. No build step or API key is required. GitHub Pages serves the root of gh-pages. Keep .nojekyll and bump query versions in index.html on deployment.

## Market feed

The terminal requests no market data until its mint is configured. With an official mint, it reads only the matching SOL pair with the largest reported USD reserves. Each fill must carry both expected mint addresses. No global pool discovery or unrelated fallback feeds are used. If the source fails, only previously verified same-mint data can remain visible, with a delay notice.

Seven five-second plots show different metrics of this one asset. Header totals span the observed fills, not the token lifetime. Each trade time links to Solscan.

## HostZero integration

Set `window.HOSTZERO` in config.js. Keep unannounced values empty. `mint` is the public Solana mint, `x` the handle without @, and `api` an optional HTTPS base URL without a trailing slash. Permit the exact API origin in index.html connect-src and allow the Pages origin on the server. Never put credentials in the client.

### GET /v1/dashboard

Return JSON with project "HostZero" and mint equal to the configured address or null when unset. Values are scoped to this product. For every launch, campaign and outcome, include project equal to HostZero and the relevant community mint. Outcomes must match a listed campaign. Every holder, event, history and reward entry needs the official mint. Reject unrelated records at ingestion as well. Include only finalized, verified records and ensure fields are correctly typed before publishing. Use an empty array for an empty collection.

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

