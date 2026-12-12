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
    addEventListener(name, listener) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(listener);
    },
    removeEventListener(name, listener) { listeners.get(name)?.delete(listener); },
    emit(name) { for (const listener of listeners.get(name) || []) listener(); },
  };
}

async function main() {
  const messages = [];
  const events = new Map();
  const video = createVideo();
  const windowListeners = new Map();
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
  };
  class MutationObserver {
    constructor(callback) { observerCallback = callback; }
    observe() {}
    disconnect() {}
  }
  const context = vm.createContext({
    document,
    window,
    location: { pathname: "/watch/GXJHM3P9Q" },
    MutationObserver,
    browser: { runtime: { sendMessage(message) { messages.push(message); return Promise.resolve({ ok: true }); } } },
    Date,
    JSON,
    Number,
    String,
    Boolean,
  });

  vm.runInContext(source, context);
  assert.equal(typeof observerCallback, "function", "monitor must observe player replacement");
  video.emit("loadedmetadata");
  await Promise.resolve();
  assert.equal(messages.at(-1).type, "CR_NATIVE_PLAYER_UPDATE");
  assert.equal(messages.at(-1).snapshot.episodeId, "GXJHM3P9Q");
  assert.equal(messages.at(-1).snapshot.title, "Demo Episode | Crunchyroll");
  assert.equal(messages.at(-1).snapshot.duration, 1440);
  assert.equal("currentSrc" in messages.at(-1).snapshot, false, "media URLs must not be collected");

  const count = messages.length;
  video.emit("timeupdate");
  await Promise.resolve();
  assert.equal(messages.length, count, "updates within the same second must be deduplicated");
  video.currentTime = 14.1;
  video.emit("timeupdate");
  await Promise.resolve();
  assert.equal(messages.length, count + 1, "position changes must be published");

  windowListeners.get("pagehide")();
  await Promise.resolve();
  assert.equal(messages.at(-1).type, "CR_NATIVE_PLAYER_CLEAR");
  assert.equal(video.isConnected, true, "monitor must not modify the page or video element");
  assert.equal(typeof observerCallback, "function");
  console.log("native Crunchyroll monitor: metadata, state updates, deduplication and cleanup passed");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
