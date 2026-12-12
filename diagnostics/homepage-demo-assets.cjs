"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const forbiddenName = "ly" + "an";
const scannedRoots = ["web", "extension", "diagnostics"];
const sourceExtensions = new Set([".html", ".js", ".css", ".cjs", ".json", ".mjs"]);
const matches = [];

function scan(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      scan(file);
    } else if (sourceExtensions.has(path.extname(entry.name).toLowerCase())) {
      const content = fs.readFileSync(file, "utf8");
      if (content.toLowerCase().includes(forbiddenName)) matches.push(path.relative(root, file));
    }
  }
}

for (const directory of scannedRoots) scan(path.join(root, directory));
assert.deepEqual(matches, [], "UI, código y fixtures no deben contener el alias personal prohibido");

const homepage = fs.readFileSync(path.join(root, "web/index.html"), "utf8");
const iconPaths = ["web/assets/icons/firefox.svg", "web/assets/icons/chrome.svg", "web/assets/icons/edge.svg"];
for (const iconPath of iconPaths) {
  const absolute = path.join(root, iconPath);
  assert.ok(fs.existsSync(absolute), `Falta el icono local: ${iconPath}`);
  assert.match(fs.readFileSync(absolute, "utf8"), /^<svg\b/, `SVG inválido: ${iconPath}`);
  assert.ok(homepage.includes(iconPath.replace("web/", "")), `La portada no referencia ${iconPath}`);
}
assert.doesNotMatch(homepage, /(?:https?:)?\/\/(?:api\.)?svgl\.app/i, "La portada no debe depender de URLs remotas de SVGL");
console.log("homepage demo assets: alias neutralizado y SVG locales de SVGL verificados");
