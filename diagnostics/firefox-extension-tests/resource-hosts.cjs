"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");

function makeHarness(browserName) {
  const values = {
    volatileCrunchyrollPlaybackAuth: {
      authorization: "Bearer test-token-for-resource-host-test",
      observedAt: Date.now(),
    },
    "volatilePlayback:11111111-1111-4111-8111-111111111111": {
      episodeId: "EPISODE01",
      createdAt: Date.now(),
      allowedHosts: [],
    },
  };
  const calls = [];
  const storage = {
    async get(keys) {
      const list = keys == null ? Object.keys(values) : Array.isArray(keys) ? keys : [keys];
      return Object.fromEntries(list.filter((key) => key in values).map((key) => [key, values[key]]));
    },
    async set(items) { Object.assign(values, items); },
    async remove(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) delete values[key]; },
  };
  const api = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    sidePanel: { async setPanelBehavior() {} },
    webRequest: { onBeforeSendHeaders: { addListener() {} } },
    runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} } },
    storage: { session: storage, local: storage },
  };
  const context = vm.createContext({
    [browserName === "firefox" ? "browser" : "chrome"]: api,
    URL,
    URLSearchParams,
    AbortController,
    TextDecoder,
    crypto,
    atob,
    btoa,
    setTimeout,
    clearTimeout,
    async fetch(url) {
      calls.push(String(url));
      const body = String(url).includes("/clean/cenc")
        ? '<MPD><BaseURL>https://static.crunchyrollcdn.com/video/</BaseURL></MPD>'
        : "segment-bytes";
      const bytes = Uint8Array.from(Buffer.from(body));
      return {
        ok: true,
        status: 200,
        url: String(url),
        headers: { get(name) { return name.toLowerCase() === "content-type" ? "application/dash+xml" : null; } },
        async arrayBuffer() { return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength); },
      };
    },
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "..", "extension", browserName, "background.js"), "utf8"), context);
  return { context, values, calls };
}

async function main() {
  for (const browserName of ["firefox", "chrome"]) {
    const harness = makeHarness(browserName);
    const sessionKey = "11111111-1111-4111-8111-111111111111";
    const manifest = await vm.runInContext(
      `fetchPlaybackResource({ sessionKey: "${sessionKey}", targetUrl: "https://www.crunchyroll.com/playback/v2/manifest/EPISODE01/static/majin/e00091910a00242751jajp/clean/cenc", resourceType: "MANIFEST" })`,
      harness.context,
    );
    assert.equal(manifest.ok, true, `${browserName}: manifest route without extension must be accepted`);
    assert.ok(
      harness.values[`volatilePlayback:${sessionKey}`].allowedHosts.includes("static.crunchyrollcdn.com"),
      `${browserName}: CDN host from extensionless manifest must be stored`,
    );

    const segment = await vm.runInContext(
      `fetchPlaybackResource({ sessionKey: "${sessionKey}", targetUrl: "https://static.crunchyrollcdn.com/video/segment.m4s", resourceType: "SEGMENT" })`,
      harness.context,
    );
    assert.equal(segment.ok, true, `${browserName}: segment from manifest CDN host must be relayed`);
    assert.equal(harness.calls.length, 2, `${browserName}: both manifest and segment must reach fetch`);
  }
  console.log("room DRM resource allowlist: extensionless Crunchyroll manifest and CDN segment passed in Firefox and Chrome");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
