"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "background.js"), "utf8");
const basic = "Basic " + Buffer.from("test-client:test-secret").toString("base64");

function bearer() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))
    .toString("base64url");
  return `Bearer eyJhbGciOiJub25lIn0.${payload}.signature0123456789`;
}

function harness(directStatus) {
  const values = {};
  const localValues = { crunchyrollBridgeEnabled: true };
  let onHeaders;
  let openedTabs = 0;
  let directCalls = 0;
  const browser = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    webRequest: { onBeforeSendHeaders: { addListener: (fn) => { onHeaders = fn; } } },
    runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} } },
    storage: {
      local: {
        async get(key) { return key in localValues ? { [key]: localValues[key] } : {}; },
        async set(items) { Object.assign(localValues, items); },
      },
      session: {
      async get(keys) {
        const selected = keys == null ? Object.keys(values)
          : typeof keys === "string" ? [keys] : keys;
        return Object.fromEntries(selected.filter((key) => key in values).map((key) => [key, values[key]]));
      },
      async set(items) { Object.assign(values, items); },
      async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete values[key]; },
      } },
    tabs: {
      async create() {
        openedTabs++;
        values.volatileCrunchyrollPlaybackAuth = { authorization: bearer(), observedAt: Date.now() };
        return { id: openedTabs };
      },
      async remove() {},
    },
  };
  const context = vm.createContext({
    browser, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    crypto: require("node:crypto"), atob, btoa,
    async fetch(url, options) {
      assert.equal(url, "https://www.crunchyroll.com/auth/v1/token");
      assert.equal(options.credentials, "include");
      assert.equal(options.headers.Authorization, basic);
      assert.equal(new URLSearchParams(options.body).get("grant_type"), "etp_rt_cookie");
      directCalls++;
      return { status: directStatus, ok: directStatus === 200,
        async json() { return { access_token: bearer().slice(7) }; } };
    },
  });
  vm.runInContext(source, context);
  return {
    context,
    async captureClient() {
      onHeaders({ tabId: 1, url: "https://www.crunchyroll.com/auth/v1/token",
        requestHeaders: [{ name: "Authorization", value: basic }] });
      await new Promise((resolve) => setImmediate(resolve));
    },
    get openedTabs() { return openedTabs; },
    get directCalls() { return directCalls; },
  };
}

async function main() {
  const direct = harness(200);
  await direct.captureClient();
  const fresh = await vm.runInContext("getCurrentAuth()", direct.context);
  assert.ok(!fresh.error);
  assert.equal(direct.directCalls, 1);
  assert.equal(direct.openedTabs, 0);
  assert.equal(vm.runInContext("lastRefreshMethod", direct.context), "direct");

  const concurrent = harness(200);
  await concurrent.captureClient();
  const parallel = await Promise.all([
    vm.runInContext("getCurrentAuth()", concurrent.context),
    vm.runInContext("getCurrentAuth()", concurrent.context),
  ]);
  assert.ok(parallel.every((result) => !result.error));
  assert.equal(concurrent.directCalls, 1);
  assert.equal(concurrent.openedTabs, 0);

  const fallback = harness(403);
  await fallback.captureClient();
  const recovered = await vm.runInContext("getCurrentAuth()", fallback.context);
  assert.ok(!recovered.error);
  assert.equal(fallback.directCalls, 1);
  assert.equal(fallback.openedTabs, 1);
  assert.equal(vm.runInContext("lastRefreshMethod", fallback.context), "official_tab");

  const limited = harness(429);
  await limited.captureClient();
  const blocked = await vm.runInContext("getCurrentAuth()", limited.context);
  assert.equal(blocked.error, "direct_refresh_rate_limited");
  assert.equal(limited.openedTabs, 0);
  console.log("auth refresh: direct, concurrent, fallback, rate limit passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
