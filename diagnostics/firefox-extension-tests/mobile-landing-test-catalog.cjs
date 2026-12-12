"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "../..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const landingCss = read("web/index.css");
const landingHtml = read("web/index.html");
const playerCss = read("web/player.css");
const componentsCss = read("web/components.css");
const playerHtml = read("web/player.html");
const playerLoader = read("web/player-loader.js");
const playerControls = read("web/player-controls.js");
const testMode = read("web/player-test-mode.js");

const mobileStart = landingCss.indexOf("@media (max-width: 767.98px) {");
const narrowStart = landingCss.indexOf("@media (max-width: 359.98px) {");
assert.ok(mobileStart >= 0 && narrowStart > mobileStart, "landing mobile and narrow-phone rules must exist");
const mobile = landingCss.slice(mobileStart, narrowStart);
const narrow = landingCss.slice(narrowStart);
assert.match(mobile, /\.room-action-bar\s*\{[^}]*flex-direction:\s*column[^}]*gap:\s*12px/s);
assert.match(mobile, /\.room-action-bar\s*>\s*\.primary-action\s*\{[^}]*width:\s*100%[^}]*min-height:\s*46px/s);
assert.match(mobile, /\.room-code-input\s*\{[^}]*min-height:\s*44px[^}]*border:\s*1px solid[^}]*border-radius:\s*6px[^}]*background:\s*var\(--surface-raised\)/s);
assert.match(narrow, /\.join-action\s*\{[^}]*width:\s*100%/s);
assert.match(mobile, /\.closing-actions\s*\{[^}]*align-items:\s*stretch[^}]*flex-direction:\s*column[^}]*gap:\s*12px/s);
assert.match(mobile, /\\.closing-actions\\s+\\.secondary-action\\s*\\{[^}]*min-height:\\s*44px[^}]*align-self:\\s*center/s);
assert.match(landingCss, /\.closing-actions\s*\{[^}]*align-items:\s*center/);
assert.match(mobile, /\.privacy-diagram\s*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column[^}]*align-items:\s*stretch[^}]*gap:\s*12px/s);
assert.match(mobile, /\.diagram-connector\s+i\s*\{[^}]*width:\s*1px[^}]*height:\s*18px/s);
assert.match(mobile, /\.diagram-connector\s+i::after\s*\{[^}]*border-bottom:\s*1px solid/s);

assert.match(playerHtml, /id="solo-view-toggle"[^>]*hidden/);
assert.match(playerControls, /soloViewToggle\.hidden\s*=\s*!interfaceReady/);
assert.match(playerCss, /\.solo-view-button\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
assert.match(componentsCss, /\.track-select\{min-width:0\}[\s\S]*?\.track-select select\{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap\}/);

assert.match(playerLoader, /params\.get\('mode'\)\s*===\s*'test'/);
assert.match(playerLoader, /new URL\('player-test-mode\.js\?v=[^']+', document\.baseURI\)\.href/);
assert.match(playerLoader, /if \(testMode\) \{[\s\S]*?await loadScript[\s\S]*?return;/);
assert.match(testMode, /title:\s*'Morevna · anime independiente'/);
assert.match(testMode, /let seasonIndex\s*=\s*Number\.isInteger\(parsedSeason\)[\s\S]*?:\s*1;/);
assert.match(testMode, /function renderEpisodes\(\)[\s\S]*?episodePicker\.replaceChildren[\s\S]*?renderEpisodeNumbers\(\);/);
assert.match(testMode, /function resolveTestAsset\(path\)\s*\{\s*return new URL\(path, document\.baseURI\)\.href;/);
assert.match(testMode, /track\.src\s*=\s*resolveTestAsset\(source\)/);
assert.match(testMode, /video\.src\s*=\s*resolveTestAsset\(activeEpisode\.src\)/);
assert.match(testMode, /seasonPicker\.replaceChildren\([\s\S]*?seasonPicker\.value\s*=\s*String\(seasonIndex\);[\s\S]*?renderEpisodes\(\);/);
assert.match(testMode, /  updateUrlAndLoad\(\);\n\}\)\(\);\s*$/);
assert.doesNotMatch(testMode, /bridge\(|ensureExtensionReady|CATALOG_EPISODES/);

console.log("Mobile landing, privacy diagram, player controls and independent test catalog checks passed.");
