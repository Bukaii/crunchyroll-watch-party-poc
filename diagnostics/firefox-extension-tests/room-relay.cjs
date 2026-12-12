"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "background.js"), "utf8");
const PLAYBACK_KEY = "volatilePlayback:11111111-1111-4111-8111-111111111111";
const ROOM_KEY = "volatileRoomSession:A7K9M2";
const LICENSE_URL = "https://cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine";

function bytesToBase64(bytes) {
  return Buffer.from(bytes).toString("base64");
}

async function main() {
  const localValues = { crunchyrollBridgeEnabled: true };
  const sessionValues = {
    volatileCrunchyrollPlaybackAuth: {
      authorization: "Bearer eyJhbGciOiJub25lIn0.eyJleHAiOjQ3NjcyOTk5OTl9.signature",
      observedAt: Date.now(),
    },
    [ROOM_KEY]: {
      roomCode: "A7K9M2",
      sessionKey: "11111111-1111-4111-8111-111111111111",
      linkedAt: Date.now(),
    },
    [PLAYBACK_KEY]: {
      createdAt: Date.now(),
      episodeId: "GN7UD1427",
      videoToken: "video-token-test",
      allowedHosts: [],
      subtitleTracks: [
        {
          locale: "es-419",
          format: "srt",
          url: "https://v.vrv.co/subtitles/test.srt",
        },
      ],
    },
  };

  let onMessage;
  const browser = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    runtime: {
      id: "test-extension",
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

  const subtitleBody = Buffer.from("1\n00:00:00,000 --> 00:00:01,300\nHola mundo\n", "utf8");
  const licenseBody = Uint8Array.from([1, 2, 3, 4, 5]);

  const context = vm.createContext({
    browser,
    URL,
    URLSearchParams,
    AbortController,
    TextDecoder,
    setTimeout,
    clearTimeout,
    crypto: require("node:crypto"),
    atob,
    btoa,
    fetch: async (url) => {
      if (String(url) === "https://v.vrv.co/subtitles/test.srt") {
        return {
          ok: true,
          status: 200,
          headers: { get(name) { return name.toLowerCase() === "content-type" ? "text/plain" : ""; } },
          url: "https://v.vrv.co/subtitles/test.srt",
          async arrayBuffer() { return subtitleBody.buffer.slice(subtitleBody.byteOffset, subtitleBody.byteOffset + subtitleBody.byteLength); },
        };
      }
      if (String(url) === "https://manifest-1.crunchyrollcdn.com/GN7UD1427/manifest.mpd") {
        const body = Buffer.from('<MPD><BaseURL>https://segments-1.crunchyrollcdn.com/GN7UD1427/</BaseURL></MPD>');
        return {
          ok: true,
          status: 200,
          url: String(url),
          headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/dash+xml" : ""; } },
          async arrayBuffer() { return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength); },
        };
      }
      if (String(url) === LICENSE_URL) {
        return {
          ok: true,
          status: 200,
          headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/octet-stream" : ""; } },
          async arrayBuffer() { return licenseBody.buffer.slice(licenseBody.byteOffset, licenseBody.byteOffset + licenseBody.byteLength); },
        };
      }
      throw new Error(`unexpected fetch: ${url}`);
    },
  });

  vm.runInContext(source, context);

  const sender = { url: "http://localhost:8080/web/player.html" };
  const subtitle = await onMessage({ type: "CR_LOCAL_BRIDGE_ROOM_SUBTITLE_VTT", roomCode: "A7K9M2", trackIndex: 0 }, sender);
  assert.equal(subtitle.ok, true);
  assert.equal(subtitle.format, "vtt");
  assert.match(subtitle.vtt, /^WEBVTT/);
  assert.match(subtitle.vtt, /00:00:00\.000 --> 00:00:01\.300/);

  const manifest = await onMessage({
    type: "CR_LOCAL_BRIDGE_RESOURCE",
    sessionKey: "11111111-1111-4111-8111-111111111111",
    targetUrl: "https://manifest-1.crunchyrollcdn.com/GN7UD1427/manifest.mpd",
    resourceType: "MANIFEST",
    method: "GET",
    headers: {},
  }, sender);
  assert.equal(manifest.ok, true);
  assert.equal(manifest.status, 200);
  assert.ok(sessionValues[PLAYBACK_KEY].allowedHosts.includes("manifest-1.crunchyrollcdn.com"));
  assert.ok(sessionValues[PLAYBACK_KEY].allowedHosts.includes("segments-1.crunchyrollcdn.com"));

  const challenge = bytesToBase64(Uint8Array.from([9, 8, 7]));
  const license = await onMessage({
    type: "CR_LOCAL_BRIDGE_ROOM_LICENSE_CHALLENGE",
    roomCode: "A7K9M2",
    requestId: "req-1",
    challengeBase64: challenge,
  }, sender);
  assert.equal(license.ok, true);
  assert.equal(license.requestId, "req-1");
  assert.equal(license.bodyBase64, bytesToBase64(licenseBody));

  const invalid = await onMessage({ type: "CR_LOCAL_BRIDGE_ROOM_SUBTITLE_VTT", roomCode: "abc", trackIndex: 0 }, sender);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "invalid_room_subtitle_request");

  console.log("room relay: subtitle vtt conversion and license relay passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
