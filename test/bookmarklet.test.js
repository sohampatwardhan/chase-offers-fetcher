"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const { execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const bookmarkletPath = path.join(root, "bookmarklet.js");
const indexPath = path.join(root, "index.html");

function readBookmarklet() {
  return fs.readFileSync(bookmarkletPath, "utf8");
}

function embeddedSource(html) {
  const match = html.match(/<script type="text\/plain" id="bookmarklet-source">([\s\S]*?)<\/script>/);
  assert.ok(match, "index.html must embed bookmarklet.js in <script type=\"text/plain\" id=\"bookmarklet-source\">");
  return match[1].trim();
}

function storage(map) {
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    }
  };
}

function runBookmarklet(options) {
  const opts = options || {};
  const calls = [];
  const downloads = [];
  const logs = [];
  const metas = opts.metas || [];
  const store = opts.storage || {};
  const boxes = [];

  function createElement(tag) {
    const el = {
      tagName: String(tag).toLowerCase(),
      textContent: "",
      style: {},
      disabled: false,
      href: "",
      download: "",
      value: "",
      attributes: {},
      setAttribute(name, value) {
        this.attributes[name] = String(value);
        if (name === "href") this.href = String(value);
      },
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(this.attributes, name) ? this.attributes[name] : null;
      },
      appendChild(child) { return child; },
      remove() {},
      click() {},
      scrollIntoView() {}
    };
    Object.defineProperty(el, "innerHTML", {
      configurable: true,
      get() { return this._html || ""; },
      set(value) {
        this._html = String(value);
        this.value = this._html
          .replace(/&amp;/g, "&")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&quot;/g, "\"")
          .replace(/&#39;/g, "'");
      }
    });
    return el;
  }

  const body = {
    scrollHeight: 2000,
    children: [],
    appendChild(el) {
      this.children.push(el);
      if (el.tagName === "div") boxes.push(el);
      if (el.tagName === "a") {
        const blob = el._blob;
        if (blob && typeof blob.text === "function") {
          el._blobText = null;
        }
      }
      return el;
    }
  };

  const document = {
    body,
    cookie: opts.cookie || "",
    createElement,
    querySelector(selector) {
      const match = String(selector).match(/meta\[name="([^"]+)"\]/);
      if (!match) return null;
      const found = metas.find((meta) => meta.name === match[1]);
      if (!found) return null;
      return {
        getAttribute(name) {
          return name === "content" ? found.content : null;
        }
      };
    },
    querySelectorAll() { return []; }
  };

  let blobSerial = 0;
  const blobs = new Map();
  function FakeBlob(parts) {
    this.id = ++blobSerial;
    this.parts = parts.map((part) => String(part));
    blobs.set(this.id, this.parts.join(""));
  }

  const location = {
    hostname: opts.hostname || "secure.chase.com",
    hash: opts.hash === undefined ? "#/dashboard/merchantOffers/offer-hub" : opts.hash,
    assign() {}
  };

  const uuids = (opts.uuids || []).slice();
  const cryptoObj = opts.crypto === null ? {} : {
    randomUUID: opts.randomUUID || function randomUUID() {
      if (uuids.length) return uuids.shift();
      return "11111111-1111-4111-8111-111111111111";
    }
  };

  const responses = (opts.responses || [function ok() {
    return { ok: true, status: 200, json: async function () { return sampleOffers(); } };
  }]).slice();

  function fetch(url, init) {
    calls.push({ url: String(url), init: init || {} });
    const next = responses.length ? responses.shift() : null;
    const response = next ? next(url, init) : { ok: false, status: 500, json: async function () { return {}; } };
    return Promise.resolve(response);
  }

  let lastBlob = null;
  document.createElement = function (tag) {
    const el = createElement(tag);
    const click = el.click;
    el.click = function () {
      if (el.tagName === "a" && lastBlob) downloads.push(blobs.get(lastBlob.id) || "");
      return click.call(el);
    };
    return el;
  };

  const mathRandom = typeof opts.mathSeed === "number"
    ? (function () {
        let state = opts.mathSeed >>> 0;
        return function () {
          state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
          return state / 4294967296;
        };
      })()
    : Math.random;

  const sandbox = {
    console: {
      info() { logs.push(["info", Array.from(arguments).join(" ")]); },
      error() { logs.push(["error", Array.from(arguments).join(" ")]); },
      log() { logs.push(["log", Array.from(arguments).join(" ")]); }
    },
    setTimeout(fn) { fn(); return 0; },
    clearTimeout() {},
    document,
    location,
    crypto: cryptoObj,
    sessionStorage: storage(store),
    localStorage: storage(opts.localStorage || {}),
    fetch,
    Blob: FakeBlob,
    URL: {
      createObjectURL(blob) {
        lastBlob = blob;
        return "blob:mock";
      },
      revokeObjectURL() {}
    },
    Intl,
    Date,
    Math: Object.assign(Object.create(Math), { random: mathRandom }),
    JSON,
    Object,
    Array,
    String,
    Number,
    Promise,
    RegExp,
    Error,
    decodeURIComponent,
    encodeURIComponent,
    window: {}
  };
  sandbox.window.scrollTo = function () {};
  sandbox.globalThis = sandbox;

  const script = new vm.Script(readBookmarklet(), { filename: "bookmarklet.js" });
  const context = vm.createContext(sandbox);
  const result = script.runInContext(context);
  return Promise.resolve(result).then(function () {
    return { calls, downloads, logs, boxes, location };
  });
}

function sampleOffers() {
  return {
    digitalProfileAccounts: [{
      accountNickname: "CHASE COLLEGE",
      accountProductClassificationName: "PERSONAL",
      accountGroupName: "CREDIT",
      digitalAccountIdentifier: "SECRET-ACCT-ID",
      maskedAccountNumber: "XXXX1234",
      enterprisePartyIdentifier: "SECRET-PARTY"
    }],
    customerOffers: [{
      customerOfferSessionTokenIdentifier: "SECRET-SESSION-TOKEN",
      offers: [{
        offerIdentifier: "SECRET-OFFER-ID",
        offerImpressionTokenIdentifier: "SECRET-IMPRESSION",
        recommendationIdentifier: "SECRET-RECO",
        "x-jpmc-csrf-token": "LEAKED-FROM-BODY",
        offerStatusName: "ACTIVATED",
        merchantDetails: { merchantName: "CVS" },
        offerCategories: [{ offerCategoryName: "HEALTH" }],
        offerDetails: {
          offerStartTimestamp: "2026-11-01T04:00:00Z",
          offerEndTimestamp: "2026-12-01T04:59:59Z",
          remainingDaysCount: 3,
          offerOptions: [{
            offerRewardTypeCode: "PERCENTAGE",
            offerAmount: 10,
            maximumRewardOfferAmount: 5,
            minimumSpendingAmount: 0
          }]
        },
        offerDisplayDetails: {
          offerHeaderText: "10% cash back",
          preMessageText: "Earn 10% cash back on your CVS purchases!",
          rewardDescriptionText: "Earn 10% cash back on all of your CVS purchases, until a $5.00 cash back maximum is reached.",
          termsAndConditionsText: "Offer expires 11/30/2026.",
          links: { displayLink: { linkUrlText: "https://l.cardlytics.com/secret-signed-url" } }
        }
      }]
    }]
  };
}

function jsonResponse(data, status) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async function () { return data; }
  };
}

test("bookmarklet.js parses", () => {
  execFileSync(process.execPath, ["--check", bookmarkletPath], { stdio: "pipe" });
});

test("customer-offers request sends Chase gateway headers and a fresh request id", async () => {
  const first = await runBookmarklet({
    uuids: ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  const second = await runBookmarklet({
    uuids: ["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });

  assert.equal(first.calls.length, 1);
  const init = first.calls[0].init;
  assert.equal(init.credentials, "include");
  assert.match(first.calls[0].url, /customer-offers/);
  assert.equal(init.headers.Accept, "application/json, text/plain, */*");
  assert.equal(init.headers["x-jpmc-channel"], "id=C30");
  assert.equal(init.headers["x-jpmc-csrf-token"], "NONE");
  assert.equal(init.headers["x-jpmc-client-request-id"], "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  assert.notEqual(
    first.calls[0].init.headers["x-jpmc-client-request-id"],
    second.calls[0].init.headers["x-jpmc-client-request-id"]
  );
});

test("csrf token is read from the page and falls back to NONE", async () => {
  const fromMeta = await runBookmarklet({
    metas: [{ name: "csrf-token", content: "RUNTIME-CSRF-DO-NOT-LEAK" }],
    cookie: "x-jpmc-csrf-token=COOKIE-CSRF-DO-NOT-LEAK",
    storage: { "csrf-token": "STORAGE-CSRF-DO-NOT-LEAK" },
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(fromMeta.calls[0].init.headers["x-jpmc-csrf-token"], "RUNTIME-CSRF-DO-NOT-LEAK");

  const fromCookie = await runBookmarklet({
    cookie: "PC_1_0=abc; x-jpmc-csrf-token=COOKIE-CSRF-DO-NOT-LEAK",
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(fromCookie.calls[0].init.headers["x-jpmc-csrf-token"], "COOKIE-CSRF-DO-NOT-LEAK");

  const fromStorage = await runBookmarklet({
    storage: { "x-jpmc-csrf-token": "STORAGE-CSRF-DO-NOT-LEAK" },
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(fromStorage.calls[0].init.headers["x-jpmc-csrf-token"], "STORAGE-CSRF-DO-NOT-LEAK");

  const fromLocal = await runBookmarklet({
    localStorage: { "csrf-token": "LOCAL-CSRF-DO-NOT-LEAK" },
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(fromLocal.calls[0].init.headers["x-jpmc-csrf-token"], "LOCAL-CSRF-DO-NOT-LEAK");

  const literalNone = await runBookmarklet({
    metas: [{ name: "x-jpmc-csrf-token", content: "NONE" }],
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(literalNone.calls[0].init.headers["x-jpmc-csrf-token"], "NONE");
});

test("request id falls back when crypto.randomUUID is missing", async () => {
  const first = await runBookmarklet({
    crypto: null,
    mathSeed: 1,
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  const second = await runBookmarklet({
    crypto: null,
    mathSeed: 2,
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  const id1 = first.calls[0].init.headers["x-jpmc-client-request-id"];
  const id2 = second.calls[0].init.headers["x-jpmc-client-request-id"];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assert.match(id1, uuid);
  assert.match(id2, uuid);
  assert.notEqual(id1, id2);
});

test("401 and 403 explain sign-in, reload, and the cleaner fallback", async () => {
  for (const status of [401, 403]) {
    const result = await runBookmarklet({
      responses: [function () { return jsonResponse({}, status); }]
    });
    const box = result.boxes.map((el) => el.textContent).join("\n");
    const errors = result.logs.filter((entry) => entry[0] === "error").map((entry) => entry[1]).join("\n");
    const text = box + "\n" + errors;
    assert.match(text, new RegExp("Chase returned " + status));
    assert.match(text, /signed in/i);
    assert.match(text, /reload/i);
    assert.match(text, /session may have expired/i);
    assert.match(text, /customer-offers/);
    assert.match(text, /install page/i);
    assert.match(text, /fallback/i);
    assert.equal(result.downloads.length, 0);
  }
});

test("other HTTP errors stay a short retry message", async () => {
  const result = await runBookmarklet({
    responses: [function () { return jsonResponse({}, 500); }]
  });
  const text = result.boxes.map((el) => el.textContent).join("\n");
  assert.match(text, /Chase returned 500/);
  assert.match(text, /Sign in again and retry/);
  assert.doesNotMatch(text, /session may have expired/i);
});

test("cleaned download drops tokens, ids, header values, and tracking urls", async () => {
  const result = await runBookmarklet({
    metas: [{ name: "csrf-token", content: "RUNTIME-CSRF-DO-NOT-LEAK" }],
    uuids: ["cccccccc-cccc-4ccc-8ccc-cccccccccccc"],
    responses: [function () { return jsonResponse(sampleOffers(), 200); }]
  });
  assert.equal(result.downloads.length, 1);
  const raw = result.downloads[0];
  const clean = JSON.parse(raw);
  assert.equal(clean.offers[0].merchant, "CVS");
  assert.equal(clean.accounts[0].nickname, "CHASE COLLEGE");
  assert.equal(clean.accounts[0].productType, "PERSONAL");
  assert.equal(clean.accounts[0].group, "CREDIT");
  assert.equal(clean.offers[0].account, "CHASE COLLEGE");
  const info = result.logs.filter((entry) => entry[0] === "info").map((entry) => entry[1]).join("\n");
  assert.match(info, /downloaded 1 offers/);
  assert.equal(info.includes("RUNTIME-CSRF-DO-NOT-LEAK"), false);
  const banned = [
    "SECRET-ACCT-ID",
    "XXXX1234",
    "SECRET-PARTY",
    "SECRET-SESSION-TOKEN",
    "SECRET-OFFER-ID",
    "SECRET-IMPRESSION",
    "SECRET-RECO",
    "LEAKED-FROM-BODY",
    "RUNTIME-CSRF-DO-NOT-LEAK",
    "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "cardlytics",
    "x-jpmc",
    "digitalAccountIdentifier",
    "customerOfferSessionTokenIdentifier",
    "maskedAccountNumber"
  ];
  for (const secret of banned) {
    assert.equal(raw.includes(secret), false, secret);
  }
});

test("bookmarklet does not call fetch off the offers hub", async () => {
  const offSite = await runBookmarklet({ hostname: "example.com" });
  assert.equal(offSite.calls.length, 0);
  const otherChase = await runBookmarklet({ hash: "#/dashboard/accounts" });
  assert.equal(otherChase.calls.length, 0);
});

test("index.html encodes the javascript: href and matches bookmarklet.js", () => {
  const html = fs.readFileSync(indexPath, "utf8");
  const src = readBookmarklet().trim();
  assert.equal(embeddedSource(html), src);
  assert.match(html, /["']javascript:["']\s*\+\s*encodeURIComponent\s*\(/);
  assert.doesNotMatch(html, /javascript:"\s*\+\s*BOOKMARKLET\s*;/);
  assert.equal(src.includes("</script>"), false);
  assert.match(src, /#/);
  const href = "javascript:" + encodeURIComponent(src);
  const payload = href.slice("javascript:".length);
  assert.equal(payload.includes("#"), false);
  assert.match(payload, /%23/);
  assert.equal(decodeURIComponent(payload), src);
});
