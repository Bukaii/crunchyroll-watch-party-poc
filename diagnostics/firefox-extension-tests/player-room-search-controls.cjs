"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const html = read("web/player.html");
const js = read("web/player.js");
const controls = read("web/player-controls.js");
const css = read("web/player.css");

assert.ok(!html.includes('id="room-entry"'));
assert.ok(!html.includes("Entrá a una sala compartida"));
assert.ok(!js.includes("appShell.hidden = true"));
assert.ok(!/if\s*\(!hasRoom\)\s*\{[^}]*return;/.test(js),
  "no-room mode must not stop player/search/chat initialization");

assert.ok(js.includes("headerSearchForm?.addEventListener('submit'"));
assert.match(js, /headerSearchForm\?\.addEventListener\('submit',\s*\(event\)\s*=>\s*\{\s*event\.preventDefault\(\);/);
assert.match(js, /episodeInput\?\.addEventListener\('keydown',\s*\(event\)\s*=>\s*\{\s*if\s*\(event\.key !== 'Enter'[^]*?event\.preventDefault\(\);\s*headerSearchForm\?\.requestSubmit\(\);/);
assert.ok(!/headerSearchForm[^;]*location\.(?:assign|href)/.test(js),
  "search submission must not navigate or replace the current query string");

for (const id of ["player-controls", "seek", "play-toggle", "skip-back", "skip-forward",
  "mute-toggle", "volume", "volume-percent", "time-display", "fullscreen-toggle",
  "solo-view-toggle", "center-play"]) {
  assert.equal((html.match(new RegExp('id="' + id + '"', "g")) || []).length, 1,
    "player control must exist exactly once: " + id);
}
for (const [id, action] of [["skip-back", "seekBy(-10)"], ["skip-forward", "seekBy(10)"]]) {
  assert.ok(html.includes('id="' + id + '"'));
  assert.ok(controls.includes(action), id + " must seek by ten seconds");
}
for (const selector of [".player-controls", ".player-icon-button", ".volume-range",
  ".volume-percent", ".time-display", ".solo-view-button.is-idle"]) {
  assert.ok(css.includes(selector), "original player control styling must remain: " + selector);
}
assert.ok(css.includes("visibility: hidden"), "idle controls must leave the hit-testing and accessibility tree");
assert.ok(controls.includes("controls.classList.toggle('is-idle', idle)"));
assert.ok(controls.includes("soloViewToggle.classList.toggle('is-idle', idle)"));
assert.ok(controls.includes("if (keyboardFocusedButton) return;"), "focused controls must not disappear");
for (const listener of ["playToggle.addEventListener('click'", "muteToggle.addEventListener('click'",
  "fullscreenToggle.addEventListener('click'", "soloViewToggle.addEventListener('click'"]) {
  assert.ok(controls.includes(listener), "missing player control listener: " + listener);
}

for (const id of ["chat-status", "chat-participant-count", "chat-log", "chat-form", "chat-input", "chat-send"]) {
  assert.equal((html.match(new RegExp('id="' + id + '"', "g")) || []).length, 1,
    "chat element must exist exactly once: " + id);
}
const chatBindingsStart = js.indexOf("if (!chatForm || !chatInput || !chatSend)");
const chatBindingsEnd = js.indexOf("function collectRoomQualityMetadata", chatBindingsStart);
const chatBindings = js.slice(chatBindingsStart, chatBindingsEnd);
assert.ok(chatBindings.includes("chatForm.addEventListener('submit'"));
assert.ok(chatBindings.includes("chatInput.addEventListener('keydown'"));
assert.ok(chatBindings.includes("chatSend.addEventListener('click'"));
assert.equal((chatBindings.match(/event\.preventDefault\(\);/g) || []).length, 3,
  "submit, Enter and send-button handlers must prevent native behavior");
assert.equal((chatBindings.match(/chatForm\.requestSubmit\(chatSend\);/g) || []).length, 2,
  "Enter and send-button handlers must submit the same form");
assert.ok(js.includes("roomSocketSend({ type: 'CHAT_MESSAGE', text })"));
assert.ok(js.includes("ROOM_WS_ENDPOINT_MISSING"), "production must not point WebSocket traffic at GitHub Pages");
assert.ok(!js.includes("wss://bukaii.github.io/watchparty/ws"));
assert.ok(js.includes("roomSocket.send(JSON.stringify(payload))"),
  "chat messages must be sent through the room WebSocket");

console.log("Player room UI: search submit/Enter, no-room initialization, chat WebSocket and original controls passed.");
