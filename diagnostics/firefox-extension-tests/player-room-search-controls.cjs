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
for (const listener of ["playToggle.addEventListener('click'", "muteToggle.addEventListener('click'",
  "fullscreenToggle.addEventListener('click'", "soloViewToggle.addEventListener('click'"]) {
  assert.ok(controls.includes(listener), "missing player control listener: " + listener);
}

assert.match(js, /chatForm\?\.addEventListener\('submit',\s*\(event\)\s*=>\s*\{\s*event\.preventDefault\(\);/);
assert.ok(js.includes("roomSocketSend({ type: 'CHAT_MESSAGE', text })"));
assert.ok(js.includes("roomSocket.send(JSON.stringify(payload))"),
  "chat messages must be sent through the room WebSocket");

console.log("Player room UI: search submit/Enter, no-room initialization, chat WebSocket and original controls passed.");
