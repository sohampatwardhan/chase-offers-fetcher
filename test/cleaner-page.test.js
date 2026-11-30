"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");

function loadCleaner() {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const match = html.match(/<script>\n([\s\S]*?)<\/script>\s*<\/body>/);
  assert.ok(match, "install page script missing");
  const code = match[1].replace(/\}\)\(\);\s*$/, "globalThis.__api = { cleanOffers: cleanOffers, scrubKeys: scrubKeys };\n})();\n");

  function createElement() {
    const el = { value: "", textContent: "" };
    Object.defineProperty(el, "innerHTML", {
      configurable: true,
      set(value) {
        el.value = String(value)
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, "\"")
          .replace(/&#39;/g, "'");
      }
    });
    return el;
  }
  function element() {
    return {
      textContent: "",
      hidden: true,
      className: "",
      value: "",
      style: {},
      classList: { add() {}, remove() {} },
      setAttribute() {},
      addEventListener() {},
      appendChild() {},
      remove() {},
      click() {}
    };
  }
  const ids = {};
  const document = {
    createElement,
    getElementById(id) { if (!ids[id]) ids[id] = element(); return ids[id]; },
    body: element()
  };
  const sandbox = {
    document,
    navigator: {},
    URL: { createObjectURL() { return "blob:mock"; }, revokeObjectURL() {} },
    Blob,
    FileReader: function FileReader() {},
    Intl,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Math,
    RegExp,
    setTimeout(fn) { fn(); return 0; },
    console,
    globalThis: {}
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: "index.html" });
  return sandbox.__api;
}

function rawOffers() {
  return {
    digitalProfileAccounts: [{
      accountNickname: "CHASE COLLEGE",
      accountProductClassificationName: "PERSONAL",
      digitalAccountIdentifier: "SECRET-ACCT-ID",
      maskedAccountNumber: "XXXX1234",
      enterprisePartyIdentifier: "SECRET-PARTY",
      "x-jpmc-csrf-token": "RUNTIME-CSRF-DO-NOT-LEAK"
    }],
    customerOffers: [{
      customerOfferSessionTokenIdentifier: "SECRET-SESSION-TOKEN",
      offers: [{
        offerIdentifier: "SECRET-OFFER-ID",
        offerImpressionTokenIdentifier: "SECRET-IMPRESSION",
        recommendationIdentifier: "SECRET-RECO",
        "x-jpmc-client-request-id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        offerStatusName: "ACTIVATED",
        merchantDetails: { merchantName: "CVS" },
        offerCategories: [{ offerCategoryName: "HEALTH" }],
        offerDetails: {
          offerStartTimestamp: "2026-11-01T04:00:00Z",
          offerEndTimestamp: "2026-12-01T04:59:59Z",
          remainingDaysCount: 1,
          offerOptions: [{ offerRewardTypeCode: "PERCENTAGE", offerAmount: 10, maximumRewardOfferAmount: 5, minimumSpendingAmount: 0 }]
        },
        offerDisplayDetails: {
          offerHeaderText: "10% cash back",
          preMessageText: "Earn 10% cash back",
          rewardDescriptionText: "Earn 10% cash back on all of your CVS purchases.",
          termsAndConditionsText: "Offer expires soon. https://l.cardlytics.com/secret-signed-url",
          links: { displayLink: { linkUrlText: "https://l.cardlytics.com/secret-signed-url" } }
        }
      }]
    }]
  };
}

test("install-page cleaner drops tokens, ids, and gateway header fields", () => {
  const api = loadCleaner();
  const clean = api.cleanOffers(rawOffers());
  const raw = JSON.stringify(clean);
  assert.equal(clean.offers[0].merchant, "CVS");
  assert.equal(clean.accounts[0].nickname, "CHASE COLLEGE");
  for (const secret of [
    "SECRET-ACCT-ID",
    "XXXX1234",
    "SECRET-PARTY",
    "SECRET-SESSION-TOKEN",
    "SECRET-OFFER-ID",
    "SECRET-IMPRESSION",
    "SECRET-RECO",
    "RUNTIME-CSRF-DO-NOT-LEAK",
    "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "x-jpmc",
    "digitalAccountIdentifier",
    "customerOfferSessionTokenIdentifier"
  ]) {
    assert.equal(raw.includes(secret), false, secret);
  }
  const poisoned = api.scrubKeys({
    merchant: "CVS",
    "x-jpmc-csrf-token": "LEAKED-HEADER",
    customerOfferSessionTokenIdentifier: "LEAKED-SESSION"
  });
  assert.deepEqual(JSON.parse(JSON.stringify(poisoned)), { merchant: "CVS" });
});
