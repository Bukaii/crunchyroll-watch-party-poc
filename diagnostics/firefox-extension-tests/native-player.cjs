"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "..", "extension", "shared", "crunchyroll-monitor.js"), "utf8");

function createVideo() {
  const listeners = new Map();
  return {
    isConnected: true,
    paused: true,
    ended: false,
    currentTime: 12.4,
    duration: 1440,
    playbackRate: 1,
    readyState: 4,
    videoWidth: 1920,
    videoHeight: 1080,
    poster: "https://img1.ak.crunchyroll.com/i/poster.jpg",
    addEventListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); },
    emit(name) { for (const listener of listeners.get(name) || []) listener(); },
  };
}

async function main() {
  for (const browser of ["firefox", "chrome"]) {
    const root = path.join(__dirname, "..", "..", "extension", browser);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
    assert.equal(manifest.version, "0.1.34", browser + ": both packages must expose the new local-test version");
    assert.equal("default_popup" in manifest.action, false, browser + ": toolbar action must open the sidebar");
    assert.ok(manifest.content_scripts.some((entry) =>
      entry.matches.includes("https://www.crunchyroll.com/watch/*") &&
      entry.matches.includes("https://www.crunchyroll.com/*/watch/*") &&
      entry.js.includes("crunchyroll-monitor.js")), browser + ": monitor must cover standard and localized watch pages");
    assert.ok(fs.readFileSync(path.join(root, "copy.js"), "utf8").includes("monitor local"), browser + ": activation disclosure must include native monitoring");
    const background = fs.readFileSync(path.join(root, "background.js"), "utf8");
    assert.ok(background.includes("a-z0-9]{2,3}") && background.includes("watch"),
      browser + ": background must accept locale-prefixed episode sender URLs");
    assert.ok(!fs.readFileSync(path.join(root, "copy.js"), "utf8").includes("Cuenta propia"),
      browser + ": redundant credential label must not remain in generated copy");
    assert.equal(fs.readFileSync(path.join(root, "crunchyroll-monitor.js"), "utf8"), source,
      browser + ": generated monitor must match shared source");
    const panelHtml = fs.readFileSync(path.join(root, "sidebar", "panel.html"), "utf8");
    const panelCss = fs.readFileSync(path.join(root, "sidebar", "panel.css"), "utf8");
    const panelJs = fs.readFileSync(path.join(root, "sidebar", "panel.js"), "utf8");
    assert.ok(!panelHtml.includes("Cuenta propia") && !panelHtml.includes("credenciales locales"),
      browser + ": redundant credential label must be removed");
    assert.ok(!panelHtml.includes("Watch Party externo"),
      browser + ": external mode explanation must not occupy the sidebar");
    assert.ok(panelCss.includes("white-space: nowrap") && panelCss.includes("margin-top: auto") &&
      panelCss.includes(".progress-fill"), browser + ": compact buttons, anchored footer and progress UI are required");
    assert.ok(panelJs.includes("progressFill.style.width") && panelJs.includes("snapshot.poster"),
      browser + ": player UI must reflect real progress and artwork");
    for (const file of ["panel.html", "panel.css", "panel.js"]) {
      assert.equal(fs.readFileSync(path.join(root, "sidebar", file), "utf8"),
        fs.readFileSync(path.join(__dirname, "..", "..", "extension", "shared", "sidebar", file), "utf8"),
        browser + ": generated sidebar " + file + " must match shared source");
    }
    if (browser === "firefox") {
      assert.equal(manifest.sidebar_action.default_panel, "sidebar/panel.html");
      assert.equal(manifest.sidebar_action.default_title, " ", "Firefox must not render a duplicate browser sidebar title");
    } else {
      assert.ok(manifest.permissions.includes("sidePanel"));
      assert.equal(manifest.side_panel.default_path, "sidebar/panel.html");
      assert.equal(manifest.minimum_chrome_version, "114");
    }
  }

  const messages = [];
  const events = new Map();
  let monitorEnabled = false;
  let monitorListener;
  const video = createVideo();
  const windowListeners = new Map();
  const pageLocation = { pathname: "/es-419/watch/GXJHM3P9Q" };
  let observerCallback;
  const document = {
    readyState: "complete",
    title: "Demo Episode | Crunchyroll",
    location: undefined,
    documentElement: {},
    querySelector(selector) { assert.equal(selector, "video"); return video; },
    addEventListener(name, listener) { events.set(name, listener); },
  };
  const window = {
    addEventListener(name, listener) { windowListeners.set(name, listener); },
    removeEventListener(name, listener) { if (windowListeners.get(name) === listener) windowListeners.delete(name); },
  };
  class MutationObserver {
    constructor(callback) { observerCallback = callback; }
    observe() {}
    disconnect() {}
  }
  const context = vm.createContext({
    document,
    window,
    location: pageLocation,
    MutationObserver,
    browser: { runtime: {
      sendMessage(message) {
        messages.push(message);
        return Promise.resolve(message.type === "CR_NATIVE_PLAYER_MONITOR_PERMISSION"
          ? { enabled: monitorEnabled } : { ok: true });
      },
      onMessage: { addListener(listener) { monitorListener = listener; } },
    } },
    Date,
    JSON,
    Number,
    String,
    Boolean,
  });

  vm.runInContext(source, context);
  await Promise.resolve();
  assert.equal(observerCallback, undefined, "monitor must not observe before explicit activation");
  monitorEnabled = true;
  monitorListener({ type: "CR_NATIVE_PLAYER_START" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(typeof observerCallback, "function", "monitor must observe player replacement after activation");
  video.emit("loadedmetadata");
  await Promise.resolve();
  assert.equal(messages.at(-1).type, "CR_NATIVE_PLAYER_UPDATE");
  assert.equal(messages.at(-1).snapshot.episodeId, "GXJHM3P9Q");
  assert.equal(messages.at(-1).snapshot.title, "Demo Episode | Crunchyroll");
  assert.equal(messages.at(-1).snapshot.duration, 1440);
  assert.equal(messages.at(-1).snapshot.poster, "https://img1.ak.crunchyroll.com/i/poster.jpg");
  assert.equal("currentSrc" in messages.at(-1).snapshot, false, "media URLs must not be collected");
  pageLocation.pathname = "/pt-BR/watch/NEW_EPISODE/episode-title";
  observerCallback();
  await Promise.resolve();
  assert.equal(messages.at(-1).snapshot.episodeId, "NEW_EPISODE", "SPA episode changes must refresh the snapshot");

  const count = messages.length;
  video.emit("timeupdate");
  await Promise.resolve();
  assert.equal(messages.length, count, "updates within the same second must be deduplicated");
  video.currentTime = 14.1;
  video.emit("timeupdate");
  await Promise.resolve();
  assert.equal(messages.length, count + 1, "position changes must be published");

  monitorListener({ type: "CR_NATIVE_PLAYER_STOP" });
  const stoppedCount = messages.length;
  video.emit("timeupdate");
  await Promise.resolve();
  assert.equal(messages.length, stoppedCount, "monitor stop must detach media listeners");
  windowListeners.get("pagehide")();
  await Promise.resolve();
  assert.equal(messages.at(-1).type, "CR_NATIVE_PLAYER_CLEAR");
  assert.equal(video.isConnected, true, "monitor must not modify the page or video element");
  assert.equal(typeof observerCallback, "function");
  console.log("native Crunchyroll monitor: metadata, state updates, deduplication and cleanup passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
