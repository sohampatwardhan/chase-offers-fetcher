# chase-offers-fetcher

A bookmarklet that activates all your Chase Offers, then downloads them as a cleaned JSON file you can hand to an AI.

## What it does

Chase Offers only pay out if they are activated, and most people never see most of theirs. This bookmarklet does two jobs in one click:

1. It clicks every "Add to card" button on the Chase Offers hub, so all your offers get activated.
2. It downloads the full offers list as `chase-offers-YYYY-MM-DD.json`, cleaned up so it is safe to share with an AI.

## How to use it

1. Drag the bookmarklet from the install page to your bookmarks bar. (The install page is `index.html` in this repo.)
2. Go to https://secure.chase.com/web/auth/dashboard#/dashboard/merchantOffers/offer-hub and sign in to Chase.
3. Click the bookmarklet in your bookmarks bar. Leave the tab alone while it works.
4. A cleaned JSON file downloads. Attach that file to your AI chat.

Activating an offer only enrols it. It pays out only if you later spend at that merchant, and it never charges anything.

## What the cleaned JSON keeps

- Account nickname and type, for example CHASE COLLEGE / PERSONAL, so the AI knows which account the offers belong to
- Merchant name and categories
- Reward text and maths (type, amount, max reward, minimum spend)
- Status (NEW / ACTIVATED / SERVED), start and expiry dates, days left
- Terms, in plain text

## What it strips out

- Session tokens
- Digital account identifiers and masked account numbers
- Impression and recommendation tokens
- Signed click-through tracking URLs
- Marketing copy, images, logos, and empty fields

## Why this way

The AI never signs in to your banking. It only reads the cleaned file you choose to hand it. The file has no session, no tokens, and no account numbers in it, so there is nothing for a manipulated page or prompt to misuse. You stay the gatekeeper: nothing reaches an AI until you download the file and attach it yourself, and you can open it and check exactly what is inside first.

Unofficial personal tool, not affiliated with JPMorgan Chase.
