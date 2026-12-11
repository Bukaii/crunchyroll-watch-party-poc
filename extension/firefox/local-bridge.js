"use strict";

const ALLOWED_PATHS_BY_ORIGIN = new Map([
  ["http://localhost:8080", "/web/player.html"],
  ["http://127.0.0.1:8080", "/web/player.html"],
  ["http://localhost:8081", "/web/player.html"],
  ["http://127.0.0.1:8081", "/web/player.html"],
  ["https://bukaii.github.io", "/crunchyroll-watch-party-poc/player.html"],
]);
const ALLOWED_ORIGINS = new Set(ALLOWED_PATHS_BY_ORIGIN.keys());
const ALLOWED_TYPES = new Set([
  "CR_LOCAL_BRIDGE_PING",
  "CR_LOCAL_BRIDGE_STATUS",
  "CR_LOCAL_BRIDGE_ENSURE_SESSION",
  "CR_LOCAL_BRIDGE_PROGRESS_SAVE",
  "CR_LOCAL_BRIDGE_PROGRESS_COMPLETE",
  "CR_LOCAL_BRIDGE_PROGRESS_FLUSH",
  "CR_LOCAL_BRIDGE_FORGET",
  "CR_LOCAL_BRIDGE_PLAYBACK",
  "CR_LOCAL_BRIDGE_CATALOG_SEARCH",
  "CR_LOCAL_BRIDGE_CATALOG_SEASONS",
  "CR_LOCAL_BRIDGE_CATALOG_EPISODES",
  "CR_LOCAL_BRIDGE_LICENSE",
  "CR_LOCAL_BRIDGE_RESOURCE",
  "CR_LOCAL_BRIDGE_SUBTITLE_DATA",
  "CR_LOCAL_BRIDGE_ROOM_SESSION",
  "CR_LOCAL_BRIDGE_ROOM_LICENSE_CHALLENGE",
  "CR_LOCAL_BRIDGE_ROOM_SUBTITLE_VTT",
  "CR_LOCAL_BRIDGE_ROOM_RESOURCE",
]);

window.addEventListener("message", async (event) => {
  if (!ALLOWED_ORIGINS.has(window.location.origin) ||
      ALLOWED_PATHS_BY_ORIGIN.get(window.location.origin) !== window.location.pathname) return;
  if (event.source !== window || event.origin !== window.location.origin ||
      !ALLOWED_ORIGINS.has(event.origin) || !event.data || typeof event.data !== "object" ||
      !ALLOWED_TYPES.has(event.data.type) || typeof event.data.requestId !== "string") return;

  const { requestId, type, ...payload } = event.data;
  if (type === "CR_LOCAL_BRIDGE_PING") {
    window.postMessage({ type: `${type}_RESULT`, requestId, ok: true, ready: true }, event.origin);
    return;
  }
  let timeoutId;
  try {
    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error("background_response_timeout")), 55_000);
    });
    const result = await Promise.race([
      browser.runtime.sendMessage({ type, ...payload }),
      timeout,
    ]);
    const response = result && typeof result === "object"
      ? { ...result }
      : { ok: false, reason: "empty_background_response" };
    if (typeof response.requestId === "string") {
      response.providerRequestId = response.requestId;
      delete response.requestId;
    }
    window.postMessage({ ...response, type: `${type}_RESULT`, requestId }, event.origin);
  } catch (error) {
    const reason = error?.message === "background_response_timeout"
      ? "background_response_timeout"
      : error?.message || "extension_runtime_error";
    window.postMessage({ type: `${type}_RESULT`, requestId, ok: false, reason }, event.origin);
  } finally {
    clearTimeout(timeoutId);
  }
});
