"use strict";
(() => {
  const SOURCE = "watchparty-native-player";
  let lastPath = "";
  let lastId = "";
  function publish() {
    const match = location.pathname.match(/(?:^|\\/)watch\\/([A-Za-z0-9_-]{4,64})(?:\\/|$)/i);
    if (!match || (match[1] === lastId && location.pathname === lastPath)) return;
    lastId = match[1];
    lastPath = location.pathname;
    const message = { source: SOURCE, type: "EPISODE_CONTEXT", episodeId: lastId };
    for (let i = 0; i < window.frames.length; i++) {
      try { window.frames[i].postMessage(message, "*"); } catch {}
    }
  }
  window.addEventListener("popstate", publish);
  window.addEventListener("hashchange", publish);
  publish();
  window.setInterval(publish, 750);
})();
