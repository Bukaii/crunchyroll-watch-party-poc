"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

const SESSION_KEY = "11111111-1111-4111-8111-111111111111";
const SECOND_SESSION_KEY = "22222222-2222-4222-8222-222222222222";
const ROOM_KEY = "volatileRoomSession:A7K9M2";
const LICENSE_URL = "https://cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine";
const EPISODE_ID = "GN7UD1427";

function makeCacheStorage() {
  const records = new Map();
  const urlOf = (request) => typeof request === "string" ? request : request.url;
  const cache = {
    async match(request) {
      const response = records.get(urlOf(request));
      return response ? response.clone() : undefined;
    },
    async put(request, response) {
      if (response.status === 206) throw new TypeError("CacheStorage does not accept partial responses");
      records.set(urlOf(request), response.clone());
    },
    async delete(request) {
      return records.delete(urlOf(request));
    },
    async keys() {
      return [...records.keys()].map((url) => new Request(url));
    },
  };
  return {
    records,
    async open(name) {
      assert.equal(name, "watchparty-media-resources-v1");
      return cache;
    },
    async delete(name) {
      if (name !== "watchparty-media-resources-v1") return false;
      records.clear();
      return true;
    },
  };
}

function makeResponse(url, body, status = 200, extraHeaders = {}) {
  const bytes = Buffer.from(body);
  const headers = new Map(Object.entries({
    "content-type": url.includes(".mpd") ? "application/dash+xml" : "video/iso.segment",
    "content-length": String(bytes.length),
    ...extraHeaders,
  }).map(([name, value]) => [name.toLowerCase(), String(value)]));
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 206 ? "Partial Content" : "OK",
    url,
    headers: { get(name) { return headers.get(String(name).toLowerCase()) || null; } },
    async arrayBuffer() {
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    },
  };
}

function makeHarness(browserName) {
  const backgroundPath = path.join(__dirname, "..", "..", "extension", browserName, "background.js");
  const sessionValues = {
    volatileCrunchyrollPlaybackAuth: {
      authorization: "Bearer eyJhbGciOiJub25lIn0.eyJleHAiOjQ3NjcyOTk5OTl9.signature",
      observedAt: Date.now(),
    },
    [ROOM_KEY]: {
      roomCode: "A7K9M2",
      sessionKey: SESSION_KEY,
      episodeId: EPISODE_ID,
      linkedAt: Date.now(),
    },
    ["volatilePlayback:" + SESSION_KEY]: {
      episodeId: EPISODE_ID,
      createdAt: Date.now(),
      videoToken: "local-test-video-token",
      allowedHosts: [],
    },
    ["volatilePlayback:" + SECOND_SESSION_KEY]: {
      episodeId: EPISODE_ID,
      createdAt: Date.now(),
      videoToken: "second-test-video-token",
      allowedHosts: ["segments-1.crunchyrollcdn.com"],
    },
  };
  const localValues = { crunchyrollBridgeEnabled: true };
  const fetchCalls = [];
  const cacheStorage = makeCacheStorage();
  let alarmListener = null;
  let startupListener = null;
  let createdAlarm = null;
  const api = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    sidePanel: { async setPanelBehavior() {} },
    runtime: {
      id: "cache-test-extension",
      onMessage: { addListener() {} },
      onInstalled: { addListener() {} },
      onStartup: { addListener(listener) { startupListener = listener; } },
    },
    alarms: {
      onAlarm: { addListener(listener) { alarmListener = listener; } },
      async create(name, info) { createdAlarm = { name, ...info }; },
    },
    webRequest: { onBeforeSendHeaders: { addListener() {} } },
    storage: {
      local: {
        async get(key) {
          if (key == null) return { ...localValues };
          return key in localValues ? { [key]: localValues[key] } : {};
        },
        async set(items) { Object.assign(localValues, items); },
        async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete localValues[key]; },
      },
      session: {
        async get(keys) {
          const selected = keys == null ? Object.keys(sessionValues)
            : typeof keys === "string" ? [keys] : keys;
          return Object.fromEntries(selected.filter((key) => key in sessionValues).map((key) => [key, sessionValues[key]]));
        },
        async set(items) { Object.assign(sessionValues, items); },
        async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete sessionValues[key]; },
      },
    },
    tabs: { async create() { throw new Error("unexpected tabs.create"); }, async remove() {} },
  };
  const context = vm.createContext({
    [browserName === "firefox" ? "browser" : "chrome"]: api,
    URL,
    URLSearchParams,
    AbortController,
    TextDecoder,
    TextEncoder,
    Request,
    Response,
    Headers,
    crypto,
    caches: cacheStorage,
    atob,
    btoa,
    setTimeout,
    clearTimeout,
    async fetch(url, options = {}) {
      const href = String(url);
      fetchCalls.push({ url: href, options });
      if (href === LICENSE_URL) return makeResponse(href, Uint8Array.from([10, 11, 12]), 200, { "content-type": "application/octet-stream" });
      if (href.endsWith("/manifest.mpd")) {
        return makeResponse(href, '<MPD><BaseURL>https://segments-1.crunchyrollcdn.com/GN7UD1427/</BaseURL></MPD>');
      }
      const range = options.headers?.range || options.headers?.Range || "";
      return makeResponse(href, "encrypted-segment-bytes:" + range, range ? 206 : 200, {
        "content-range": range ? "bytes 0-99/1000" : "",
      });
    },
  });
  vm.runInContext(fs.readFileSync(backgroundPath, "utf8"), context);
  return { context, sessionValues, fetchCalls, cacheStorage, get alarmListener() { return alarmListener; }, get startupListener() { return startupListener; }, get createdAlarm() { return createdAlarm; } };
}

async function main() {
  for (const browserName of ["firefox", "chrome"]) {
    const harness = makeHarness(browserName);
    const { context, sessionValues, fetchCalls, cacheStorage } = harness;
    const call = (expression) => vm.runInContext(expression, context);
    assert.equal(harness.createdAlarm?.name, "watchparty-media-cache-cleanup", browserName + ": cache cleanup alarm is registered");
    assert.equal(harness.createdAlarm?.periodInMinutes, 1, browserName + ": cache cleanup runs every minute");
    assert.equal(typeof harness.alarmListener, "function", browserName + ": alarm handler is installed");
    assert.equal(typeof harness.startupListener, "function", browserName + ": startup cleanup is installed");
    const manifestUrl = "https://manifest-1.crunchyrollcdn.com/GN7UD1427/manifest.mpd";
    const segmentUrl = "https://segments-1.crunchyrollcdn.com/GN7UD1427/segment-001.m4s";

    const manifestFirst = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${manifestUrl}", resourceType: "MANIFEST" })`);
    const manifestAgain = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${manifestUrl}", resourceType: "MANIFEST" })`);
    assert.equal(manifestFirst.ok, true, browserName + ": manifest network request succeeds");
    assert.equal(manifestAgain.cacheHit, true, browserName + ": manifest is read from local cache");
    assert.ok(sessionValues["volatilePlayback:" + SESSION_KEY].allowedHosts.includes("segments-1.crunchyrollcdn.com"));

    const segmentFirst = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${segmentUrl}", resourceType: "SEGMENT", headers: { Range: "bytes=0-99" } })`);
    const segmentAgain = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${segmentUrl}", resourceType: "SEGMENT", headers: { Range: "bytes=0-99" } })`);
    assert.equal(segmentFirst.status, 206);
    assert.equal(segmentAgain.cacheHit, true, browserName + ": identical byte range is reused locally");
    assert.equal(segmentAgain.status, 206, browserName + ": cache hit preserves original HTTP 206 status");

    const differentRange = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${segmentUrl}", resourceType: "SEGMENT", headers: { Range: "bytes=100-199" } })`);
    assert.equal(differentRange.cacheHit, undefined, browserName + ": a different byte range is not served from the wrong cache entry");

    const otherSession = await call(`fetchPlaybackResource({ sessionKey: "${SECOND_SESSION_KEY}", targetUrl: "${segmentUrl}", resourceType: "SEGMENT", headers: { Range: "bytes=0-99" } })`);
    assert.equal(otherSession.cacheHit, undefined, browserName + ": cache entries are isolated by playback session");

    const relayUrl = "https://segments-1.crunchyrollcdn.com/GN7UD1427/relay-only.m4s";
    const relay = await call(`fetchRoomResource({ roomCode: "A7K9M2", targetUrl: "${relayUrl}", resourceType: "SEGMENT", headers: {} })`);
    assert.equal(relay.ok, true);
    const localAfterRelay = await call(`fetchPlaybackResource({ sessionKey: "${SESSION_KEY}", targetUrl: "${relayUrl}", resourceType: "SEGMENT" })`);
    assert.equal(localAfterRelay.cacheHit, undefined, browserName + ": room relay resources are never inserted into local playback cache");

    const licenseChallenge = btoa(String.fromCharCode(1, 2, 3));
    const callsBeforeLicense = fetchCalls.filter((item) => item.url === LICENSE_URL).length;
    await call(`fetchLicense({ sessionKey: "${SESSION_KEY}", challengeBase64: "${licenseChallenge}" })`);
    await call(`fetchLicense({ sessionKey: "${SESSION_KEY}", challengeBase64: "${licenseChallenge}" })`);
    const callsAfterLicense = fetchCalls.filter((item) => item.url === LICENSE_URL).length;
    assert.equal(callsAfterLicense - callsBeforeLicense, 2, browserName + ": Widevine license requests are never cached");

    const cache = await cacheStorage.open("watchparty-media-resources-v1");
    const expiredKey = new Request("https://watchparty-media-cache.invalid/expired");
    await cache.put(expiredKey, new Response("expired", {
      status: 200,
      headers: {
        "x-watchparty-stored-at": String(Date.now() - 6 * 60 * 1000),
        "x-watchparty-expires-at": String(Date.now() - 60 * 1000),
        "x-watchparty-size": "7",
        "x-watchparty-episode-id": EPISODE_ID,
        "x-watchparty-session-key": SESSION_KEY,
        "x-watchparty-original-status": "206",
      },
    }));
    const cleanup = await call("pruneExpiredMediaResourceCache()");
    assert.ok(cleanup.removed >= 1, browserName + ": expired cache entries are purged");
    assert.equal(await cache.match(expiredKey), undefined, browserName + ": expired CacheStorage bytes are removed");

    const index = sessionValues.volatileMediaResourceCacheIndex;
    assert.ok(Array.isArray(index) && index.length > 0, browserName + ": cache index contains metadata only");
    assert.ok(index.every((item) => !("body" in item) && !("bodyBase64" in item)), browserName + ": cache index stores no media bytes");
    await call("clearMediaResourceCache()");
    assert.equal(cacheStorage.records.size, 0, browserName + ": forget cleanup clears local media cache");
    assert.equal(sessionValues.volatileMediaResourceCacheIndex, undefined);
  }

  console.log("media resource cache: local reuse, HTTP 206 preservation, range/session isolation, relay exclusion, license exclusion and timed cleanup passed in Firefox and Chrome");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
