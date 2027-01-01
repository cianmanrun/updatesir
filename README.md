# SIR frontend archive

[Browse the read-only GitHub Pages snapshot](https://cianmanrun.github.io/updatesir/)

This is an unofficial frontend archive of [sir.computer](https://sir.computer/). The main branch contains the frontend, local server, Windows launchers and captured public data. The gh-pages branch serves the snapshot without a backend. Wallet connections and submissions are disabled on the hosted copy.

Run on Node.js 22 or newer with node server.cjs --offline (http://127.0.0.1:45329/) or node server.cjs (http://127.0.0.1:45328/) for read-only public data from the original service. See README.txt for details.


## Public snapshot

The main feed was captured on Fri, 01 Jan 2027 08:42:08 GMT. Each response carries its own capture time. The static viewer does not simulate a live feed.

- [Docs](https://cianmanrun.github.io/updatesir/#/docs), [Terms](https://cianmanrun.github.io/updatesir/#/terms) and [Privacy](https://cianmanrun.github.io/updatesir/#/privacy) reproduce the source site's documentation and describe its service.
- 610 public detail records, including 316 projects, 237 launchpad entries and 57 campaigns.
- All 237 launchpad entries have chart responses. External images, uncaptured wallet details, pagination and new events still depend on the original service.
- See routes.txt for the captured routes. Each JSON sidecar under snapshot/ maps the accompanying file to its public URL and media type.

Public address fields matching a previous GitHub secret-scanning alert have been withheld. This archive does not operate the original service.
