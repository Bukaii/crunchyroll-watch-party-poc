"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.resolve(__dirname, "../../web/main.js"), "utf8");

function boot(openResult) {
  const listeners = {};
  const elements = {
    "#create-room": { addEventListener(type, callback) { listeners.create = callback; } },
    "#join-room-form": { addEventListener(type, callback) { listeners.join = callback; } },
    "#room-code": { addEventListener(type, callback) { listeners.input = callback; }, value: "" },
    "#room-error": { hidden: true, textContent: "" },
  };
  const assigned = [];
  const opened = [];
  const context = {
    document: { querySelector(selector) { return elements[selector]; } },
    localStorage: { length: 0, key() { return null; }, getItem() { return null; }, removeItem() {} },
    crypto: { getRandomValues(bytes) { bytes.fill(0); return bytes; } },
    Uint8Array,
    window: {
      open(...args) { opened.push(args); return typeof openResult === "function" ? openResult() : openResult; },
      location: { assign(url) { assigned.push(url); } },
    },
  };
  vm.runInNewContext(source, context, { filename: "web/main.js" });
  return { listeners, elements, assigned, opened };
}

const popup = { opener: {} };
const successful = boot(popup);
successful.listeners.create();
assert.equal(successful.opened.length, 1, "creating a room must open exactly one tab");
assert.equal(successful.opened[0][0], "player.html?room=AAAAAA", "room URL must remain relative for GitHub Pages");
assert.equal(successful.opened[0][1], "_blank");
assert.equal(successful.opened[0].length, 2, "noopener must be applied through opener after obtaining the window handle");
assert.equal(popup.opener, null, "the room tab must not retain a reference to the landing page");
assert.deepEqual(successful.assigned, [], "the original landing page must not navigate to the new room");

const blocked = boot(null);
blocked.listeners.create();
assert.deepEqual(blocked.assigned, [], "a blocked popup must not redirect the original page");
assert.equal(blocked.elements["#room-error"].hidden, false, "a blocked popup must show a visible error");
assert.match(blocked.elements["#room-error"].textContent, /bloqueó la ventana/i);

console.log("Room creation opens one independent tab and preserves the landing page.");
