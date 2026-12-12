"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const home = fs.readFileSync("web/index.html", "utf8");
const homeCss = fs.readFileSync("web/home.css", "utf8");
const player = fs.readFileSync("web/player.html", "utf8");
const playerCss = fs.readFileSync("web/player.css", "utf8");

function countId(source, id) {
  return (source.match(new RegExp('id="' + id + '"', "g")) || []).length;
}

for (const id of ["create-room", "join-room-form", "room-code", "room-error"]) {
  assert.equal(countId(home, id), 1, "homepage integration ID must exist exactly once: " + id);
}

for (const forbidden of ["steps-grid", "feature-grid", "download-grid", "room-panel", "download-card"]) {
  assert.equal(home.includes('class="' + forbidden + '"'), false, "homepage must not return to repeated card layouts: " + forbidden);
}
assert.ok(home.includes('class="sync-diagram"'), "homepage must explain the shared playback point visually");
assert.ok(home.includes("Esquema conceptual"), "the illustrative synchronization diagram must not imply live data");
assert.ok(home.includes('class="process-list"'), "how-it-works must remain a sequential reading path");
assert.ok(home.includes('class="capabilities-list"'), "capabilities must be presented as editorial rows");
assert.ok(home.includes('class="download-list"'), "browser downloads must be presented as rows");
assert.ok(home.includes("releases/latest"), "Firefox download must link to GitHub Releases");
assert.ok(home.includes("archive/refs/heads/main.zip"), "Chrome manual package must remain available");
assert.ok(homeCss.includes('"Bahnschrift"'), "homepage must use its declared display face");
assert.ok(homeCss.includes('"Aptos"'), "homepage must use its declared reading face");
assert.ok(homeCss.includes('"Cascadia Code"'), "timecodes must use tabular mono typography");
assert.equal(homeCss.includes("system-ui"), false, "homepage must not fall back to an unchosen generic system-ui stack");

const playerIds = [
  "episode-search", "episode", "search-results", "current-title-heading", "current-title",
  "room-badge", "season-picker", "season-picker-trigger", "season-picker-options",
  "episode-picker", "episode-picker-options", "start", "video", "solo-view-toggle",
  "center-play", "player-controls", "seek", "play-toggle", "skip-back", "skip-forward",
  "mute-toggle", "volume", "time-display", "settings-toggle", "player-settings",
  "settings-close", "settings-tab-tracks", "settings-tab-quality", "settings-tracks",
  "settings-quality", "audio-track", "audio-options", "text-track", "text-options",
  "quality-track", "quality-options", "playback-state", "copy-logs", "status",
  "chat-status", "chat-log", "chat-form", "chat-input"
];
for (const id of playerIds) {
  assert.equal(countId(player, id), 1, "player integration ID must exist exactly once: " + id);
}
assert.ok(player.includes('class="player-page"'), "player page must opt into its presentation system");
assert.ok(player.includes('class="player-context-description"'), "player must explain the room context");
assert.ok(playerCss.includes('"Bahnschrift"'), "player must share the display face");
assert.ok(playerCss.includes('"Aptos"'), "player must share the reading face");
assert.ok(playerCss.includes(".player-page main { padding-top: 0; }"), "player must not inherit duplicate page top spacing");
assert.ok(playerCss.includes("background: var(--canvas);"), "player body must paint the shared page background");
assert.ok(playerCss.includes(".player-page .player-stage .video-frame { border: 0; border-radius: 0;"), "video must remain the visual center without a decorative card frame");

console.log("web presentation: editorial structure, typography, downloads and player contracts passed");
