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
const installSection = homepage.match(/<article[^>]*id="instalacion"[\s\S]*?<\/article>/)?.[0];
assert.ok(installSection, "No se encontró la sección Instalá la extensión");
assert.doesNotMatch(installSection, /<img\b/i, "Los logos de instalación no deben usar imágenes externas o rutas");
assert.doesNotMatch(installSection, /assets\/icons\//i, "Los logos no deben depender de archivos de assets");
const firefoxContainer = installSection.match(/<span class="browser-mark firefox-mark"[^>]*>([\\s\\S]*?)<\\/span>/);
const chromeContainer = installSection.match(/<span class="browser-mark chrome-mark"[^>]*>([\\s\\S]*?)<\\/span>/);
assert.ok(firefoxContainer, "Falta el contenedor del logo Firefox");
assert.ok(chromeContainer, "Falta el contenedor de los logos Chrome / Edge");

const firefoxSvg = firefoxContainer[1].match(/<svg\\b[^>]*>/)?.[0] || "";
const chromeSvgs = [...chromeContainer[1].matchAll(/<svg\\b[^>]*>/g)].map((match) => match[0]);
assert.match(firefoxSvg, /viewBox="0 0 256 265"/, "No se conservó el viewBox original de Firefox");
assert.match(firefoxSvg, /aria-hidden="true"/, "El SVG de Firefox debe ser decorativo");
assert.match(firefoxSvg, /width="24" height="24"/, "El SVG de Firefox debe tener dimensiones explícitas");
assert.equal(chromeSvgs.length, 2, "Chrome / Edge debe contener exactamente dos SVG inline");
assert.match(chromeSvgs[0], /viewBox="0 0 190.5 190.5"/, "No se conservó el viewBox original de Chrome");
assert.match(chromeSvgs[1], /viewBox="0 0 256 256"/, "No se conservó el viewBox original de Edge");
for (const svg of chromeSvgs) {
  assert.match(svg, /aria-hidden="true"/, "Los SVG de Chrome y Edge deben ser decorativos");
  assert.match(svg, /width="24" height="24"/, "Los SVG de Chrome y Edge deben tener dimensiones explícitas");
}
assert.doesNotMatch(homepage, /<img\b[^>]*src=["'](?:assets\/icons\/|https?:\/\/[^"']*svgl)/i, "No deben quedar logos externos o rutas de iconos rotas");

const allIds = [...installSection.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(allIds).size, allIds.length, "Los IDs internos de los SVG inline deben ser únicos");

console.log("homepage install logos: SVG inline de Firefox, Chrome y Edge verificados");
