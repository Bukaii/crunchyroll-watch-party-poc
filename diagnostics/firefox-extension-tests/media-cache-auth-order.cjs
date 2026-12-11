"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

for (const browser of ["firefox", "chrome"]) {
  const file = path.join(__dirname, "..", "..", "extension", browser, "background.js");
  const source = fs.readFileSync(file, "utf8");
  const start = source.indexOf("async function fetchPlaybackResource(message) {");
  assert.notEqual(start, -1, browser + ": fetchPlaybackResource exists");
  const end = source.indexOf("\nasync function fetchSubtitleData", start);
  assert.notEqual(end, -1, browser + ": fetchPlaybackResource end found");
  const handler = source.slice(start, end);
  const cacheLookup = handler.indexOf("const cached = await getCachedPlaybackResource");
  const cacheReturn = handler.indexOf("if (cached) return cached;");
  const authLookup = handler.indexOf("const auth = await getCurrentAuth();");
  assert.ok(cacheLookup >= 0 && cacheReturn > cacheLookup, browser + ": cache lookup returns before auth");
  assert.ok(authLookup > cacheReturn, browser + ": auth is requested only after a cache miss");
}

console.log("media cache auth order: Firefox and Chrome passed");
