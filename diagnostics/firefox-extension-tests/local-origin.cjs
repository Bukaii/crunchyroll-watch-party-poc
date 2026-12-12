"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const extensionRoot = path.join(__dirname, "..", "..", "extension");

async function ping(bridgeSource, apiName, pageUrl, messageOrigin = new URL(pageUrl).origin) {
  const location = new URL(pageUrl);
  const replies = [];
  let onMessage;
  const window = {
    location,
    addEventListener(type, listener) { if (type === "message") onMessage = listener; },
    postMessage(reply) { replies.push(reply); },
  };
  const api = { runtime: { async sendMessage() { throw new Error("PING must stay local"); } } };
  vm.runInNewContext(bridgeSource, { window, [apiName]: api });
  await onMessage({ source: window, origin: messageOrigin,
    data: { type: "CR_LOCAL_BRIDGE_PING", requestId: "test-ping" } });
  return replies[0];
}

function senderAllowed(backgroundSource, apiName, pageUrl) {
  const api = {
    action: { onClicked: { addListener() {} } },
    sidebarAction: { async toggle() {} },
    sidePanel: { async setPanelBehavior() {} },
    webRequest: { onBeforeSendHeaders: { addListener() {} } },
    runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} } },
    storage: {
      session: { get: async () => ({}), set: async () => {}, remove: async () => {} },
      local: { get: async () => ({}), set: async () => {} },
    },
    tabs: { create() {}, remove() {} },
  };
  const context = vm.createContext({ [apiName]: api, URL, URLSearchParams, AbortController,
    setTimeout, clearTimeout, crypto: require("node:crypto"), atob, btoa });
  vm.runInContext(backgroundSource, context);
  context.pageUrl = pageUrl;
  return vm.runInContext("isPlayerPageSender({ url: pageUrl })", context);
}

async function main() {
  for (const browser of ["firefox", "chrome"]) {
    const apiName = browser === "firefox" ? "browser" : "chrome";
    const bridgeSource = fs.readFileSync(path.join(extensionRoot, browser, "local-bridge.js"), "utf8");
    const backgroundSource = fs.readFileSync(path.join(extensionRoot, browser, "background.js"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.join(extensionRoot, browser, "manifest.json"), "utf8"));
    assert.ok(manifest.content_scripts.some((script) => script.matches.includes(
      "https://bukaii.github.io/crunchyroll-watch-party-poc/player.html*",
    )), `${browser}: manifest must inject only on the configured Pages player`);
    const allowedPages = [
      ...["localhost", "127.0.0.1"].flatMap((host) => [8080, 8081]
        .map((port) => `http://${host}:${port}/web/player.html`)),
      "https://bukaii.github.io/crunchyroll-watch-party-poc/player.html",
      "https://bukaii.github.io/crunchyroll-watch-party-poc/player.html?anime=demo&episode=GN7UD1427",
    ];
    for (const url of allowedPages) {
      assert.equal((await ping(bridgeSource, apiName, url))?.ready, true, `${browser}: ${url}`);
      assert.equal(senderAllowed(backgroundSource, apiName, url), true, `${browser}: ${url}`);
    }
    const rejectedPages = [
      "http://localhost:8082/web/player.html",
      "http://localhost:8081/other.html",
      "http://example.com:8081/web/player.html",
      "https://bukaii.github.io/other-repo/player.html",
      "https://bukaii.github.io/crunchyroll-watch-party-poc/other.html",
      "https://bukaii.github.io.evil.example/crunchyroll-watch-party-poc/player.html",
      "http://bukaii.github.io/crunchyroll-watch-party-poc/player.html",
    ];
    for (const url of rejectedPages) {
      assert.equal(await ping(bridgeSource, apiName, url), undefined, `${browser}: ${url}`);
      assert.equal(senderAllowed(backgroundSource, apiName, url), false, `${browser}: ${url}`);
    }
    assert.equal(await ping(bridgeSource, apiName,
      "https://bukaii.github.io/crunchyroll-watch-party-poc/player.html",
      "https://evil.example"), undefined, `${browser}: origin spoof`);
  }
  console.log("player bridge: Firefox and Chrome origins, paths and sender checks passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
