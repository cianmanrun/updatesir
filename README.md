# GUEST

Official ticker: **$GUEST**. The public name and artwork are independent of the mint, configured through the existing live channel. The v1 database identifiers, wallet message prefixes, and transaction memo formats retain the HostZero namespace for verification compatibility. G.0–G.7 are display aliases for the underlying HZ.0–HZ.7 IDs.

A Solana terminal for exploring trading activity and launching Pump coins and running opt-in distribution campaigns. Only the configured mint can supply the main chart. External markets have a separate read-only observer board. The project registry remains separate.

## Run

Serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/ . Install with `npm ci` on Node 22 or newer, then `npm test` and `npm run build`. A browser bundle is included. The tests use an isolated in-memory transport and do not send mainnet transactions. GitHub Pages serves the root of gh-pages. Keep .nojekyll and bump query versions in index.html on deployment.

## Market feed

The terminal requests no market data until an official mint or an explicitly labeled market preview is configured. With an official mint, it reads only the matching SOL pair with the largest reported USD reserves. Each fill must carry both expected mint addresses. Pool discovery falls back to a same-mint Pump SOL pair on DexScreener. The external observer feed never supplies the main market. If the source fails, only previously verified same-mint data can remain visible, with a delay notice.

Seven five-second plots show different metrics of this one asset. Panel readings use the last observed five-second window. Navigation totals span the observed fills. Each trade time links to Solscan.

## GUEST integration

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

## Mainnet operations

1. Apply `schema.sql`, `operations.sql` `worker.sql` and `activation.sql` in order to the same Supabase project. Use the publishable client key only. Never copy privileged credentials to Pages. Install the CLI and deploy only the scoped function with `supabase functions deploy hostzero-v1 --remote=PROJECT_REF --use-api --no-verify-jwt`. It is a public endpoint with operation-specific signature, receipt, input and rate checks. The service key is a built-in server secret. The public tables deny browser writes.
2. Set the endpoint in `config.js` and allow its exact HTTPS and WSS origins in `index.html`. Set the private `HOSTZERO_SOLANA_RPC` secret to a dedicated **mainnet** provider for sustained capacity. The fallback providers are shared public endpoints. Verify the genesis hash on deployment and before changing providers. The application does not take custody or broadcast for the user.
3. Connect a compatible Solana Wallet Standard wallet with mainnet sign-and-send, message signing for metadata and versioned transactions for an initial purchase. Signatures remain in the wallet. The short-lived new mint signer is generated in the user's browser. Only the browser submits transactions via the connected wallet. The function does not accept arbitrary broadcasts.
4. Launch metadata is public as soon as the signed upload succeeds. Rejection during creation does not revoke previously published metadata. Only finalized matching Pump create_v2 receipts with matching metadata are accepted. A buy is part of creation or the entire transaction fails. Atomic launches with a buy require the [public lookup table](https://solscan.io/account/6rZuW7Kh9C5dGENPChACcyDd6vJ1KdT5XeFVEPvYb2uW). The client checks it is active and frozen and compiles only locally constructed instructions against it.
5. A confirmed launch is also a distribution root. A campaign for an existing mint is a signed public memo binding the reviewed plan digest to its payer. This is independent of mint ownership. Sharing a link costs nothing. Joining requires a memo paid by the accepting wallet. Only the root can submit a recorded token delivery to an enrolled wallet. The server matches the campaign memo, signer, checked SPL transfer and recipient balance increase. A database uniqueness constraint prevents duplicate recorded deliveries. It cannot stop a second wallet transaction signed by the user. Always inspect pending receipts before retrying.
6. Signed transaction references are retained for receipt verification in the browser. An operator can retry a known transaction by POSTing JSON to `/functions/v1/hostzero-v1` with `action=record`, `kind`, `mint` and `signature`, plus the exact plan for campaigns, campaign and parent for joins, or campaign and recipient for deliveries. Retrying verification never resends the transaction.
7. Delivery follow-ups run on the server. The terminal can also suggest matches and request a manual check from a wallet page. Positive wallet deltas, an eligible Pump or PumpSwap buy instruction, a later finalized slot and SOL debit are required for the purchase signal. Other transaction routes may be missed. This is not an exhaustive indexer. Top-account samples are collected on demand. Account counts are distinct from unique owner counts.
8. The seven signals are deterministic analytics. Campaign ranking can use accepted invitations. Budget percentages do not grant authority over funds. Only verified opt-ins enter the queue. Community campaign owners confirm individual or batched deliveries. The independent official operator is documented below. The optional dashboard projection below is for externally verified observations only.

Run a mainnet acceptance test with a funded operator and a separate accepting wallet before a public rollout. Inspect the signed metadata, simulation, network fee, optional order, launch receipt, invitation, delivery and final balances. Keep QA receipts out of production. No automated test issues a token or transfers funds.

## Live configuration and delivery feed

Deploy `schema.sql` in the intended Supabase project once. Use only a publishable key in `config.js`. Both public relations grant visitors read access only. The `check` row isolates testing from the default `official` subscription. Both rows are public. Never publish secrets or private user data.

With the authenticated operator CLI installed, use `python -B publish.py --mint ADDRESS` or `python -B publish.py --x HANDLE`. Pass `clear` to remove a value. Add `--check` for QA. Verify the mint with the issuer first. The tool checks address format only. One database update increments the revision. Active clients receive an invalidation, fetch the row again, clear old market state on mint change and look for the matching pool. No Pages deployment is needed. Delayed listings, a disconnected browser or upstream rate limits can delay market data.

For the live read model, have a trusted indexer upsert the dashboard object above into `public.hostzero_data_v1.payload` under channel `official`. Use the same mint as the live configuration. Choose one dashboard source. Leave `api` unset when using the live projection alone. The schema and browser subscription do not index Solana or send transactions.

- Include `mint` and `finalized: true` for confirmed events. A delivery needs `kind` set to `delivery` or `infection`, `wallet`, `signature` and an ISO UTC `time`. Attach `agent`, `reason` and `generation` when known. Keep the earliest receipt per wallet up to date with any subsequent observations.
- When evidence exists, include `purchaseSignature` and `purchaseTime` for a later buy, a numeric `balance` for a balance observation, and `parent`, `accepted: true` and `acceptanceSignature` for an accepted invitation. A zero balance does not identify a sale. Missing observations remain unknown.
- Publish selection notes via `decisions` with `mint`, `wallet`, `agent` (HZ.0 through HZ.7), `time` and `reason`. Never treat a decision as a delivery.
- Verify transaction status, source, destination, token amounts and ownership in the indexer before publishing. The frontend filters the projection and links to receipts. It cannot authenticate an event from a signature string alone.

## Reference review

| Surface | GUEST behavior |
| --- | --- |
| Terminal and chart | The terminal opens on the price and volume chart. Switch to paths to inspect accepted invitations. See deliveries and trades in separate feeds. Only the official mint populates market views. |
| Agent windows | HZ.0 coordinates the record view. HZ.1 through HZ.7 inspect seven signals from one market. Decisions, deliveries and outcomes remain separate. |
| Archive and infected | Use the header count, Infections tab or `#/archive/infected`. Find a wallet, filter outcomes, inspect the proof and export records. |
| Wallet, web and trades | Inspect delivery context, follow-up activity and observed fills. No unrelated market discovery. |
| Holders and history | Explore indexed balances, reward receipts and time series. |
| Training | Compare observed repeat purchases and recorded delivery outcomes. |
| Launchpad and campaigns | Review, preflight, sign and track finalized Pump launches, campaign registrations, opt-ins and token deliveries. |
| How it works, self-portrait, docs and policies | Explain the experiment, its data sources and counting rules. |

No external launch registry, historical agent logs or other tokens are carried over.



## Operations and attribution

- The GUEST delivery job runs once per minute using pg_cron. It calls the Edge Function only for due work, via pg_net and a single-use, expiring ticket. Each invocation leases up to three deliveries, checks finalized balances and scans up to four destination-account signatures per record. A cursor preserves gaps across pages. Failed leases retry. Older records refresh less often. The worker never signs or broadcasts. If moving projects, change the private function URL inside worker.sql before deployment.
- Inspect cron.job_run_details for hostzero-delivery-observer-v1 and the due_at, scanned_at and last_error columns of hz_tasks with operator permissions. Pause the named job before maintenance. A scheduled tick is not proof of a successful observation. Check the follow-up slot and receipt. Browser notifications only reflect changes after publication.
- hz_rank estimates a recorded seven-day SOL purchase from invitation depth and prior purchase evidence. Its empirical prior uses ten equivalent samples. It abstains below 30 mature observations, below five in a segment, or when the population has only one outcome. A missing observation is not proof that someone never bought. No score is a payment authorization.
- /#/rewards checks direct creator balances in SOL and USDC with the Pump SDK. Never assign a shared wallet balance to a specific token. The lookup covers direct vaults, not fee-sharing configurations, pending unswept fees or other currencies. Settlement uses the same connected wallet and preserves previously open wrapped SOL accounts. Claims are checked via signature status, not posted as per-token earnings. The authenticated application does not store wallet private keys.


## Official Pump activation

1. Run the authenticated publisher with `python publish.py --mint ADDRESS`. Publishing a different mint clears the activation pointer. Publishing the same mint again preserves progress. Use `--check` for a separate configuration that never creates an official receipt. Use `--mint clear` to take the mint off the terminal.
2. A database trigger queues a read-only job on change. A ten-second cron tick only sends requests for due jobs. A one-time ticket binds each scan to its mint, revision and attempt. Inspect `hz_activation` for phase, retry time and verified signature. The scanner walks finalized mint history backwards with overlap and checks Pump create or create_v2, the mint, transaction result and signing user. It never fetches an external token URI. Indexing time depends on RPC availability, history size and finality.
3. Open `#/official` for the verified root and invitation. A Pump launch outside the app is an external campaign, not a community launch. Replacing the official mint hides previous external campaigns without deleting confirmed history. The creating user needs an available balance of that token and SOL to distribute. A CA alone grants no spending permission.
4. The root may approve one transfer or up to four recipients per transaction. A batch memo binds the ordered recipient array to its campaign. The verifier checks enrollment, destination ownership, checked transfers and net increases before inserting all records together. Each child uses `signature:index` as the internal receipt ID. Explorer links use the unmodified transaction signature. Fee allocation sums to the original network fee. To retry verification supply `recipients` in original order instead of `recipient`. Never resend an uncertain payment before checking its status.
## Official dispatch service

Only the public Solana operator address is committed. The host runs a single Windows scheduled task as its logged-in owner. Keep the machine online, awake and signed in. GitHub Pages and the database do not sign. Moving the service to a server requires an explicit signer migration.

* Deploy operator.sql after activation.sql and deploy the hostzero-v1 function. Use Node 24, npm ci --ignore-scripts, and the versions in the lockfile. Keep operator.cjs, operator.ps1, start-operator.ps1, config.js and their dependencies in a reviewed private runtime directory outside the Git checkout. Never point a funded task at a changing branch.
* On initial provisioning only, operator.ps1 setup creates a separate Solana wallet using Windows CurrentUser protection under %LOCALAPPDATA%/HostZeroOperator. This installation already has a wallet. The public key printed by operator.ps1 check must match the pinned address in the server, client and worker. Never reuse an old unrelated key or overwrite existing state. Use operator.ps1 backup to save an owner-controlled Solana keypair to encrypted offline storage. This manual export is plaintext. Never upload it. Use restore only on a clean owner profile and move the private receipts database after stopping the original task.
* Install start-operator.ps1 once. Run operator.ps1 status to check the heartbeat. To pause, use operator.ps1 stop. Pending broadcasts may still finalize. Review the journal before resuming. After confirming the original task has exited, clear the local paused flag and start HostZero-Official-v1 again from Task Scheduler.
* For a real launch, independently verify the owner-controlled mint, SOL pair, fee assignment, budget and the wallet recovery plan. Never use the operator address for an unrelated project. The official program requires the Pump sharing configuration to have a single 10000 bps shareholder matching the pinned operator wallet. The issuer retains its own deployment wallet.
* After the operator is funded for startup fees, publish the exact mint with python publish.py --mint ADDRESS --operate on the operator host. The ordinary publisher alone does not pin a mint. The separate --preview ADDRESS command never enables a worker and works only before the official configuration is present. Clear a preview with --preview clear.
* Only signed opt-ins qualify. The worker claims distributable SOL fees from the shared Pump vault, checks finalized net proceeds, buys at most the unfilled queue up to 100 tokens and delivers one token per wallet. The 100-token figure is a refill size, not a daily quota. New token accounts require rent. The default policy reserves 0.01 SOL, waits for at least 0.0001 SOL in distributable rewards, and limits outgoing costs including rent to 0.01 SOL per transaction and 0.05 SOL over 24 hours. The maximum purchase slippage setting is 1%. The check against available collected proceeds is conservative. An external deposit does not count as reward income.
* A private SQLite journal records each signed transaction before submission. Retries use identical bytes. An expired transaction whose outcome remains unknown blocks new orders until reviewed. Do not delete the journal or launch a second copy. Inspect status.json, signature status and the receiver account before taking any recovery action.
* The dashboard displays signed operator reports and links to recent receipts. Net claims exclude network costs. Indexed creator distributions triggered by third parties are not included in worker income. Quotes and automated tests do not establish that a live payment succeeded.
* The market chart uses confirmed Pump and PumpSwap events over Solana logsSubscribe with indexed trade reconciliation. USD prices use the indexed SOL conversion rate. A confirmed log may be revised. The delivery counter requires separate finalized proof. Public RPC and indexer outages may delay updates.


## Independent observer board

Apply watch.sql and chart.sql on the linked Supabase project after the existing schema. Deploy the hostzero-watch Edge Function with --no-verify-jwt and run watch-start.sql. Anonymous calls cannot start a job. The database issues a single-use UUID that expires after 18 seconds. The function consumes it before contacting any feed. Only summary, evidence, bounded scan history and the exact configured market tape are readable by visitors. No signing keys or wallet calls are needed.

The clock runs every 20 seconds with up to two indexed market scans and up to three total observer changes per pass, prioritizing oldest scans. Alternate passes reserve one slot for the configured main market. A 429 pauses indexing for 75 seconds while independent confirmed Solana subscriptions can still sample active pools. Samples older than 190 seconds are marked stale. Each window keeps 60 scans. A separate confirmed-log subscription reports recent SOL swaps. Chart history is bounded to 6,000 fills or two hours of data observed during the page session. The shared chart tape contains at most 300 fills. No gap is filled with fake prices.

The twelve rules are deterministic. The chronological comparison partitions each market sample at its middle timestamp. First-half rule matches are compared with first-half nonmatches on subsequent observed buys. These observational rates are not predictions or enrollment signals. The existing mature campaign ranking remains independent. To suspend the observer jobs run SELECT cron.unschedule('hostzero-watch-v1') on the linked project. No changes to the campaign or operator are required.

## Official selection and follow-up

Apply selection.sql after the activation, follow-up and observer migrations. Read-only views hz_priority, hz_decisions and hz_effectiveness share the active mint and campaign boundary. The operator reads the first 100 positions and confirms the front address and enrollment again after simulation. No unaffiliated wallet can join through a scan. Nonofficial campaigns retain their own settings.

The scheduler considers the oldest windows every 20 seconds, subject to backoff. Rotation eligibility starts at 90 seconds. At most one rule is frozen per verified join. A scan must be at most 190 seconds old at registration. A missed match leaves a signed wallet in the open cohort. Waits over 15 minutes take precedence by slot. The score uses completed, successfully scanned seven-day windows. It is an observed rate, not a causal effect. Unmatched wallets and matched wallets remain subject to the same stock and fee checks.

Run npm ci and npm test with Node 24. The selection suite runs the migration and tests in an isolated in-memory PostgreSQL environment. It does not submit any transactions.
