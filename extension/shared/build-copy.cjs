"use strict";

const fs = require("node:fs");
const path = require("node:path");

const extensionRoot = path.join(__dirname, "..");
const source = JSON.parse(fs.readFileSync(path.join(__dirname, "copy.es.json"), "utf8"));
const generatedCopy = `"use strict";\\n\\n` +
  `globalThis.WATCHPARTY_COPY = Object.freeze(${JSON.stringify(source.popup, null, 2)});\\n`;
const targets = fs.readdirSync(extensionRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(extensionRoot, entry.name))
  .filter((directory) => fs.existsSync(path.join(directory, "manifest.json")) &&
    fs.existsSync(path.join(directory, "popup.html")) && fs.existsSync(path.join(directory, "popup.js")));

if (!targets.length) throw new Error("No browser extension variants found under extension/");

for (const directory of targets) {
  const manifestPath = path.join(directory, "manifest.json");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const browserName = path.basename(directory);
  manifest.name = source.manifest.name;
  manifest.version = source.manifest.version;
  manifest.description = source.manifest.description;
  manifest.action.default_title = source.actionTitle;
  delete manifest.action.default_popup;

  if (browserName === "firefox") {
    manifest.sidebar_action = {
      default_title: "watchparty.",
      default_panel: "sidebar/panel.html",
      open_at_install: false
    };
  } else if (browserName === "chrome") {
    manifest.minimum_chrome_version = "114";
    manifest.permissions = [...new Set([...(manifest.permissions || []), "sidePanel"])];
    manifest.side_panel = { default_path: "sidebar/panel.html" };
  }

  if (browserName === "firefox") {
    manifest.sidebar_action = {
      default_title: "watchparty.",
      default_panel: "sidebar/panel.html",
      open_at_install: false
    };
  } else if (browserName === "chrome") {
    manifest.permissions = [...new Set([...(manifest.permissions || []), "sidePanel"])];
    manifest.side_panel = { default_path: "sidebar/panel.html" };
  }

  const contentScripts = manifest.content_scripts || [];
  const monitorMatches = ["https://www.crunchyroll.com/watch/*"];
  const existingMonitor = contentScripts.find((entry) =>
    entry.js?.includes("crunchyroll-monitor.js"));
  if (existingMonitor) {
    existingMonitor.matches = monitorMatches;
    existingMonitor.run_at = "document_idle";
  } else {
    contentScripts.push({ matches: monitorMatches, js: ["crunchyroll-monitor.js"], run_at: "document_idle" });
  }
  manifest.content_scripts = contentScripts;

  const sidebarDirectory = path.join(directory, "sidebar");
  fs.mkdirSync(sidebarDirectory, { recursive: true });
  for (const file of ["panel.html", "panel.css", "panel.js"]) {
    fs.copyFileSync(path.join(__dirname, "sidebar", file), path.join(sidebarDirectory, file));
  }
  fs.copyFileSync(path.join(__dirname, "crunchyroll-monitor.js"),
    path.join(directory, "crunchyroll-monitor.js"));
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\\n`);
  fs.writeFileSync(path.join(directory, "copy.js"), generatedCopy);
}

process.stdout.write(`Generated shared popup and sidebar assets for ${targets.length} browser variant(s).\\n`);
