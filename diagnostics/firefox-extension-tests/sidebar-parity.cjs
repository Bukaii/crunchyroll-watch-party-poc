"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const root=path.resolve(__dirname,"../.."),read=file=>fs.readFileSync(path.join(root,file),"utf8");
const firefox=JSON.parse(read("extension/firefox/manifest.json")),chrome=JSON.parse(read("extension/chrome/manifest.json"));
assert.equal(firefox.sidebar_action.default_panel,"sidebar/panel.html");
assert.equal(chrome.side_panel.default_path,"sidebar/panel.html");
assert.ok(chrome.permissions.includes("sidePanel"));assert.ok(Number(chrome.minimum_chrome_version)>=116);
assert.ok(read("extension/firefox/background.js").includes("browser.sidebarAction.toggle()"));
assert.ok(read("extension/chrome/background.js").includes("chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })"));
for(const file of ["panel.html","panel.css","panel.js"]){const shared=read("extension/shared/sidebar/"+file);assert.equal(read("extension/firefox/sidebar/"+file),shared);assert.equal(read("extension/chrome/sidebar/"+file),shared);}
const css=read("extension/shared/sidebar/panel.css");for(const token of ["#09090b","#101014","#15151b","rgba(255, 255, 255, 0.08)","#f47521","Plus Jakarta Sans","JetBrains Mono"])assert.ok(css.includes(token));
const js=read("extension/shared/sidebar/panel.js");assert.ok(js.includes("CR_SIDEBAR_ROOM_STATUS"));assert.ok(!js.includes("Bearer")&&!js.includes("authorization")&&!js.includes("access_token")&&!js.includes("sessionKey"));
for (const browser of ["firefox","chrome"]) {
  const background = read(`extension/${browser}/background.js`);
  assert.ok(background.includes("sessionVerified: true, licenseRelayReady: true"));
  assert.ok(background.includes('sessionVerified: false, licenseRelayReady: false'));
}
assert.ok(js.includes("api.tabs.onActivated"));
assert.ok(js.includes("api.tabs.onUpdated"));
assert.ok(js.includes("sessionExpiresAt"));
assert.ok(js.includes("lastReportedExpiresInSeconds"));
assert.ok(js.includes("Sesión local válida"));
const sidebarHtml = read("extension/shared/sidebar/panel.html");
for (const id of ["context-description","room-bridge-status","crunchyroll-link"]) assert.ok(sidebarHtml.includes(`id="${id}"`));
const controls = read("web/player-controls.js");
assert.ok(controls.includes("soloViewToggle.classList.add('is-idle')"));
assert.ok(controls.includes("soloViewToggle.classList.remove('is-idle')"));
assert.ok(read("web/player.css").includes(".episode-list-heading { margin-bottom: 3px;"));
const html=read("web/player.html");for(const id of ["video","player-shell","seek","play-toggle","audio-track","text-track","quality-track","chat-log","chat-form","status","copy-logs","room-badge"])assert.equal((html.match(new RegExp('id="'+id+'"',"g"))||[]).length,1);
assert.ok(html.includes("player-room-ui.js"));assert.ok(read("web/player-room-ui.js").includes("entry.hidden=valid"));
assert.ok(read("web/player.css").includes("aspect-ratio:16/9"));assert.ok(read("web/player.css").includes("grid-template-columns:minmax(0,1fr) 320px"));
assert.ok(read("web/player.js").includes("dataset.extensionAvailable = String(available)"));
process.stdout.write("Sidebar nativo, privacidad de sesión y layout del reproductor: OK.\\n");
