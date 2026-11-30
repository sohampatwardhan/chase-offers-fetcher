# AGENTS.md

## Project overview

chase-offers-fetcher is a bookmarklet plus a static install page. The bookmarklet runs on Chase's Offers hub (while the user is signed in) and does two things: it clicks every "Add to card" button to activate all Chase Offers, then it fetches the offers list from Chase's customer-offers endpoint and downloads it as a cleaned JSON file. The cleaning keeps only what an AI needs to reason about the offers (account nickname and type, merchant, reward, dates, status, terms) and strips session tokens, account identifiers, account numbers, tracking tokens, and signed tracking URLs. The install page (`index.html`) also has a backup cleaner: drop a raw Chase offers export on it and it produces the same cleaned file, entirely in the browser.

Source of truth for the bookmarklet code is `bookmarklet.js`. The install page embeds the same code.

## Build and test

There is no build step and no test suite. The repo is a static JavaScript bookmarklet (`bookmarklet.js`) and a static HTML page (`index.html`). To check the bookmarklet still parses, run `node --check bookmarklet.js`. After changing the bookmarklet, update the copy embedded in `index.html` to match, and re-check the page's drag-to-bookmarks link still works.

## Contributing

PR rule: check for conflicts before submitting a fix – verify the target branch hasn't moved, test-merge onto the current head, and run the test suite on the merged tree before pushing or opening a PR. (This repo has no test suite; the `node --check` above is the check that applies.)
