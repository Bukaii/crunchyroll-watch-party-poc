"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const bridgeSource = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "local-bridge.js"), "utf8");
const backgroundSource = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "firefox", "background.js"), "utf8");

async function ping(pageUrl, messageOrigin = new URL(pageUrl).origin) {
  const location = new URL(pageUrl);
  const replies = [];
  let onMessage;
  const window = {
    location,
    addEventListener(type, listener) { if (type === "message") onMessage = listener; },
    postMessage(reply) { replies.push(reply); },
  };
  const browser = { runtime: { async sendMessage() { throw new Error("PING must stay local"); } } };
  vm.runInNewContext(bridgeSource, { window, browser });
  await onMessage({ source: window, origin: messageOrigin,
    data: { type: "CR_LOCAL_BRIDGE_PING", requestId: "test-ping" } });
  return replies[0];
}

function senderAllowed(pageUrl) {
  const browser = {
    webRequest: { onBeforeSendHeaders: { addListener() {} } },
    runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} } },
    storage: { session: { get() {}, set() {}, remove() {} } },
    tabs: { create() {}, remove() {} },
  };
  const context = vm.createContext({ browser, URL, URLSearchParams, AbortController,
    setTimeout, clearTimeout, crypto: require("node:crypto"), atob, btoa });
  vm.runInContext(backgroundSource, context);
  context.pageUrl = pageUrl;
  return vm.runInContext("isLocalSender({ url: pageUrl })", context);
}

async function main() {
  for (const host of ["localhost", "127.0.0.1"]) {
    for (const port of [8080, 8081]) {
      const url = `http://${host}:${port}/web/player.html`;
      assert.equal((await ping(url))?.ready, true, url);
      assert.equal(senderAllowed(url), true, url);
    }
  }
  for (const url of [
    "http://localhost:8082/web/player.html",
    "http://localhost:8081/other.html",
    "http://example.com:8081/web/player.html",
  ]) {
    assert.equal(await ping(url), undefined, url);
    assert.equal(senderAllowed(url), false, url);
  }
  assert.equal(await ping("http://localhost:8081/web/player.html", "http://example.com:8081"), undefined);
  console.log("local bridge: allowed ports, hosts, paths and origins passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
