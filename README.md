# HostZero

A Solana terminal for exploring trading activity and preparing token distribution campaigns. Only the configured HostZero mint can supply terminal data. The project registry remains separate.

## Run

Serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/ . Run `node --test test.cjs` with Node 22 or newer. No build step or API key is required. GitHub Pages serves the root of gh-pages. Keep .nojekyll and bump query versions in index.html on deployment.

## Market feed

The terminal requests no market data until its mint is configured. With an official mint, it reads only the matching SOL pair with the largest reported USD reserves. Each fill must carry both expected mint addresses. No global pool discovery or unrelated fallback feeds are used. If the source fails, only previously verified same-mint data can remain visible, with a delay notice.

Seven five-second plots show different metrics of this one asset. Panel readings use the last observed five-second window. Navigation totals span the observed fills. Each trade time links to Solscan.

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


## Live configuration and delivery feed

Deploy `schema.sql` in the intended Supabase project once. Use only a publishable key in `config.js`. Both public relations grant visitors read access only. The `check` row isolates testing from the default `official` subscription. Both rows are public. Never publish secrets or private user data.

With the authenticated operator CLI installed, use `python -B publish.py --mint ADDRESS` or `python -B publish.py --x HANDLE`. Pass `clear` to remove a value. Add `--check` for QA. Verify the mint with the issuer first. The tool checks address format only. One database update increments the revision. Active clients receive an invalidation, fetch the row again, clear old market state on mint change and look for the matching pool. No Pages deployment is needed. Delayed listings, a disconnected browser or upstream rate limits can delay market data.

For the live read model, have a trusted indexer upsert the dashboard object above into `public.hostzero_data_v1.payload` under channel `official`. Use the same mint as the live configuration. Choose one dashboard source. Leave `api` unset when using the live projection alone. The schema and browser subscription do not index Solana or send transactions.

- Include `mint` and `finalized: true` for confirmed events. A delivery needs `kind` set to `delivery` or `infection`, `wallet`, `signature` and an ISO UTC `time`. Attach `agent`, `reason` and `generation` when known. Keep the earliest receipt per wallet up to date with any subsequent observations.
- When evidence exists, include `purchaseSignature` and `purchaseTime` for a later buy, a numeric `balance` for a balance observation, and `parent`, `accepted: true` and `acceptanceSignature` for an accepted invitation. A zero balance does not identify a sale. Missing observations remain unknown.
- Publish selection notes via `decisions` with `mint`, `wallet`, `agent` (HZ.0 through HZ.7), `time` and `reason`. Never treat a decision as a delivery.
- Verify transaction status, source, destination, token amounts and ownership in the indexer before publishing. The frontend filters the projection and links to receipts. It cannot authenticate an event from a signature string alone.

## Reference review

| Surface | HostZero behavior |
| --- | --- |
| Terminal and chart | The terminal opens on the price and volume chart. Switch to paths to inspect accepted invitations. See deliveries and trades in separate feeds. Only the official mint populates market views. |
| Agent windows | HZ.0 coordinates the record view. HZ.1 through HZ.7 inspect seven signals from one market. Decisions, deliveries and outcomes remain separate. |
| Archive and infected | Use the header count, Infections tab or `#/archive/infected`. Find a wallet, filter outcomes, inspect the proof and export records. |
| Wallet, web and trades | Inspect delivery context, follow-up activity and observed fills. No unrelated market discovery. |
| Holders and history | Explore indexed balances, reward receipts and time series. |
| Training | Compare campaign results once supplied by the indexer. |
| Launchpad and campaigns | Prepare, review and export requests. Publishing requires an intake API and an authorized executor. |
| How it works, self-portrait, docs and policies | Explain the experiment, its data sources and counting rules. |

No external launch registry, historical agent logs or other tokens are carried over.

