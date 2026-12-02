"use strict";

const fs = require("node:fs");
const path = require("node:path");

const extensionRoot = path.join(__dirname, "..");
const source = JSON.parse(fs.readFileSync(path.join(__dirname, "copy.es.json"), "utf8"));
const generatedCopy = `"use strict";\n\n` +
  `globalThis.WATCHPARTY_COPY = Object.freeze(${JSON.stringify(source.popup, null, 2)});\n`;
const targets = fs.readdirSync(extensionRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(extensionRoot, entry.name))
  .filter((directory) => fs.existsSync(path.join(directory, "manifest.json")) &&
    fs.existsSync(path.join(directory, "popup.html")) && fs.existsSync(path.join(directory, "popup.js")));

if (!targets.length) throw new Error("No browser extension variants found under extension/");

for (const directory of targets) {
  const manifestPath = path.join(directory, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  manifest.name = source.manifest.name;
  manifest.version = source.manifest.version;
  manifest.description = source.manifest.description;
  manifest.action.default_title = source.actionTitle;
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(path.join(directory, "copy.js"), generatedCopy);
}

process.stdout.write(`Generated shared popup copy for ${targets.length} browser variant(s).\n`);
