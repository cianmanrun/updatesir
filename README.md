# HostZero

How far can one wallet spread a token? This independent pre-launch frontend explores participation across eight generations. The model starts from one root and counts accepted contacts. Receiving an unsolicited transfer is insufficient evidence of a referral.

## Run

Serve this folder with `python -m http.server 8080 --bind 127.0.0.1` and open http://127.0.0.1:8080/ . No build, environment variables, API keys or package installation are necessary. Run `node --test test.cjs` from the repository root with Node 22 or newer.

## What works

- Compare deterministic branching runs with mathematical expectations. Change activation, contacts or seed. Inspect the path to an individual node and export its tree.
- Compare eight strategy profiles and calculate the reproduction ratio of an observed round.
- Save up to 50 runs locally. Draft a token with artwork or calculate a campaign budget, edit and export plans. Clearing site storage removes local saves.
- Read the experiment guide, methodology, terms and privacy notes. Download the logo or a text portrait of the current run.

## Boundaries

The network and its curves are local examples. There is no public mint, wallet integration, trained agent service, payment handling or chain indexer in this release. Public records start empty. X and CA remain TBA. Do not paste secrets into the forms. Drafts are browser-local and unencrypted.

## Publishing

The source branch is main. GitHub Pages serves the static files at the root of gh-pages. Use relative resource paths and hash-based routes for project subpaths. Keep .nojekyll and bump the asset query versions in index.html when updating styles or scripts. The static site does not contact data APIs.
