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
const logos = [
  { name: "Firefox", className: "firefox-mark", viewBox: "0 0 256 265" },
  { name: "Chrome", className: "chrome-mark", viewBox: "0 0 190.5 190.5" },
  { name: "Edge", className: "chrome-mark", viewBox: "0 0 256 256" },
];
for (const logo of logos) {
  const container = installSection.match(new RegExp('<span class="browser-mark [^"]*' + logo.className + '[^"]*"[^>]*>([\\s\\S]*?)<\\/span>'));
  assert.ok(container, `Falta el contenedor del logo ${logo.name}`);
  assert.match(container[1], /<svg\b/, `El logo ${logo.name} no está inline`);
  assert.ok(container[1].includes(`viewBox="${logo.viewBox}"`), `El viewBox original de ${logo.name} no se conservó`);
  assert.match(container[1], /aria-hidden="true"/, `El SVG de ${logo.name} debe ser decorativo`);
  assert.match(container[1], /width="24" height="24"/, `El SVG de ${logo.name} debe tener dimensiones explícitas`);
}
assert.doesNotMatch(homepage, /<img\b[^>]*src=["'](?:assets\/icons\/|https?:\/\/[^"']*svgl)/i, "No deben quedar logos externos o rutas de iconos rotas");

const allIds = [...installSection.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(allIds).size, allIds.length, "Los IDs internos de los SVG inline deben ser únicos");

console.log("homepage install logos: SVG inline de Firefox, Chrome y Edge verificados");
