"use strict";
(() => {
  const SOURCE = "watchparty-native-player";
  let lastPath = "";
  let lastId = "";
  function publish(force = false) {
    const match = location.pathname.match(/(?:^|\/)watch\/([A-Za-z0-9_-]{4,64})(?:\/|$)/i);
    if (!match) return;
    if (!force && match[1] === lastId && location.pathname === lastPath) return;
    lastId = match[1];
    lastPath = location.pathname;
    const message = { source: SOURCE, type: "EPISODE_CONTEXT", episodeId: lastId };
    for (let i = 0; i < window.frames.length; i++) {
      try { window.frames[i].postMessage(message, "https://static.crunchyroll.com"); } catch {}
    }
  }
  window.addEventListener("popstate", () => publish(true));
  window.addEventListener("hashchange", () => publish(true));
  window.addEventListener("message", event => {
    if (event.origin !== "https://static.crunchyroll.com" || event.source === window) return;
    if (event.data?.source === SOURCE && event.data?.type === "REQUEST_EPISODE_CONTEXT") publish(true);
  });
  publish();
  window.setInterval(publish, 750);
})();
