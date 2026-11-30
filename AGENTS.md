# AGENTS.md

## Project overview

chase-offers-fetcher is a bookmarklet plus a static install page. The bookmarklet runs on Chase's Offers hub (while the user is signed in) and does two things: it clicks every "Add to card" button to activate all Chase Offers, then it fetches the offers list from Chase's customer-offers endpoint and downloads it as a cleaned JSON file. The cleaning keeps only what an AI needs to reason about the offers (account nickname and type, merchant, reward, dates, status, terms) and strips session tokens, account identifiers, account numbers, tracking tokens, and signed tracking URLs. The install page (`index.html`) also has a backup cleaner: drop a raw Chase offers export on it and it produces the same cleaned file, entirely in the browser.

Source of truth for the bookmarklet code is `bookmarklet.js`. The install page embeds that same source in `#bookmarklet-source` and percent-encodes it into the drag-to-bookmarks link.

## Build and test

There is no build step. The repo is a static JavaScript bookmarklet (`bookmarklet.js`) and a static HTML page (`index.html`).

- `node --check bookmarklet.js` checks that the bookmarklet still parses.
- `node --test` checks syntax, that `index.html` embeds the same `bookmarklet.js` source, that the bookmarklet `javascript:` link is `encodeURIComponent`-encoded, that the customer-offers request sends the Chase gateway headers, that 401/403 shows the sign-in message, and that the cleaned file drops tokens, ids, and header values. Tests mock `fetch`. They never call Chase.

After changing `bookmarklet.js`, copy it into the `#bookmarklet-source` block in `index.html`. `node --test` fails if the two copies diverge. GitHub Actions runs both checks on push and pull request.

## Contributing

PR rule: check for conflicts before submitting a fix – verify the target branch hasn't moved, test-merge onto the current head, and run `node --check bookmarklet.js` and `node --test` on the merged tree before pushing or opening a PR.
