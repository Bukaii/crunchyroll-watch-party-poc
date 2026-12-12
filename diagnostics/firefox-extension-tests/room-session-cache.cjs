"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "background.js"), "utf8");
const SESSION_KEY = "11111111-1111-4111-8111-111111111111";
const ROOM_KEY = "volatileRoomSession:A7K9M2";
const PLAYBACK_KEY = `volatilePlayback:${SESSION_KEY}`;
const cachedData = {
  stream: { url: "https://manifest.example.test/episode.mpd?signature=temporary" },
};

async function main() {
  const localValues = { crunchyrollBridgeEnabled: true };
  const sessionValues = {
    [ROOM_KEY]: {
      roomCode: "A7K9M2",
      sessionKey: SESSION_KEY,
      episodeId: "GN7UD1427",
      locale: "es-419",
      linkedAt: Date.now(),
    },
    [PLAYBACK_KEY]: {
      episodeId: "GN7UD1427",
      createdAt: Date.now(),
      playbackData: cachedData,
      playbackLocale: "es-419",
      playbackStatus: 200,
      playbackReuseUntil: Date.now() + 5 * 60 * 1000,
      versions: [{ id: "GN7UD1427", audioLocale: "ja-JP" }],
      subtitleTracks: [{ locale: "es-419", format: "vtt" }],
    },
  };
  let onMessage;
  let fetchCalls = 0;
  const browser = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    runtime: {
      id: "cache-test-extension",
      onMessage: { addListener(listener) { onMessage = listener; } },
      onInstalled: { addListener() {} },
    },
    webRequest: { onBeforeSendHeaders: { addListener() {} } },
    storage: {
      local: {
        async get(key) { return key in localValues ? { [key]: localValues[key] } : {}; },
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
    browser,
    URL,
    URLSearchParams,
    AbortController,
    TextDecoder,
    setTimeout,
    clearTimeout,
    crypto: require("node:crypto"),
    navigator: { platform: "Win32" },
    atob,
    btoa,
    fetch: async () => { fetchCalls += 1; throw new Error("unexpected network request"); },
  });
  vm.runInContext(source, context);

  const sender = { url: "http://localhost:8080/web/player.html" };
  const restore = await onMessage({
    type: "CR_LOCAL_BRIDGE_ROOM_SESSION",
    roomCode: "A7K9M2",
    episodeId: "GN7UD1427",
    locale: "es-419",
    restoreOnly: true,
  }, sender);
  assert.equal(restore.ok, true);
  assert.equal(restore.cached, true);
  assert.equal(restore.sessionKey, SESSION_KEY);
  assert.deepEqual(JSON.parse(JSON.stringify(restore.data)), cachedData);
  assert.equal(restore.versions.length, 1);
  assert.equal(restore.subtitles.length, 1);
  assert.equal(fetchCalls, 0);

  const normalRequest = await onMessage({
    type: "CR_LOCAL_BRIDGE_ROOM_SESSION",
    roomCode: "A7K9M2",
    episodeId: "GN7UD1427",
    locale: "es-419",
  }, sender);
  assert.equal(normalRequest.ok, true);
  assert.equal(normalRequest.cached, true);
  assert.equal(fetchCalls, 0);

  const otherEpisode = await onMessage({
    type: "CR_LOCAL_BRIDGE_ROOM_SESSION",
    roomCode: "A7K9M2",
    episodeId: "GN7UD1428",
    locale: "es-419",
    restoreOnly: true,
  }, sender);
  assert.equal(otherEpisode.ok, false);
  assert.equal(otherEpisode.reason, "room_session_cache_miss");
  assert.equal(fetchCalls, 0);

  sessionValues[PLAYBACK_KEY].playbackReuseUntil = Date.now() - 1;
  const expired = await onMessage({
    type: "CR_LOCAL_BRIDGE_ROOM_SESSION",
    roomCode: "A7K9M2",
    episodeId: "GN7UD1427",
    locale: "es-419",
    restoreOnly: true,
  }, sender);
  assert.equal(expired.ok, false);
  assert.equal(expired.reason, "room_session_cache_miss");
  assert.equal(fetchCalls, 0);

  console.log("room session cache: local restore, reuse, episode isolation and expiry passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
