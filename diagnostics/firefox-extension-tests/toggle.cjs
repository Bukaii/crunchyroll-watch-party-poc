"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "background.js"), "utf8");

async function main() {
  const localValues = {};
  const sessionValues = {};
  let onHeaders;
  let onMessage;
  let fetchCalls = 0;
  const browser = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    runtime: {
      id: "test-extension",
      onMessage: { addListener(listener) { onMessage = listener; } },
      onInstalled: { addListener() {} },
    },
    webRequest: { onBeforeSendHeaders: { addListener(listener) { onHeaders = listener; } } },
    storage: {
      local: {
        async get(key) { return key in localValues ? { [key]: localValues[key] } : {}; },
        async set(values) { Object.assign(localValues, values); },
      },
      session: {
        async get(keys) {
          const selected = keys == null ? Object.keys(sessionValues)
            : typeof keys === "string" ? [keys] : keys;
          return Object.fromEntries(selected.filter((key) => key in sessionValues)
            .map((key) => [key, sessionValues[key]]));
        },
        async set(values) { Object.assign(sessionValues, values); },
        async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete sessionValues[key]; },
      },
    },
    tabs: { async create() { throw new Error("No deben abrirse pestañas en esta prueba."); }, async remove() {} },
  };
  const context = vm.createContext({
    browser, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
    crypto: require("node:crypto"), atob, btoa,
    async fetch() { fetchCalls++; throw new Error("No debe haber solicitudes de red."); },
  });
  vm.runInContext(source, context);
  await vm.runInContext("extensionStateReady", context);

  const popup = { id: browser.runtime.id, url: "moz-extension://test/popup.html" };
  const page = { url: "http://localhost:8081/web/player.html" };
  const initial = await onMessage({ type: "CR_LOCAL_BRIDGE_STATUS" }, popup);
  assert.equal(initial.enabled, false, "a fresh installation must remain disabled until consent");
  const consented = await onMessage({ type: "CR_LOCAL_BRIDGE_SET_ENABLED", enabled: true }, popup);
  assert.equal(consented.enabled, true);

  Object.assign(sessionValues, {
    volatileCrunchyrollPlaybackAuth: { authorization: "Bearer abcdefghijklmnop", observedAt: Date.now() },
    volatileCrunchyrollWebClient: "Basic test-client",
    "volatilePlayback:test": { episodeId: "GN7UD1427" },
    "volatileCatalogCache:series": { items: [] },
    volatileCrunchyrollPlaybackCooldown: Date.now() + 60000,
  });

  const paused = await onMessage({ type: "CR_LOCAL_BRIDGE_SET_ENABLED", enabled: false }, popup);
  assert.equal(paused.enabled, false);
  assert.equal(Object.values(localValues).includes(false), true);
  assert.deepEqual(Object.keys(sessionValues).sort(), ["volatileCrunchyrollPlaybackCooldown"]);

  onHeaders({ tabId: 7, url: "https://www.crunchyroll.com/accounts/v1/me",
    requestHeaders: [{ name: "Authorization", value: "Bearer abcdefghijklmnop" }] });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal("volatileCrunchyrollPlaybackAuth" in sessionValues, false);

  const blocked = await onMessage({ type: "CR_LOCAL_BRIDGE_PLAYBACK", episodeId: "GN7UD1427" }, page);
  assert.equal(blocked.reason, "extension_disabled");
  assert.equal(fetchCalls, 0);

  const enabled = await onMessage({ type: "CR_LOCAL_BRIDGE_SET_ENABLED", enabled: true }, popup);
  assert.equal(enabled.enabled, true);
  onHeaders({ tabId: 7, url: "https://www.crunchyroll.com/accounts/v1/me",
    requestHeaders: [{ name: "Authorization", value: "Bearer abcdefghijklmnop" }] });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal("volatileCrunchyrollPlaybackAuth" in sessionValues, true);
  console.log("extension toggle: persistence, capture pause, and bridge pause passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
