"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync("web/player-loader.js", "utf8");
const assetUrl = "https://cdnjs.cloudflare.com/ajax/libs/shaka-player/5.3.6/shaka-player.compiled.js";
const integrity = "sha384-jqzqM5YxxEU0mPasJt+9ftmh2tV/OXVjjuXGfFQE+yau20bBDqzIvf2cejbOf9K6";

assert.ok(source.includes(assetUrl), "Shaka URL must stay on the reviewed version");
assert.ok(source.includes(integrity), "Shaka SRI hash changed; verify it against the exact CDN asset");
assert.ok(source.includes("script.integrity = integrity"), "external script must use its SRI digest");
assert.ok(source.includes("script.crossOrigin = 'anonymous'"), "SRI request must use anonymous CORS");

console.log("web integrity: Shaka 5.3.6 URL, SRI and CORS settings passed");
