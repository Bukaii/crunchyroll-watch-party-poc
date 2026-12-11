"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.join(__dirname, "..", "crunchyroll-native-probe");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const scriptPath = path.join(root, "content.js");
const script = fs.readFileSync(scriptPath, "utf8");

assert.equal(manifest.manifest_version, 3);
assert.equal(manifest.content_scripts.length, 1);
const content = manifest.content_scripts[0];
assert.deepEqual(content.matches, [
  "https://www.crunchyroll.com/*",
  "https://static.crunchyroll.com/*",
]);
assert.equal(content.all_frames, true);
assert.equal(content.run_at, "document_idle");
assert.deepEqual(content.js, ["content.js"]);
assert.deepEqual(manifest.host_permissions, [
  "https://www.crunchyroll.com/*",
  "https://static.crunchyroll.com/*",
]);
assert.equal(manifest.permissions, undefined, "el diagnóstico no debe pedir permisos API");
assert.equal(manifest.background, undefined, "el diagnóstico no necesita background");
assert.ok(script.includes("HTMLMediaElement.HAVE_METADATA"));
assert.ok(script.includes("selected.play()"));
assert.ok(script.includes("selected.pause()"));
assert.ok(script.includes("selected.currentTime = target"));
assert.ok(script.includes("window === window.top"));\nassert.ok(script.includes("host.contains(record.target)"), "el observer debe ignorar mutaciones de su propio panel");\nassert.ok(script.includes("EPISODE_CONTEXT"));\nassert.ok(script.includes("episodeFromPath(location.pathname)"));
for (const forbidden of ["fetch(", "XMLHttpRequest", "webRequest", "Authorization", "Bearer ", "challengeBase64"]) {
  assert.equal(script.includes(forbidden), false, "el diagnóstico no debe contener " + forbidden);
}

const syntax = spawnSync(process.execPath, ["--check", scriptPath], { encoding: "utf8" });
assert.equal(syntax.status, 0, syntax.stderr || syntax.stdout);
console.log("native player probe: manifest, scope, controls and syntax passed");
