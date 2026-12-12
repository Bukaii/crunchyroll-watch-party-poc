"use strict";

const STORAGE_KEY = "volatileCrunchyrollPlaybackAuth";
const AUTH_CLIENT_KEY = "volatileCrunchyrollWebClient";
const COOLDOWN_KEY = "volatileCrunchyrollPlaybackCooldown";
const PROGRESS_PENDING_KEY = "pendingCrunchyrollPlayheads";
const PROGRESS_COMPLETIONS_KEY = "pendingCrunchyrollCompletions";
const PROGRESS_ACCOUNT_KEY = "sessionCrunchyrollAccountId";
const PROGRESS_ACCOUNT_RETRY_KEY = "sessionCrunchyrollAccountLookupRetryAt";
const PROGRESS_NEXT_SYNC_KEY = "crunchyrollProgressNextSyncAt";
const MIN_PROGRESS_SYNC_INTERVAL_MS = 10 * 60 * 1000;
const MIN_COMPLETION_SYNC_INTERVAL_MS = 2 * 60 * 1000;
const PROGRESS_FAILURE_BACKOFF_MS = 15 * 60 * 1000;
const EXTENSION_ENABLED_KEY = "crunchyrollBridgeEnabled";
const OPAQUE_TOKEN_MAX_AGE_MS = 4 * 60 * 1000;
const TOKEN_EXPIRY_MARGIN_MS = 30 * 1000;
const AUTH_REFRESH_TIMEOUT_MS = 20 * 1000;
const AUTH_REFRESH_FAILURE_COOLDOWN_MS = 2 * 60 * 1000;
const DIRECT_REFRESH_FAILURE_COOLDOWN_MS = 15 * 60 * 1000;
const MAX_PLAYBACK_SESSION_MS = 60 * 60 * 1000;
const PLAYBACK_PREFIX = "volatilePlayback:";
const ROOM_SESSION_PREFIX = "volatileRoomSession:";
const ROOM_SESSION_REUSE_TTL_MS = 5 * 60 * 1000;
const CATALOG_SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const CATALOG_SEASONS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CATALOG_EPISODES_TTL_MS = 12 * 60 * 60 * 1000;
const CATALOG_MAX_STALE_MS = 30 * 24 * 60 * 60 * 1000;
const CATALOG_CACHE_MAX_ENTRIES = 200;
const CATALOG_CACHE_PREFIX = "catalogCache:";
const LEGACY_CATALOG_CACHE_PREFIX = "volatileCatalogCache:";
const AUTH_DEVICE_ID_KEY = "volatileCrunchyrollDeviceId";
const MAX_RESOURCE_BYTES = 12 * 1024 * 1024;
const MEDIA_RESOURCE_CACHE_NAME = "watchparty-media-resources-v1";
const MEDIA_RESOURCE_CACHE_INDEX_KEY = "volatileMediaResourceCacheIndex";
const MEDIA_RESOURCE_CACHE_TTL_MS = 5 * 60 * 1000;
const MEDIA_RESOURCE_CACHE_MAX_BYTES = 256 * 1024 * 1024;
const MEDIA_RESOURCE_CACHE_MAX_ENTRIES = 256;
const MEDIA_RESOURCE_CACHE_CLEANUP_ALARM = "watchparty-media-cache-cleanup";
const MEDIA_RESOURCE_CACHE_CLEANUP_INTERVAL_MINUTES = 1;
const NATIVE_PLAYER_STATE_KEY = "nativeCrunchyrollPlayerSnapshot";

if (chrome.sidePanel?.setPanelBehavior) {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

function isSidebarSender(sender) {
  try {
    return sender.id === chrome.runtime.id &&
      new URL(sender.url || "").pathname.endsWith("/sidebar/panel.html");
  } catch {
    return false;
  }
}

function isCrunchyrollMonitorSender(sender) {
  try {
    const url = new URL(sender.url || "");
    return url.origin === "https://www.crunchyroll.com" &&
      /^(?:\/[a-z]{2}(?:-[a-z0-9]{2,3})?)?\/watch\/[A-Za-z0-9_-]+/i.test(url.pathname) &&
      Number.isInteger(sender.tab?.id);
  } catch {
    return false;
  }
}

function normalizeNativePlayerSnapshot(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const finite = (item, fallback = 0) => Number.isFinite(Number(item)) ? Number(item) : fallback;
  const episodeId = typeof value.episodeId === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(value.episodeId)
    ? value.episodeId : "";
  return {
    episodeId,
    title: typeof value.title === "string" ? value.title.slice(0, 240) : "",
    poster: (() => {
      try {
        const url = new URL(typeof value.poster === "string" ? value.poster : "");
        const host = url.hostname.toLowerCase();
        return url.protocol === "https:" && (host === "crunchyroll.com" || host.endsWith(".crunchyroll.com") || host.endsWith(".crunchyrollcdn.com")) ? url.href : "";
      } catch { return ""; }
    })(),
    paused: value.paused === true,
    ended: value.ended === true,
    currentTime: Math.max(0, finite(value.currentTime)),
    duration: Math.max(0, finite(value.duration)),
    playbackRate: Math.min(16, Math.max(0.1, finite(value.playbackRate, 1))),
    readyState: Math.min(4, Math.max(0, Math.floor(finite(value.readyState)))),
    width: Math.min(16384, Math.max(0, Math.floor(finite(value.width)))),
    height: Math.min(16384, Math.max(0, Math.floor(finite(value.height)))),
    observedAt: Math.max(0, finite(value.observedAt, Date.now())),
  };
}

const LICENSE_URL = "https://cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine";
const TOKEN_URL = "https://www.crunchyroll.com/auth/v1/token";
const LOCAL_ORIGINS = new Set([
  "http://localhost:8080", "http://127.0.0.1:8080",
  "http://localhost:8081", "http://127.0.0.1:8081",
]);
const GITHUB_PAGES_ORIGIN = "https://bukaii.github.io";
const GITHUB_PAGES_PLAYER_PATH = "/crunchyroll-watch-party-poc/player.html";
let extensionEnabled = false;
let extensionStateReady = Promise.resolve();
if (chrome.storage.local) {
  extensionEnabled = false;
  extensionStateReady = chrome.storage.local.get(EXTENSION_ENABLED_KEY).then((values) => {
    extensionEnabled = values[EXTENSION_ENABLED_KEY] === true;
  }).catch(() => { extensionEnabled = false; });
}
let authRefreshInFlight = null;
let directRefreshInFlight = null;
let lastAuthRefreshFailureAt = 0;
let lastDirectRefreshFailureAt = 0;
let directRefreshRateLimitedUntil = 0;
let lastRefreshMethod = "";
let cmsCatalogAuth = null;
const catalogRequestsInFlight = new Map();
let catalogRequestQueue = Promise.resolve();
let playbackRequestInFlight = false;
let progressSyncInFlight = null;
let progressSyncQueue = Promise.resolve();
const authDeviceIdPromise = chrome.storage.session.get(AUTH_DEVICE_ID_KEY).then(async (values) => {
  const existing = values[AUTH_DEVICE_ID_KEY];
  if (typeof existing === "string" && /^[0-9a-f-]{36}$/i.test(existing)) return existing;
  const created = crypto.randomUUID();
  await chrome.storage.session.set({ [AUTH_DEVICE_ID_KEY]: created });
  return created;
}).catch(() => crypto.randomUUID());
function authDeviceType() {
  const platform = navigator.userAgentData?.platform || navigator.platform || "";
  if (/win/i.test(platform)) return "Chrome on Windows";
  if (/mac/i.test(platform)) return "Chrome on Mac";
  if (/linux/i.test(platform)) return "Chrome on Linux";
  return "Chrome";
}

function validBearer(value) {
  return typeof value === "string" && /^Bearer [\x21-\x7E]{16,}$/.test(value);
}

function isCaptureRequest(details) {
  if (details.tabId < 0) return false;
  try {
    const url = new URL(details.url);
    return url.origin === "https://www.crunchyroll.com" && (
      url.pathname === "/accounts/v1/me" ||
      /^\/playback\/v3\/[^/]+\/web\/(?:chrome|firefox)\/play\/?$/.test(url.pathname)
    );
  } catch {
    return false;
  }
}

function captureObservedHeaders(details) {
    if (!extensionEnabled) return;
    if (details.tabId < 0) return;
    let requestUrl;
    try { requestUrl = new URL(details.url); } catch { return; }
    if (requestUrl.origin === "https://www.crunchyroll.com" && requestUrl.pathname === "/auth/v1/token") {
      const client = (details.requestHeaders || []).find((header) =>
        header.name.toLowerCase() === "authorization" &&
        /^Basic [A-Za-z0-9+/=]{8,256}$/.test(header.value || ""));
      if (client) chrome.storage.session.set({ [AUTH_CLIENT_KEY]: client.value }).catch(() => {});
      return;
    }
    if (!isCaptureRequest(details)) return;
    const auth = (details.requestHeaders || []).find((header) =>
      header.name.toLowerCase() === "authorization");
    if (!auth || !validBearer(auth.value)) return;
    chrome.storage.session.set({
      [STORAGE_KEY]: { authorization: auth.value, observedAt: Date.now() },
    }).catch(() => {});
}

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => { void extensionStateReady.then(() => captureObservedHeaders(details)); },
  { urls: [
    TOKEN_URL + "*",
    "https://www.crunchyroll.com/accounts/v1/me",
    "https://www.crunchyroll.com/playback/v3/*/web/*/play*",
  ] },
    ["requestHeaders", "extraHeaders"],
);

function isPlayerPageSender(sender) {
  try {
    const url = new URL(sender.url || "");
    return (LOCAL_ORIGINS.has(url.origin) && url.pathname === "/web/player.html") ||
      (url.origin === GITHUB_PAGES_ORIGIN && url.pathname === GITHUB_PAGES_PLAYER_PATH);
  } catch {
    return false;
  }
}

function isPopupSender(sender) {
  try {
    return sender.id === chrome.runtime.id && new URL(sender.url || "").pathname.endsWith("/popup.html");
  } catch {
    return false;
  }
}
void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});


function tokenExpiresAt(authorization) {
  try {
    const token = authorization.slice("Bearer ".length);
    const parts = token.split(".");
    if (parts.length !== 3) return 0;
    const payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const decoded = JSON.parse(atob(payload + "=".repeat((4 - payload.length % 4) % 4)));
    const expiry = Number(decoded.exp) * 1000;
    return Number.isFinite(expiry) && expiry > 0 && expiry < Date.now() + 30 * 24 * 60 * 60 * 1000
      ? expiry : 0;
  } catch { return 0; }
}

async function getCapturedAuth() {
  const { [STORAGE_KEY]: value } = await chrome.storage.session.get(STORAGE_KEY);
  if (!value || !validBearer(value.authorization) || !Number.isFinite(value.observedAt)) {
    return { error: "not_captured" };
  }
  const ageMs = Math.max(0, Date.now() - value.observedAt);
  const jwtExpiry = tokenExpiresAt(value.authorization);
  const usableUntil = jwtExpiry || value.observedAt + OPAQUE_TOKEN_MAX_AGE_MS;
  if (Date.now() >= usableUntil - TOKEN_EXPIRY_MARGIN_MS) return { error: "stale" };
  return {
    authorization: value.authorization,
    ageSeconds: Math.floor(ageMs / 1000),
    expiresInSeconds: Math.max(0, Math.floor((usableUntil - Date.now()) / 1000)),
    expirySource: jwtExpiry ? "jwt" : "opaque_fallback",
  };
}

async function refreshAuthFromOfficialSession() {
  if (authRefreshInFlight) return authRefreshInFlight;
  if (Date.now() - lastAuthRefreshFailureAt < AUTH_REFRESH_FAILURE_COOLDOWN_MS) {
    return { error: "auto_refresh_cooldown" };
  }
  authRefreshInFlight = (async () => {
    let tab = null;
    const startedAt = Date.now();
    try {
      tab = await chrome.tabs.create({ url: "https://www.crunchyroll.com/", active: false });
      while (Date.now() - startedAt < AUTH_REFRESH_TIMEOUT_MS) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        const { [STORAGE_KEY]: captured } = await chrome.storage.session.get(STORAGE_KEY);
        if (captured?.observedAt >= startedAt) {
          const fresh = await getCapturedAuth();
          if (!fresh.error) {
            lastRefreshMethod = "official_tab";
            return fresh;
          }
        }
      }
      lastAuthRefreshFailureAt = Date.now();
      return { error: "auto_refresh_failed" };
    } catch {
      lastAuthRefreshFailureAt = Date.now();
      return { error: "auto_refresh_failed" };
    } finally {
      if (tab?.id != null) await chrome.tabs.remove(tab.id).catch(() => {});
    }
  })();
  try { return await authRefreshInFlight; }
  finally { authRefreshInFlight = null; }
}

async function attemptAuthDirectly() {
  if (Date.now() < directRefreshRateLimitedUntil) {
    return { error: "direct_refresh_rate_limited" };
  }
  if (Date.now() - lastDirectRefreshFailureAt < DIRECT_REFRESH_FAILURE_COOLDOWN_MS) {
    return { error: "direct_refresh_cooldown" };
  }
  const { [AUTH_CLIENT_KEY]: client } = await chrome.storage.session.get(AUTH_CLIENT_KEY);
  if (typeof client !== "string" || !/^Basic [A-Za-z0-9+/=]{8,256}$/.test(client)) {
    return { error: "direct_refresh_unavailable" };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const body = new URLSearchParams({
      grant_type: "etp_rt_cookie",
      device_id: await authDeviceIdPromise,
      device_type: authDeviceType(),
    });
    const response = await fetch(TOKEN_URL, {
      method: "POST",
      headers: { Authorization: client, "Content-Type": "application/x-www-form-urlencoded" },
      body,
      credentials: "include",
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status === 429) {
      lastDirectRefreshFailureAt = Date.now();
      directRefreshRateLimitedUntil = Date.now() + DIRECT_REFRESH_FAILURE_COOLDOWN_MS;
      return { error: "direct_refresh_rate_limited" };
    }
    if (!response.ok) throw new Error("direct_refresh_rejected");
    const data = await response.json();
    const authorization = `Bearer ${data?.access_token || ""}`;
    if (!validBearer(authorization)) throw new Error("direct_refresh_missing_token");
    await chrome.storage.session.set({ [STORAGE_KEY]: { authorization, observedAt: Date.now() } });
    const auth = await getCapturedAuth();
    if (auth.error) throw new Error("direct_refresh_stale_token");
    lastRefreshMethod = "direct";
    return auth;
  } catch {
    lastDirectRefreshFailureAt = Date.now();
    return { error: "direct_refresh_failed" };
  } finally { clearTimeout(timeout); }
}

async function refreshAuthDirectly() {
  if (directRefreshInFlight) return directRefreshInFlight;
  directRefreshInFlight = attemptAuthDirectly();
  try { return await directRefreshInFlight; }
  finally { directRefreshInFlight = null; }
}

async function getCurrentAuth(autoRefresh = true) {
  const cached = await getCapturedAuth();
  if (!cached.error || !autoRefresh) return cached;
  const direct = await refreshAuthDirectly();
  if (!direct.error || direct.error === "direct_refresh_rate_limited") return direct;
  return refreshAuthFromOfficialSession();
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToBytes(value) {
  if (typeof value !== "string" || value.length > 2_800_000) throw new Error("invalid_body");
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sanitizeRoomCode(value) {
  const roomCode = String(value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return /^[A-Z0-9]{6}$/.test(roomCode) ? roomCode : "";
}

function validSessionKey(value) {
  return typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
}

function roomSessionStorageKey(roomCode) {
  return `${ROOM_SESSION_PREFIX}${roomCode}`;
}

function subtitleTimestampToVtt(value) {
  const match = String(value || "").trim().match(/^(\d+):(\d{2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (!match) return "";
  const hour = String(Number(match[1])).padStart(2, "0");
  const minute = String(Number(match[2])).padStart(2, "0");
  const second = String(Number(match[3])).padStart(2, "0");
  const milli = ((match[4] || "0") + "00").slice(0, 3);
  return `${hour}:${minute}:${second}.${milli}`;
}

function splitAssDialogueColumns(line, count) {
  const parts = [];
  let start = 0;
  for (let i = 0; i < count - 1; i++) {
    const comma = line.indexOf(",", start);
    if (comma < 0) {
      parts.push(line.slice(start));
      start = line.length;
      break;
    }
    parts.push(line.slice(start, comma));
    start = comma + 1;
  }
  parts.push(line.slice(start));
  while (parts.length < count) parts.push("");
  return parts;
}

function normalizeWebVtt(text) {
  const normalized = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "WEBVTT\n";
  if (/^WEBVTT\b/i.test(normalized)) return `${normalized}\n`;
  return `WEBVTT\n\n${normalized}\n`;
}

function subtitleSrtToVtt(text) {
  const normalized = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "WEBVTT\n";

  const cues = [];
  for (const chunk of normalized.split(/\n{2,}/)) {
    const rows = chunk.split("\n").map((row) => row.trimEnd()).filter(Boolean);
    if (rows.length < 2) continue;
    const timeLineIndex = rows[0].includes("-->") ? 0 : 1;
    const timeline = rows[timeLineIndex];
    if (!timeline || !timeline.includes("-->")) continue;
    const [startRaw, endRaw] = timeline.split("-->").map((part) => part.trim());
    const start = subtitleTimestampToVtt(startRaw);
    const end = subtitleTimestampToVtt(endRaw);
    if (!start || !end) continue;
    const cueText = rows.slice(timeLineIndex + 1).join("\n").trim();
    cues.push(`${start} --> ${end}\n${cueText}`);
  }

  return cues.length ? `WEBVTT\n\n${cues.join("\n\n")}\n` : "WEBVTT\n";
}

function subtitleAssToVtt(text) {
  const normalized = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  let inEvents = false;
  let formatColumns = [];
  let startIdx = 1;
  let endIdx = 2;
  let textIdx = 9;
  const cues = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^\[events\]/i.test(line)) {
      inEvents = true;
      continue;
    }
    if (!inEvents) continue;
    if (/^\[.+\]/.test(line) && !/^\[events\]/i.test(line)) break;
    if (/^format\s*:/i.test(line)) {
      formatColumns = line.split(":").slice(1).join(":")
        .split(",").map((item) => item.trim().toLowerCase());
      startIdx = Math.max(0, formatColumns.indexOf("start"));
      endIdx = Math.max(0, formatColumns.indexOf("end"));
      textIdx = Math.max(0, formatColumns.indexOf("text"));
      continue;
    }
    if (!/^dialogue\s*:/i.test(line)) continue;
    const payload = line.split(":").slice(1).join(":").trim();
    const count = formatColumns.length > 0 ? formatColumns.length : 10;
    const columns = splitAssDialogueColumns(payload, count);
    const start = subtitleTimestampToVtt(columns[startIdx] || "");
    const end = subtitleTimestampToVtt(columns[endIdx] || "");
    if (!start || !end) continue;
    const cueText = String(columns[textIdx] || "")
      .replace(/\{\\[^}]*\}/g, "")
      .replace(/\\N/g, "\n")
      .trim();
    cues.push(`${start} --> ${end}\n${cueText}`);
  }

  return cues.length ? `WEBVTT\n\n${cues.join("\n\n")}\n` : "WEBVTT\n";
}

function subtitleBytesToVtt(bytes, format, contentType) {
  const sourceFormat = String(format || "").toLowerCase();
  const type = String(contentType || "").toLowerCase();
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);

  if (sourceFormat === "vtt" || type.includes("text/vtt") || /^\uFEFF?WEBVTT\b/i.test(text)) {
    return { ok: true, sourceFormat: sourceFormat || "vtt", vtt: normalizeWebVtt(text) };
  }
  if (sourceFormat === "ass" || sourceFormat === "ssa") {
    return { ok: true, sourceFormat: sourceFormat || "ass", vtt: subtitleAssToVtt(text) };
  }
  if (sourceFormat === "srt" || sourceFormat === "txt" || type.startsWith("text/")) {
    return { ok: true, sourceFormat: sourceFormat || "srt", vtt: subtitleSrtToVtt(text) };
  }
  return { ok: false, reason: "subtitle_format_not_supported" };
}

function allowedEpisode(value) {
  return typeof value === "string" && /^[A-Z0-9-]{8,40}$/i.test(value);
}

function manifestAllowedHosts(bytes, fallbackUrl) {
  const allowed = new Set();
  try {
    const fallbackHost = new URL(fallbackUrl).hostname;
    if (fallbackHost === "www.crunchyroll.com" || fallbackHost.endsWith(".crunchyrollcdn.com")) {
      allowed.add(fallbackHost);
    }
  } catch {}
  const text = new TextDecoder().decode(bytes);
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>]+/gi)) {
    try {
      const host = new URL(match[0]).hostname.toLowerCase();
      if (host === "www.crunchyroll.com" || host.endsWith(".crunchyrollcdn.com")) allowed.add(host);
    } catch {}
  }
  return [...allowed];
}

function findVideoToken(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 8) return "";
  for (const key of ["video_token", "videoToken", "token"]) {
    if (typeof value[key] === "string" && value[key].length > 8) return value[key];
  }
  for (const child of Object.values(value)) {
    const found = findVideoToken(child, depth + 1);
    if (found) return found;
  }
  return "";
}

function findPlaybackToken(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 8) return "";
  for (const key of ["playback_token", "playbackToken", "token"]) {
    if (typeof value[key] === "string" && value[key].length > 8) return value[key];
  }
  for (const [key, child] of Object.entries(value)) {
    if (["video_token", "videoToken", "authorization", "access_token"].includes(key.toLowerCase())) continue;
    const found = findPlaybackToken(child, depth + 1);
    if (found) return found;
  }
  return "";
}

function withoutTokens(value, depth = 0) {
  if (Array.isArray(value)) return value.map((child) => withoutTokens(child, depth + 1));
  if (!value || typeof value !== "object" || depth > 12) return value;
  const clean = {};
  for (const [key, child] of Object.entries(value)) {
    if (/^(?:video_?token|token|authorization|access_?token)$/i.test(key)) continue;
    clean[key] = withoutTokens(child, depth + 1);
  }
  return clean;
}

function normalizeVersions(data, currentId) {
  const versions = Array.isArray(data?.versions) ? data.versions : [];
  const result = [];
  for (const item of versions) {
    if (!item || typeof item !== "object") continue;
    const id = String(item.guid || item.id || "");
    if (!allowedEpisode(id)) continue;
    result.push({
      id,
      audioLocale: String(item.audio_locale || item.audioLocale || item.locale || "und"),
      original: item.original === true,
      roles: Array.isArray(item.roles) ? item.roles.filter((x) => typeof x === "string").slice(0, 4) : [],
    });
  }
  if (!result.some((item) => item.id === currentId)) {
    result.unshift({
      id: currentId,
      audioLocale: String(data?.audio_locale || data?.audioLocale || "und"),
      original: data?.audio_role === "main" || data?.audioRole === "main",
      roles: [],
    });
  }
  return [...new Map(result.map((item) => [item.id, item])).values()];
}

function allowedSubtitleUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    return url.protocol === "https:" && (
      host === "v.vrv.co" || host.endsWith(".vrv.co") ||
      host === "static.crunchyroll.com" || host.endsWith(".crunchyroll.com") ||
      host.endsWith(".crunchyrollcdn.com")
    );
  } catch {
    return false;
  }
}

function extractSubtitleTracks(data) {
  const tracks = [];
  const readGroup = (raw, isCaption) => {
    const entries = Array.isArray(raw)
      ? raw.map((item, index) => [String(index), item])
      : raw && typeof raw === "object" ? Object.entries(raw) : [];
    for (const [key, item] of entries) {
      if (!item || typeof item !== "object" || !allowedSubtitleUrl(item.url)) continue;
      const url = new URL(item.url);
      const ext = url.pathname.toLowerCase().match(/\.(ass|ssa|vtt|srt|txt)$/)?.[1] || "";
      const rawFormat = String(item.format || item.mime_type || item.mimeType || "").toLowerCase();
      const format = rawFormat.includes("ass") || ext === "ass" || ext === "ssa"
        ? "ass"
        : rawFormat.includes("vtt") || ext === "vtt" ? "vtt"
        : ext === "srt" ? "srt" : "unknown";
      const language = String(item.language || item.locale || key || "und");
      const locale = String(item.locale || item.lang || key || language);
      tracks.push({
        url: item.url,
        language,
        locale,
        format,
        caption: isCaption || item.closed_caption === true || item.closedCaption === true,
        forced: item.forced === true,
      });
    }
  };
  readGroup(data?.subtitles, false);
  readGroup(data?.captions, true);
  const seen = new Set();
  return tracks.filter((item) => {
    const key = item.locale + "|" + item.url;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 80);
}

async function requestPlaybackData(episodeId, locale, authorization) {
  const url = "https://www.crunchyroll.com/playback/v3/" +
    encodeURIComponent(episodeId) + "/web/firefox/play?locale=" + encodeURIComponent(locale);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: authorization, Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    let data = null;
    try { data = await response.json(); }
    catch (error) {
      if (controller.signal.aborted) throw new Error("playback_request_timeout");
    }
    return {
      ok: response.ok && data && typeof data === "object",
      status: response.status,
      data,
      upstreamCode: response.headers.get("x-cr-error-code") || "",
      upstreamMessage: typeof data?.reason === "string" ? data.reason.slice(0, 160) : "",
      retryAfter: response.headers.get("retry-after") || "",
    };
  } catch (error) {
    if (controller.signal.aborted) throw new Error("playback_request_timeout");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function catalogRequest(path, params, authorization) {
  const url = new URL(`https://www.crunchyroll.com${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  const response = await fetch(url, {
    method: "GET",
    headers: { Authorization: authorization, Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
  });
  let data = null;
  try { data = await response.json(); } catch {}
  const retryAfter = response.headers.get("retry-after") || "";
  const upstreamCode = response.headers.get("x-cr-error-code") || "";
  const cooldownSeconds = await recordRateLimit(response.status, upstreamCode, retryAfter);
  return {
    response,
    data,
    retryAfter: retryAfter || (cooldownSeconds ? String(cooldownSeconds) : ""),
    upstreamCode,
  };
}

async function getCmsCatalogAuth(authorization) {
  if (cmsCatalogAuth && cmsCatalogAuth.expiresAt > Date.now()) return cmsCatalogAuth;
  const { response, data } = await catalogRequest("/index/v2", {}, authorization);
  if (!response.ok) throw new Error(`catalog_index_http_${response.status}`);
  const cms = data?.cms_web || data?.cms || {};
  if (![cms.policy, cms.signature, cms.key_pair_id].every((value) => typeof value === "string" && value)) {
    throw new Error("catalog_cms_signing_missing");
  }
  cmsCatalogAuth = { policy: cms.policy, signature: cms.signature, keyPairId: cms.key_pair_id, expiresAt: Date.now() + 10 * 60 * 1000 };
  return cmsCatalogAuth;
}

function catalogLocale(value) {
  return ["es-ES", "es-419", "en-US", "ja-JP"].includes(value) ? value : "es-419";
}

function catalogItems(data) {
  return Array.isArray(data?.data) ? data.data : [];
}

function catalogCacheKey(kind, value, locale) {
  return CATALOG_CACHE_PREFIX + [kind, locale, String(value).trim().toLowerCase()].map(encodeURIComponent).join(":");
}

async function getCatalogCache(key, ttlMs) {
  const storage = chrome.storage.local || chrome.storage.session;
  const cached = (await storage.get(key))[key];
  if (!cached || !Number.isFinite(cached.createdAt) || cached.value == null) return { fresh: null, stale: null };
  return {
    fresh: Date.now() - cached.createdAt < ttlMs ? cached.value : null,
    stale: Date.now() - cached.createdAt < CATALOG_MAX_STALE_MS ? cached.value : null,
  };
}

async function setCatalogCache(key, value) {
  const storage = chrome.storage.local || chrome.storage.session;
  await storage.set({ [key]: { value, createdAt: Date.now() } });
  if (!chrome.storage.local) return;
  const all = await chrome.storage.local.get(null);
  const entries = Object.entries(all)
    .filter(([cacheKey, cached]) => cacheKey.startsWith(CATALOG_CACHE_PREFIX) && Number.isFinite(cached?.createdAt))
    .sort((a, b) => b[1].createdAt - a[1].createdAt);
  const expiredOrExcess = entries.slice(CATALOG_CACHE_MAX_ENTRIES);
  if (expiredOrExcess.length) await chrome.storage.local.remove(expiredOrExcess.map(([cacheKey]) => cacheKey));
}

function cachedCatalogRequest(key, ttlMs, load) {
  if (catalogRequestsInFlight.has(key)) return catalogRequestsInFlight.get(key);
  const request = catalogRequestQueue.then(async () => {
    const cached = await getCatalogCache(key, ttlMs);
    if (cached.fresh) return cached.fresh;
    const cooldown = await activeRequestCooldown();
    if (cooldown) return cached.stale || cooldown;
    let result;
    try { result = await load(); }
    catch (error) {
      if (cached.stale) return cached.stale;
      throw error;
    }
    if (result?.ok) await setCatalogCache(key, result);
    return result?.ok ? result : (cached.stale || result);
  });
  catalogRequestQueue = request.then(() => undefined, () => undefined);
  catalogRequestsInFlight.set(key, request);
  request.finally(() => {
    if (catalogRequestsInFlight.get(key) === request) catalogRequestsInFlight.delete(key);
  }).catch(() => {});
  return request;
}

async function searchCatalog(message) {
  const query = typeof message.query === "string" ? message.query.trim().slice(0, 80) : "";
  if (query.length < 3) return { ok: true, items: [] };
  const locale = catalogLocale(message.locale);
  const cacheKey = catalogCacheKey("search", query, locale);
  return cachedCatalogRequest(cacheKey, CATALOG_SEARCH_TTL_MS, async () => {
    const auth = await getCurrentAuth();
    if (auth.error) return { ok: false, reason: auth.error };
    const { response, data, retryAfter, upstreamCode } = await catalogRequest("/content/v2/discover/search", {
      q: query, n: 12, type: "series", locale,
    }, auth.authorization);
    if (!response.ok) return { ok: false, status: response.status, upstreamCode, retryAfter, reason: "catalog_search_rejected" };
    const items = (Array.isArray(data?.data) ? data.data.flatMap((group) => Array.isArray(group?.items) ? group.items : []) : [])
      .filter((item) => item && typeof item === "object" && typeof item.id === "string")
      .slice(0, 12)
      .map((item) => ({ id: item.id, title: String(item.title || item.series_title || "Título sin nombre").slice(0, 180), description: String(item.description || "").slice(0, 320), image: String(item.images?.poster_tall?.[0]?.[0]?.source || "").slice(0, 1000), seasonCount: Number(item.series_metadata?.season_count) || 0 }));
    return { ok: true, items };
  });
}

async function getCatalogSeasons(message) {
  if (typeof message.seriesId !== "string" || !/^[A-Z0-9-]{8,40}$/i.test(message.seriesId)) return { ok: false, reason: "invalid_series_id" };
  const locale = catalogLocale(message.locale);
  const cacheKey = catalogCacheKey("seasons", message.seriesId, locale);
  return cachedCatalogRequest(cacheKey, CATALOG_SEASONS_TTL_MS, async () => {
    const auth = await getCurrentAuth();
    if (auth.error) return { ok: false, reason: auth.error };
    const cms = await getCmsCatalogAuth(auth.authorization);
    const path = `/content/v2/cms/series/${encodeURIComponent(message.seriesId)}/seasons`;
    const { response, data, retryAfter, upstreamCode } = await catalogRequest(path, { locale, Policy: cms.policy, Signature: cms.signature, "Key-Pair-Id": cms.keyPairId }, auth.authorization);
    if (!response.ok) return { ok: false, status: response.status, upstreamCode, retryAfter, reason: "catalog_seasons_rejected" };
    return { ok: true, items: catalogItems(data).filter((item) => item && typeof item.id === "string").slice(0, 80).map((item) => ({ id: item.id, title: String(item.title || item.season_title || "Temporada").slice(0, 180), number: Number(item.season_number) || 0 })) };
  });
}

async function getCatalogEpisodes(message) {
  if (typeof message.seasonId !== "string" || !/^[A-Z0-9-]{8,40}$/i.test(message.seasonId)) return { ok: false, reason: "invalid_season_id" };
  const locale = catalogLocale(message.locale);
  const cacheKey = catalogCacheKey("episodes", message.seasonId, locale);
  return cachedCatalogRequest(cacheKey, CATALOG_EPISODES_TTL_MS, async () => {
    const auth = await getCurrentAuth();
    if (auth.error) return { ok: false, reason: auth.error };
    const cms = await getCmsCatalogAuth(auth.authorization);
    const path = `/content/v2/cms/seasons/${encodeURIComponent(message.seasonId)}/episodes`;
    const { response, data, retryAfter, upstreamCode } = await catalogRequest(path, { locale, Policy: cms.policy, Signature: cms.signature, "Key-Pair-Id": cms.keyPairId }, auth.authorization);
    if (!response.ok) return { ok: false, status: response.status, upstreamCode, retryAfter, reason: "catalog_episodes_rejected" };
    return { ok: true, items: catalogItems(data).filter((item) => item && typeof item.id === "string").slice(0, 200).map((item) => ({ id: item.id, title: String(item.title || item.episode_title || "Episodio").slice(0, 180), number: Number(item.episode_number) || 0, duration: Number(item.duration_ms) || 0, episode: Number(item.episode_number) || 0, seasonTitle: String(item.season_title || "").slice(0, 180) })) };
  });
}

function withProgressSyncLock(action) {
  const task = progressSyncQueue.then(action, action);
  progressSyncQueue = task.catch(() => undefined);
  return task;
}

async function getProgressAccountId(authorization) {
  const { [PROGRESS_ACCOUNT_KEY]: cachedId, [PROGRESS_ACCOUNT_RETRY_KEY]: retryAt } =
    await chrome.storage.session.get([PROGRESS_ACCOUNT_KEY, PROGRESS_ACCOUNT_RETRY_KEY]);
  if (typeof cachedId === "string" && /^[A-Z0-9-]{8,64}$/i.test(cachedId)) return cachedId;
  if (Number.isFinite(retryAt) && retryAt > Date.now()) return "";
  try {
    const token = authorization.slice("Bearer ".length).split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(token + "=".repeat((4 - token.length % 4) % 4)));
    const tokenAccountId = payload?.account_id || payload?.external_id || "";
    if (/^[A-Z0-9-]{8,64}$/i.test(tokenAccountId)) {
      await chrome.storage.session.set({ [PROGRESS_ACCOUNT_KEY]: tokenAccountId });
      return tokenAccountId;
    }
  } catch {}
  if (await activeRequestCooldown()) return "";

  const response = await fetch("https://www.crunchyroll.com/accounts/v1/me", {
    headers: { Authorization: authorization, Accept: "application/json" },
    credentials: "omit",
    cache: "no-store",
  });
  const limited = await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", response.headers.get("retry-after") || "");
  if (!response.ok) {
    if (!limited) await chrome.storage.session.set({ [PROGRESS_ACCOUNT_RETRY_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS });
    return "";
  }
  const data = await response.json().catch(() => null);
  const accountId = data?.account_id || data?.external_id || "";
  if (!/^[A-Z0-9-]{8,64}$/i.test(accountId)) {
    await chrome.storage.session.set({ [PROGRESS_ACCOUNT_RETRY_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS });
    return "";
  }
  await chrome.storage.session.set({ [PROGRESS_ACCOUNT_KEY]: accountId });
  return accountId;
}

async function flushQueuedProgress() {
  if (progressSyncInFlight) return progressSyncInFlight;
  progressSyncInFlight = withProgressSyncLock(async () => {
    const cooldown = await activeRequestCooldown();
    if (cooldown) return { ...cooldown, queued: true };

    const now = Date.now();
    const { [PROGRESS_NEXT_SYNC_KEY]: nextSyncAt } = await chrome.storage.local.get(PROGRESS_NEXT_SYNC_KEY);
    const values = await chrome.storage.session.get([PROGRESS_PENDING_KEY, PROGRESS_COMPLETIONS_KEY]);
    const rawPending = values[PROGRESS_PENDING_KEY] && typeof values[PROGRESS_PENDING_KEY] === "object"
      ? values[PROGRESS_PENDING_KEY] : {};
    const pending = Object.fromEntries(Object.entries(rawPending).filter(([id, entry]) =>
      allowedEpisode(id) && Number.isFinite(entry?.playhead) && entry.playhead >= 1 && entry.playhead <= 43200 &&
      typeof entry.date_watched === "string" && Number.isFinite(Date.parse(entry.date_watched))));
    const completions = Array.isArray(values[PROGRESS_COMPLETIONS_KEY])
      ? values[PROGRESS_COMPLETIONS_KEY].filter((id) => /^[A-Z0-9-]{8,40}$/i.test(id)) : [];
    const minInterval = completions.length ? MIN_COMPLETION_SYNC_INTERVAL_MS : MIN_PROGRESS_SYNC_INTERVAL_MS;
    const allowedAt = Number.isFinite(nextSyncAt) ? Math.max(nextSyncAt - MIN_PROGRESS_SYNC_INTERVAL_MS + minInterval, now) : now;
    if (Number.isFinite(nextSyncAt) && allowedAt > now) {
      return { ok: true, queued: true, retryAfter: String(Math.ceil((allowedAt - now) / 1000)) };
    }
    if (!completions.length && !Object.keys(pending).length) return { ok: true, queued: false };

    const auth = await getCurrentAuth();
    if (auth.error) {
      await chrome.storage.local.set({ [PROGRESS_NEXT_SYNC_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS + MIN_PROGRESS_SYNC_INTERVAL_MS - MIN_COMPLETION_SYNC_INTERVAL_MS });
      return { ok: false, queued: true, reason: auth.error };
    }
    const accountId = await getProgressAccountId(auth.authorization);
    if (!accountId) {
      const stillCooling = await activeRequestCooldown();
      if (stillCooling) return { ...stillCooling, queued: true };
      await chrome.storage.local.set({ [PROGRESS_NEXT_SYNC_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS + MIN_PROGRESS_SYNC_INTERVAL_MS - MIN_COMPLETION_SYNC_INTERVAL_MS });
      return { ok: false, queued: true, reason: "progress_account_unavailable" };
    }
    const cooldownBeforeSave = await activeRequestCooldown();
    if (cooldownBeforeSave) return { ...cooldownBeforeSave, queued: true };

    const completedBatch = completions.length > 0;
    const sentCompletions = completedBatch ? completions : [];
    const sentPlayheads = completedBatch ? {} : pending;
    await chrome.storage.local.set({ [PROGRESS_NEXT_SYNC_KEY]: now + MIN_PROGRESS_SYNC_INTERVAL_MS });
    let response;
    try {
      response = completedBatch
      ? await fetch(`https://www.crunchyroll.com/content/v2/discover/${encodeURIComponent(accountId)}/mark_as_watched/${sentCompletions.map(encodeURIComponent).join(",")}`, {
          method: "POST",
          headers: { Authorization: auth.authorization, Accept: "*/*" },
          credentials: "omit",
          cache: "no-store",
        })
        : await fetch(`https://www.crunchyroll.com/content/v2/${encodeURIComponent(accountId)}/playheads/batch`, {
          method: "POST",
          headers: { Authorization: auth.authorization, Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ batch: sentPlayheads }),
          credentials: "omit",
          cache: "no-store",
        });
    } catch {
      await chrome.storage.local.set({ [PROGRESS_NEXT_SYNC_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS + MIN_PROGRESS_SYNC_INTERVAL_MS - MIN_COMPLETION_SYNC_INTERVAL_MS });
      return { ok: false, queued: true, reason: "progress_network_failed" };
    }

    const rateLimitSeconds = await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", response.headers.get("retry-after") || "");
    if (!response.ok) {
      if (!rateLimitSeconds) await chrome.storage.local.set({ [PROGRESS_NEXT_SYNC_KEY]: Date.now() + PROGRESS_FAILURE_BACKOFF_MS + MIN_PROGRESS_SYNC_INTERVAL_MS - MIN_COMPLETION_SYNC_INTERVAL_MS });
      return {
        ok: false,
        queued: true,
        status: response.status,
        reason: completedBatch ? "progress_completion_rejected" : "progress_save_rejected",
        retryAfter: response.headers.get("retry-after") || (rateLimitSeconds ? String(rateLimitSeconds) : ""),
      };
    }

    if (completedBatch) {
      const current = await chrome.storage.session.get([PROGRESS_COMPLETIONS_KEY, PROGRESS_PENDING_KEY]);
      const remainingCompletions = (current[PROGRESS_COMPLETIONS_KEY] || []).filter((id) => !sentCompletions.includes(id));
      const remainingPending = current[PROGRESS_PENDING_KEY] && typeof current[PROGRESS_PENDING_KEY] === "object"
        ? { ...current[PROGRESS_PENDING_KEY] } : {};
      for (const id of sentCompletions) delete remainingPending[id];
      await chrome.storage.session.set({
        [PROGRESS_COMPLETIONS_KEY]: remainingCompletions,
        [PROGRESS_PENDING_KEY]: remainingPending,
      });
    } else {
      const current = await chrome.storage.session.get(PROGRESS_PENDING_KEY);
      const remaining = current[PROGRESS_PENDING_KEY] && typeof current[PROGRESS_PENDING_KEY] === "object"
        ? { ...current[PROGRESS_PENDING_KEY] } : {};
      for (const [id, entry] of Object.entries(sentPlayheads)) {
        if (remaining[id]?.date_watched === entry.date_watched) delete remaining[id];
      }
      await chrome.storage.session.set({ [PROGRESS_PENDING_KEY]: remaining });
    }
    return { ok: true, queued: false, completed: completedBatch };
  }).finally(() => { progressSyncInFlight = null; });
  return progressSyncInFlight;
}

async function savePlaybackProgress(message) {
  const episodeId = message?.episodeId;
  const playhead = Number(message?.playhead);
  if (!allowedEpisode(episodeId) || !Number.isFinite(playhead) || playhead < 1 || playhead > 43200) {
    return { ok: false, reason: "invalid_progress" };
  }
  await withProgressSyncLock(async () => {
    const values = await chrome.storage.session.get(PROGRESS_PENDING_KEY);
    const pending = values[PROGRESS_PENDING_KEY] && typeof values[PROGRESS_PENDING_KEY] === "object"
      ? { ...values[PROGRESS_PENDING_KEY] } : {};
    pending[episodeId] = { playhead: Math.floor(playhead), date_watched: new Date().toISOString() };
    const recent = Object.entries(pending).sort((a, b) => Date.parse(b[1]?.date_watched || 0) - Date.parse(a[1]?.date_watched || 0));
    for (const [oldestId] of recent.slice(100)) delete pending[oldestId];
    await chrome.storage.session.set({ [PROGRESS_PENDING_KEY]: pending });
  });
  return flushQueuedProgress();
}

async function completePlaybackProgress(message) {
  const episodeId = message?.episodeId;
  if (!allowedEpisode(episodeId)) return { ok: false, reason: "invalid_progress" };
  await withProgressSyncLock(async () => {
    const values = await chrome.storage.session.get([PROGRESS_PENDING_KEY, PROGRESS_COMPLETIONS_KEY]);
    const pending = values[PROGRESS_PENDING_KEY] && typeof values[PROGRESS_PENDING_KEY] === "object"
      ? { ...values[PROGRESS_PENDING_KEY] } : {};
    delete pending[episodeId];
    const completions = Array.isArray(values[PROGRESS_COMPLETIONS_KEY]) ? values[PROGRESS_COMPLETIONS_KEY] : [];
    if (!completions.includes(episodeId)) completions.push(episodeId);
    await chrome.storage.session.set({
      [PROGRESS_PENDING_KEY]: pending,
      [PROGRESS_COMPLETIONS_KEY]: completions.slice(-100),
    });
  });
  return flushQueuedProgress();
}


function retryDelayMs(retryAfter) {
  const numeric = Number(retryAfter);
  if (Number.isFinite(numeric) && numeric > 0) return Math.min(numeric * 1000, 24 * 60 * 60 * 1000);
  const date = Date.parse(retryAfter || "");
  if (Number.isFinite(date) && date > Date.now()) return Math.min(date - Date.now(), 24 * 60 * 60 * 1000);
  return 15 * 60 * 1000;
}

async function setPlaybackCooldown(retryAfter) {
  const storage = chrome.storage.local || chrome.storage.session;
  const { [COOLDOWN_KEY]: previousUntil } = await storage.get(COOLDOWN_KEY);
  const until = Math.max(Date.now() + retryDelayMs(retryAfter), Number.isFinite(previousUntil) ? previousUntil : 0);
  await storage.set({ [COOLDOWN_KEY]: until });
  return Math.ceil((until - Date.now()) / 1000);
}

async function recordRateLimit(status, upstreamCode, retryAfter) {
  if (status !== 429 && upstreamCode !== "4294") return 0;
  return setPlaybackCooldown(retryAfter);
}

async function activeRequestCooldown() {
  const storage = chrome.storage.local || chrome.storage.session;
  const { [COOLDOWN_KEY]: storedCooldown } = await storage.get(COOLDOWN_KEY);
  const { [COOLDOWN_KEY]: sessionCooldown } = chrome.storage.session === storage
    ? { [COOLDOWN_KEY]: storedCooldown }
    : await chrome.storage.session.get(COOLDOWN_KEY);
  const cooldownUntil = Math.max(
    Number.isFinite(storedCooldown) ? storedCooldown : 0,
    Number.isFinite(sessionCooldown) ? sessionCooldown : 0,
  );
  if (cooldownUntil > (Number.isFinite(storedCooldown) ? storedCooldown : 0) && chrome.storage.local) {
    await chrome.storage.local.set({ [COOLDOWN_KEY]: cooldownUntil });
  }
  if (!Number.isFinite(cooldownUntil) || cooldownUntil <= Date.now()) return null;
  return {
    ok: false,
    status: 429,
    upstreamCode: "4294",
    upstreamMessage: "solicitud detenida localmente para respetar el límite",
    retryAfter: String(Math.ceil((cooldownUntil - Date.now()) / 1000)),
    localCooldown: true,
    reason: "rate_limit_cooldown",
  };
}

async function invalidatePlayback(episodeId, token, authorization, usesStreamLimits) {
  if (!usesStreamLimits) return true;
  if (!token) return false;
  if (await activeRequestCooldown()) return false;
  const url = "https://www.crunchyroll.com/playback/v1/token/" +
    encodeURIComponent(episodeId) + "/" + encodeURIComponent(token);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4_000);
  try {
    const response = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: authorization, Accept: "*/*" },
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    });
    await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", response.headers.get("retry-after") || "");
    return response.ok || response.status === 404;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchPlayback(message) {
  if (!allowedEpisode(message.episodeId)) throw new Error("invalid_episode_id");
  const locale = ["es-ES", "es-419", "en-US", "ja-JP"].includes(message.locale) ? message.locale : "es-ES";
  const cooldown = await activeRequestCooldown();
  if (cooldown) return cooldown;
  let auth = await getCurrentAuth();
  if (auth.error) return { ok: false, reason: auth.error };

  let previous = null;
  if (message.replaceSessionKey) {
    if (typeof message.replaceSessionKey !== "string" || !/^[0-9a-f-]{36}$/i.test(message.replaceSessionKey)) {
      return { ok: false, reason: "invalid_replacement_session" };
    }
    const key = PLAYBACK_PREFIX + message.replaceSessionKey;
    previous = (await chrome.storage.session.get(key))[key];
    if (previous) {
      if (!allowedEpisode(previous.episodeId)) return { ok: false, reason: "invalid_previous_playback" };
      const released = await invalidatePlayback(previous.episodeId, previous.playbackToken, auth.authorization, previous.usesStreamLimits);
      if (!released) return { ok: false, reason: "previous_playback_release_failed" };
      await chrome.storage.session.remove(key);
    }
  }

  let initial = await requestPlaybackData(message.episodeId, locale, auth.authorization);
  if (initial.status === 401 && initial.upstreamCode === "4012") {
    await chrome.storage.session.remove(STORAGE_KEY);
    auth = await getCurrentAuth();
    if (auth.error) return { ok: false, status: 401, reason: auth.error };
    initial = await requestPlaybackData(message.episodeId, locale, auth.authorization);
  }
  if (!initial.ok) {
    const limited = initial.status === 429 || initial.upstreamCode === "4294";
    const cooldownSeconds = limited ? await setPlaybackCooldown(initial.retryAfter) : 0;
    return {
      ok: false,
      status: initial.status,
      upstreamCode: initial.upstreamCode,
      upstreamMessage: initial.upstreamMessage,
      retryAfter: initial.retryAfter || (limited ? String(cooldownSeconds) : ""),
      reason: "playback_rejected",
    };
  }
  const versions = normalizeVersions(initial.data, message.episodeId);
  const subtitleTracks = extractSubtitleTracks(initial.data);
  const data = initial.data;
  const playbackStatus = initial.status;
  const videoToken = findVideoToken(data);
  const playbackToken = findPlaybackToken(data);
  if (!videoToken) return { ok: false, status: initial.status, reason: "video_token_not_found" };
  if (data?.session?.usesStreamLimits === true && !playbackToken) {
    return { ok: false, status: initial.status, reason: "stream_limited_playback_token_not_found" };
  }
  const sessionKey = crypto.randomUUID();
  await chrome.storage.session.set({
    [PLAYBACK_PREFIX + sessionKey]: {
      videoToken,
      playbackToken,
      usesStreamLimits: data?.session?.usesStreamLimits === true,
      episodeId: message.episodeId,
      createdAt: Date.now(),
      allowedHosts: [],
      versions,
      subtitleTracks,
      playbackData: sanitizeRoomCode(message.roomCode) ? withoutTokens(data) : null,
      playbackLocale: locale,
      playbackStatus,
      playbackReuseUntil: sanitizeRoomCode(message.roomCode) ? Date.now() + ROOM_SESSION_REUSE_TTL_MS : 0,
    },
  });
  return {
    ok: true,
    status: playbackStatus,
    data: withoutTokens(data),
    sessionKey,
    versions,
    subtitles: subtitleTracks.map((item, index) => ({
      index,
      language: item.language,
      locale: item.locale,
      format: item.format,
      caption: item.caption,
      forced: item.forced,
    })),
    ageSeconds: auth.ageSeconds,
    refreshMethod: lastRefreshMethod,
    episodeId: message.episodeId,
  };
}

async function fetchLicense(message) {
  if (typeof message.sessionKey !== "string" || !/^[0-9a-f-]{36}$/i.test(message.sessionKey)) {
    throw new Error("invalid_license_session");
  }
  const challenge = base64ToBytes(message.challengeBase64);
  const auth = await getCurrentAuth();
  if (auth.error) return { ok: false, reason: auth.error };
  const storageKey = `${PLAYBACK_PREFIX}${message.sessionKey}`;
  const playback = (await chrome.storage.session.get(storageKey))[storageKey];
  if (!playback || !allowedEpisode(playback.episodeId) || typeof playback.videoToken !== "string" ||
      Date.now() - playback.createdAt > MAX_PLAYBACK_SESSION_MS) {
    await chrome.storage.session.remove(storageKey);
    return { ok: false, reason: "playback_session_expired" };
  }
  const cooldown = await activeRequestCooldown();
  if (cooldown) return cooldown;

  const response = await fetch(LICENSE_URL, {
    method: "POST",
    headers: {
      Authorization: auth.authorization,
      "Content-Type": "application/octet-stream",
      Accept: "application/json, application/octet-stream",
      "x-cr-content-id": playback.episodeId,
      "x-cr-video-token": playback.videoToken,
    },
    body: challenge,
    credentials: "omit",
    cache: "no-store",
  });
  const retryAfter = response.headers.get("retry-after") || "";
  const rateLimitSeconds = await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", retryAfter);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") || "application/octet-stream";
  let licenseFormat = "binary";
  let licenseBytes = bytes;
  if (response.ok) {
    let wrapper = null;
    try { wrapper = JSON.parse(new TextDecoder().decode(bytes)); } catch {}
    if (wrapper && typeof wrapper === "object") {
      const encoded = typeof wrapper.license === "string"
        ? wrapper.license
        : typeof wrapper.rawLicenseBase64 === "string" ? wrapper.rawLicenseBase64 : "";
      if (encoded) {
        try {
          licenseBytes = base64ToBytes(encoded);
          licenseFormat = "json_wrapped_base64";
        } catch {
          return { ok: false, status: response.status, contentType, reason: "license_base64_invalid" };
        }
      } else if (/(?:application|text)\/[^;]*json/i.test(contentType)) {
        return {
          ok: false,
          status: response.status,
          contentType,
          reason: "license_json_missing_binary_field",
          upstreamCode: response.headers.get("x-cr-error-code") || "",
        };
      }
    }
  }
  return {
    ok: response.ok,
    status: response.status,
    contentType: licenseFormat === "binary" ? contentType : "application/octet-stream",
    licenseFormat,
    bodyBase64: bytesToBase64(licenseBytes),
    upstreamCode: response.headers.get("x-cr-error-code") || "",
    retryAfter: retryAfter || (rateLimitSeconds ? String(rateLimitSeconds) : ""),
  };
}

async function mediaResourceCacheRequest(playback, message, target, headers) {
  const identity = [
    message.sessionKey,
    playback.episodeId,
    message.resourceType,
    target.href,
    headers.range || "",
    headers["if-range"] || "",
    headers.accept || headers.Accept || "*/*",
  ].join("\n");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(identity));
  const hash = Array.from(new Uint8Array(digest), (value) => value.toString(16).padStart(2, "0")).join("");
  return new Request("https://watchparty-media-cache.invalid/" + hash);
}

async function getCachedPlaybackResource(playback, message, target, headers) {
  if (message.localCache === false || !["MANIFEST", "SEGMENT"].includes(message.resourceType) ||
      typeof caches === "undefined" || !crypto?.subtle) return null;
  try {
    const cache = await caches.open(MEDIA_RESOURCE_CACHE_NAME);
    const key = await mediaResourceCacheRequest(playback, message, target, headers);
    const cached = await cache.match(key);
    if (!cached) return null;

    const expiresAt = Number(cached.headers.get("x-watchparty-expires-at"));
    const cachedEpisodeId = cached.headers.get("x-watchparty-episode-id");
    const cachedSessionKey = cached.headers.get("x-watchparty-session-key");
    if (!Number.isFinite(expiresAt) || Date.now() >= expiresAt ||
        cachedEpisodeId !== playback.episodeId || cachedSessionKey !== message.sessionKey) {
      await cache.delete(key);
      await removeMediaResourceCacheIndexEntry(key.url);
      return null;
    }

    const bytes = new Uint8Array(await cached.arrayBuffer());
    const responseHeaders = {};
    for (const name of ["content-type", "content-range", "accept-ranges", "content-length"]) {
      const value = cached.headers.get(name);
      if (value) responseHeaders[name] = value;
    }
    const storedAt = Number(cached.headers.get("x-watchparty-stored-at"));
    return {
      ok: true,
      status: Number(cached.headers.get("x-watchparty-original-status")) || cached.status,
      finalUrl: cached.headers.get("x-watchparty-final-url") || target.href,
      headers: responseHeaders,
      edgeDiagnostics: {},
      bodyBase64: bytesToBase64(bytes),
      upstreamCode: "",
      retryAfter: "",
      cacheHit: true,
      cacheAgeSeconds: Number.isFinite(storedAt) ? Math.max(0, Math.floor((Date.now() - storedAt) / 1000)) : 0,
    };
  } catch {
    return null;
  }
}

async function removeMediaResourceCacheIndexEntry(cacheKeyUrl) {
  try {
    const values = await chrome.storage.session.get(MEDIA_RESOURCE_CACHE_INDEX_KEY);
    const index = Array.isArray(values[MEDIA_RESOURCE_CACHE_INDEX_KEY])
      ? values[MEDIA_RESOURCE_CACHE_INDEX_KEY]
      : [];
    await chrome.storage.session.set({
      [MEDIA_RESOURCE_CACHE_INDEX_KEY]: index.filter((item) => item?.key !== cacheKeyUrl),
    });
  } catch { }
}

async function cachePlaybackResource(playback, message, target, headers, response, bytes) {
  if (message.localCache === false || !["MANIFEST", "SEGMENT"].includes(message.resourceType) ||
      !response.ok || ![200, 206].includes(response.status) ||
      bytes.byteLength === 0 || bytes.byteLength > MAX_RESOURCE_BYTES ||
      typeof caches === "undefined" || !crypto?.subtle) return false;
  try {
    const cache = await caches.open(MEDIA_RESOURCE_CACHE_NAME);
    const key = await mediaResourceCacheRequest(playback, message, target, headers);
    const now = Date.now();
    const expiresAt = now + MEDIA_RESOURCE_CACHE_TTL_MS;
    const storedHeaders = new Headers();
    for (const name of ["content-type", "content-range", "accept-ranges", "content-length"]) {
      const value = response.headers.get(name);
      if (value) storedHeaders.set(name, value);
    }
    storedHeaders.set("x-watchparty-stored-at", String(now));
    storedHeaders.set("x-watchparty-expires-at", String(expiresAt));
    storedHeaders.set("x-watchparty-size", String(bytes.byteLength));
    storedHeaders.set("x-watchparty-original-status", String(response.status));
    storedHeaders.set("x-watchparty-episode-id", playback.episodeId);
    storedHeaders.set("x-watchparty-session-key", message.sessionKey);
    storedHeaders.set("x-watchparty-final-url", response.url || target.href);
    // CacheStorage rejects HTTP 206 responses. Store bytes as 200 and keep original status in metadata.
    await cache.put(key, new Response(bytes, {
      status: 200,
      statusText: "OK",
      headers: storedHeaders,
    }));

    const values = await chrome.storage.session.get(MEDIA_RESOURCE_CACHE_INDEX_KEY);
    const current = Array.isArray(values[MEDIA_RESOURCE_CACHE_INDEX_KEY])
      ? values[MEDIA_RESOURCE_CACHE_INDEX_KEY]
      : [];
    const kept = current.filter((item) =>
      item?.key !== key.url && Number.isFinite(item?.storedAt) &&
      now - item.storedAt < MEDIA_RESOURCE_CACHE_TTL_MS);
    const expired = current.filter((item) =>
      item?.key !== key.url && (!Number.isFinite(item?.storedAt) ||
        now - item.storedAt >= MEDIA_RESOURCE_CACHE_TTL_MS));
    for (const item of expired) {
      if (typeof item.key === "string") await cache.delete(new Request(item.key));
    }
    kept.push({ key: key.url, size: bytes.byteLength, storedAt: now });
    kept.sort((left, right) => left.storedAt - right.storedAt);
    let totalBytes = kept.reduce((total, item) => total + item.size, 0);
    while (kept.length > MEDIA_RESOURCE_CACHE_MAX_ENTRIES ||
        totalBytes > MEDIA_RESOURCE_CACHE_MAX_BYTES) {
      const oldest = kept.shift();
      if (oldest?.key) await cache.delete(new Request(oldest.key));
      totalBytes -= oldest?.size || 0;
    }
    await chrome.storage.session.set({ [MEDIA_RESOURCE_CACHE_INDEX_KEY]: kept });
    return true;
  } catch {
    return false;
  }
}

async function clearMediaResourceCache() {
  try {
    if (typeof caches !== "undefined") await caches.delete(MEDIA_RESOURCE_CACHE_NAME);
  } catch { }
  try { await chrome.storage.session.remove(MEDIA_RESOURCE_CACHE_INDEX_KEY); } catch { }
}

async function pruneExpiredMediaResourceCache() {
  if (typeof caches === "undefined") return { removed: 0, kept: 0 };
  try {
    const cache = await caches.open(MEDIA_RESOURCE_CACHE_NAME);
    const sessionValues = await chrome.storage.session.get(null);
    const now = Date.now();
    const entries = [];
    let removed = 0;

    for (const key of await cache.keys()) {
      const cached = await cache.match(key);
      if (!cached) continue;
      const sessionKey = cached.headers.get("x-watchparty-session-key") || "";
      const episodeId = cached.headers.get("x-watchparty-episode-id") || "";
      const playback = sessionValues[`${PLAYBACK_PREFIX}${sessionKey}`];
      const storedAt = Number(cached.headers.get("x-watchparty-stored-at"));
      const expiresAt = Number(cached.headers.get("x-watchparty-expires-at"));
      const size = Number(cached.headers.get("x-watchparty-size"));
      const valid = Boolean(
        playback &&
        playback.episodeId === episodeId &&
        Number.isFinite(playback.createdAt) &&
        now >= playback.createdAt &&
        now - playback.createdAt <= MAX_PLAYBACK_SESSION_MS &&
        Number.isFinite(storedAt) &&
        now >= storedAt &&
        now - storedAt < MEDIA_RESOURCE_CACHE_TTL_MS &&
        Number.isFinite(expiresAt) &&
        now < expiresAt &&
        Number.isFinite(size) &&
        size > 0 &&
        size <= MAX_RESOURCE_BYTES
      );

      if (!valid) {
        await cache.delete(key);
        removed += 1;
        continue;
      }
      entries.push({ key: key.url, size, storedAt });
    }

    entries.sort((left, right) => left.storedAt - right.storedAt);
    let totalBytes = entries.reduce((total, item) => total + item.size, 0);
    while (entries.length > MEDIA_RESOURCE_CACHE_MAX_ENTRIES ||
        totalBytes > MEDIA_RESOURCE_CACHE_MAX_BYTES) {
      const oldest = entries.shift();
      if (oldest?.key) await cache.delete(new Request(oldest.key));
      totalBytes -= oldest?.size || 0;
      removed += 1;
    }

    await chrome.storage.session.set({ [MEDIA_RESOURCE_CACHE_INDEX_KEY]: entries });
    return { removed, kept: entries.length };
  } catch {
    return { removed: 0, kept: 0, failed: true };
  }
}

function installMediaResourceCacheCleanup() {
  const alarms = chrome.alarms;
  if (!alarms?.onAlarm?.addListener || typeof alarms.create !== "function") return;

  alarms.onAlarm.addListener((alarm) => {
    if (alarm?.name === MEDIA_RESOURCE_CACHE_CLEANUP_ALARM) {
      void pruneExpiredMediaResourceCache();
    }
  });

  try {
    const scheduled = alarms.create(MEDIA_RESOURCE_CACHE_CLEANUP_ALARM, {
      periodInMinutes: MEDIA_RESOURCE_CACHE_CLEANUP_INTERVAL_MINUTES,
    });
    if (scheduled && typeof scheduled.catch === "function") scheduled.catch(() => {});
  } catch { }

  if (chrome.runtime.onStartup?.addListener) {
    chrome.runtime.onStartup.addListener(() => { void pruneExpiredMediaResourceCache(); });
  }
  void pruneExpiredMediaResourceCache();
}

installMediaResourceCacheCleanup();

async function fetchPlaybackResource(message) {
  if (typeof message.sessionKey !== "string" || !/^[0-9a-f-]{36}$/i.test(message.sessionKey)) {
    throw new Error("invalid_resource_session");
  }
  let target;
  try { target = new URL(message.targetUrl); } catch { throw new Error("invalid_resource_url"); }
  const storageKey = PLAYBACK_PREFIX + message.sessionKey;
  const playback = (await chrome.storage.session.get(storageKey))[storageKey];
  if (!playback || !allowedEpisode(playback.episodeId) ||
      !Number.isFinite(playback.createdAt) || Date.now() < playback.createdAt ||
      Date.now() - playback.createdAt > MAX_PLAYBACK_SESSION_MS) {
    await chrome.storage.session.remove(storageKey);
    return { ok: false, reason: "playback_session_expired" };
  }
  const expectedPrefix = "/playback/v2/manifest/" + playback.episodeId + "/";
  const isPrimaryHostResource = target.hostname === "www.crunchyroll.com" &&
    target.pathname.startsWith(expectedPrefix);
  const isInitialManifestCdn = message.resourceType === "MANIFEST" &&
    target.hostname.endsWith(".crunchyrollcdn.com");
  const isManifestListedCdn = target.hostname.endsWith(".crunchyrollcdn.com") &&
    (isInitialManifestCdn || (Array.isArray(playback.allowedHosts) && playback.allowedHosts.includes(target.hostname)));
  if (target.protocol !== "https:" || (!isPrimaryHostResource && !isManifestListedCdn)) {
    return { ok: false, reason: "resource_host_or_path_not_allowed" };
  }
  if (message.method && message.method !== "GET") return { ok: false, reason: "resource_method_not_allowed" };

  const headers = { Accept: "*/*" };
  for (const [name, value] of Object.entries(message.headers || {})) {
    const normalizedName = name.toLowerCase();
    if (["range", "if-range", "accept"].includes(normalizedName) &&
        typeof value === "string" && value.length < 512 && !/[\r\n\x00-\x1F]/.test(value)) {
      headers[normalizedName] = value;
    }
  }

  // MANIFEST/SEGMENT cache hits must not trigger an unnecessary auth refresh.
  const cached = await getCachedPlaybackResource(playback, message, target, headers);
  if (cached) return cached;

  if (isPrimaryHostResource) {
    const auth = await getCurrentAuth();
    if (auth.error) return { ok: false, reason: "session_expired" };
    headers.Authorization = auth.authorization;
  }

  const cooldown = await activeRequestCooldown();
  if (cooldown) return cooldown;
  const response = await fetch(target.href, {
    method: "GET",
    headers,
    credentials: "omit",
    cache: "no-store",
    redirect: "follow",
  });
  const retryAfter = response.headers.get("retry-after") || "";
  const rateLimitSeconds = await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", retryAfter);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > MAX_RESOURCE_BYTES) return { ok: false, status: response.status, reason: "resource_too_large" };
  if (message.resourceType === "MANIFEST" && response.ok) {
    const allowedHosts = manifestAllowedHosts(bytes, response.url || target.href);
    const current = (await chrome.storage.session.get(storageKey))[storageKey];
    if (current) {
      await chrome.storage.session.set({
        [storageKey]: {
          ...current,
          allowedHosts: [...new Set([...(current.allowedHosts || []), ...allowedHosts])],
        },
      });
    }
  }
  await cachePlaybackResource(playback, message, target, headers, response, bytes);

  const responseHeaders = {};
  for (const name of ["content-type", "content-range", "accept-ranges", "content-length"]) {
    const value = response.headers.get(name);
    if (value) responseHeaders[name] = value;
  }
  const edgeDiagnostics = {};
  if (!response.ok) {
    for (const name of ["server", "via", "x-cache", "x-request-id", "x-amz-cf-pop", "cf-ray"]) {
      const value = response.headers.get(name);
      if (value && value.length <= 160 && !/[\r\n]/.test(value)) edgeDiagnostics[name] = value;
    }
  }
  return {
    ok: response.ok,
    status: response.status,
    finalUrl: response.url,
    headers: responseHeaders,
    edgeDiagnostics,
    bodyBase64: bytesToBase64(bytes),
    upstreamCode: response.headers.get("x-cr-error-code") || "",
    retryAfter: retryAfter || (rateLimitSeconds ? String(rateLimitSeconds) : ""),
  };
}

async function fetchSubtitleData(message) {
  if (typeof message.sessionKey !== "string" || !/^[0-9a-f-]{36}$/i.test(message.sessionKey) ||
      !Number.isInteger(message.trackIndex) || message.trackIndex < 0 || message.trackIndex >= 80) {
    return { ok: false, reason: "invalid_subtitle_request" };
  }
  const storageKey = `${PLAYBACK_PREFIX}${message.sessionKey}`;
  const playback = (await chrome.storage.session.get(storageKey))[storageKey];
  if (!playback || !allowedEpisode(playback.episodeId) ||
      Date.now() - playback.createdAt > MAX_PLAYBACK_SESSION_MS) {
    await chrome.storage.session.remove(storageKey);
    return { ok: false, reason: "playback_session_expired" };
  }
  const track = playback.subtitleTracks?.[message.trackIndex];
  if (!track || !allowedSubtitleUrl(track.url)) return { ok: false, reason: "subtitle_not_in_playback_catalog" };
  const cooldown = await activeRequestCooldown();
  if (cooldown) return cooldown;
  const response = await fetch(track.url, {
    method: "GET",
    headers: { Accept: "text/vtt, text/plain, application/octet-stream, */*" },
    credentials: "omit",
    cache: "no-store",
    redirect: "follow",
  });
  const retryAfter = response.headers.get("retry-after") || "";
  const rateLimitSeconds = await recordRateLimit(response.status, response.headers.get("x-cr-error-code") || "", retryAfter);
  const finalUrl = new URL(response.url || track.url);
  if (!allowedSubtitleUrl(finalUrl.href)) return { ok: false, status: response.status, reason: "subtitle_redirect_host_not_allowed" };
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > 3 * 1024 * 1024) return { ok: false, status: response.status, reason: "subtitle_too_large" };
  return {
    ok: response.ok,
    status: response.status,
    contentType: response.headers.get("content-type") || "text/plain",
    format: track.format,
    bodyBase64: bytesToBase64(bytes),
    upstreamCode: response.headers.get("x-cr-error-code") || "",
    retryAfter: retryAfter || (rateLimitSeconds ? String(rateLimitSeconds) : ""),
  };
}

async function roomLinkedPlayback(roomCode) {
  const roomKey = roomSessionStorageKey(roomCode);
  const roomValue = (await chrome.storage.session.get(roomKey))[roomKey];
  if (!roomValue || !validSessionKey(roomValue.sessionKey)) {
    await chrome.storage.session.remove(roomKey);
    return { ok: false, reason: "room_session_not_found" };
  }
  const playbackKey = `${PLAYBACK_PREFIX}${roomValue.sessionKey}`;
  const playback = (await chrome.storage.session.get(playbackKey))[playbackKey];
  if (!playback || !allowedEpisode(playback.episodeId) || Date.now() - playback.createdAt > MAX_PLAYBACK_SESSION_MS) {
    await chrome.storage.session.remove([roomKey, playbackKey]);
    return { ok: false, reason: "playback_session_expired" };
  }
  return { ok: true, roomKey, playbackKey, roomValue, playback };
}

async function restoreRoomSessionFromCache(message) {
  const roomCode = sanitizeRoomCode(message?.roomCode);
  const episodeId = typeof message?.episodeId === "string" ? message.episodeId : "";
  if (!roomCode || !allowedEpisode(episodeId)) return { ok: false, reason: "room_session_cache_miss" };
  const locale = ["es-ES", "es-419", "en-US", "ja-JP"].includes(message.locale) ? message.locale : "es-ES";
  const roomKey = roomSessionStorageKey(roomCode);
  const roomValue = (await chrome.storage.session.get(roomKey))[roomKey];
  if (!roomValue || roomValue.roomCode !== roomCode || roomValue.episodeId !== episodeId ||
      roomValue.locale !== locale || !validSessionKey(roomValue.sessionKey)) {
    return { ok: false, reason: "room_session_cache_miss" };
  }

  const playbackKey = `${PLAYBACK_PREFIX}${roomValue.sessionKey}`;
  const playback = (await chrome.storage.session.get(playbackKey))[playbackKey];
  const now = Date.now();
  if (!playback || playback.episodeId !== episodeId || playback.playbackLocale !== locale ||
      !allowedEpisode(playback.episodeId) || typeof playback.playbackData !== "object" || !playback.playbackData ||
      !Number.isFinite(playback.createdAt) || now < playback.createdAt ||
      now - playback.createdAt > MAX_PLAYBACK_SESSION_MS ||
      !Number.isFinite(playback.playbackReuseUntil) || now >= playback.playbackReuseUntil) {
    return { ok: false, reason: "room_session_cache_miss" };
  }

  const cacheAgeSeconds = Math.floor((now - playback.createdAt) / 1000);
  return {
    ok: true,
    cached: true,
    cacheAgeSeconds,
    status: Number.isInteger(playback.playbackStatus) ? playback.playbackStatus : 200,
    data: playback.playbackData,
    sessionKey: roomValue.sessionKey,
    versions: Array.isArray(playback.versions) ? playback.versions : [],
    subtitles: (Array.isArray(playback.subtitleTracks) ? playback.subtitleTracks : []).map((item, index) => ({
      index,
      language: item.language,
      locale: item.locale,
      format: item.format,
      caption: item.caption,
      forced: item.forced,
    })),
    episodeId,
    ageSeconds: cacheAgeSeconds,
    refreshMethod: "session_cache",
    roomCode,
    relayReady: true,
  };
}

async function createRoomSession(message) {
  const roomCode = sanitizeRoomCode(message?.roomCode);
  if (!roomCode) return { ok: false, reason: "invalid_room_code" };

  const cached = await restoreRoomSessionFromCache(message);
  if (cached.ok || message.restoreOnly === true) return cached;

  const roomKey = roomSessionStorageKey(roomCode);
  const existing = (await chrome.storage.session.get(roomKey))[roomKey];
  const inheritedSessionKey = validSessionKey(existing?.sessionKey) ? existing.sessionKey : "";
  const payload = {
    ...message,
    replaceSessionKey: validSessionKey(message?.replaceSessionKey)
      ? message.replaceSessionKey
      : inheritedSessionKey || message?.replaceSessionKey,
  };
  const playback = await fetchPlayback(payload);
  if (!playback?.ok || !validSessionKey(playback.sessionKey)) return playback;

  await chrome.storage.session.set({
    [roomKey]: {
      roomCode,
      sessionKey: playback.sessionKey,
      episodeId: message.episodeId,
      locale: ["es-ES", "es-419", "en-US", "ja-JP"].includes(message.locale) ? message.locale : "es-ES",
      linkedAt: Date.now(),
    },
  });
  return {
    ...playback,
    roomCode,
    relayReady: true,
  };
}

async function fetchRoomLicenseChallenge(message) {
  const roomCode = sanitizeRoomCode(message?.roomCode);
  if (!roomCode || typeof message?.challengeBase64 !== "string") {
    return { ok: false, reason: "invalid_room_license_request" };
  }
  const linked = await roomLinkedPlayback(roomCode);
  if (!linked.ok) return linked;
  const response = await fetchLicense({
    sessionKey: linked.roomValue.sessionKey,
    challengeBase64: message.challengeBase64,
  });
  return {
    ...response,
    roomCode,
    requestId: typeof message.requestId === "string" ? message.requestId.slice(0, 120) : "",
  };
}

async function fetchRoomResource(message) {
  const roomCode = sanitizeRoomCode(message?.roomCode);
  if (!roomCode || typeof message?.targetUrl !== "string") {
    return { ok: false, reason: "invalid_room_resource_request" };
  }
  const linked = await roomLinkedPlayback(roomCode);
  if (!linked.ok) return linked;
  const response = await fetchPlaybackResource({
    sessionKey: linked.roomValue.sessionKey,
    targetUrl: message.targetUrl,
    resourceType: typeof message.resourceType === "string" ? message.resourceType : "",
    method: typeof message.method === "string" ? message.method : "GET",
    headers: message.headers && typeof message.headers === "object" ? message.headers : {},
    localCache: false,
  });
  return {
    ...response,
    roomCode,
    requestId: typeof message.requestId === "string" ? message.requestId.slice(0, 120) : "",
  };
}

async function fetchRoomSubtitleVtt(message) {
  const roomCode = sanitizeRoomCode(message?.roomCode);
  if (!roomCode || !Number.isInteger(message?.trackIndex) || message.trackIndex < 0 || message.trackIndex >= 80) {
    return { ok: false, reason: "invalid_room_subtitle_request" };
  }
  const linked = await roomLinkedPlayback(roomCode);
  if (!linked.ok) return linked;

  const subtitle = await fetchSubtitleData({
    sessionKey: linked.roomValue.sessionKey,
    trackIndex: message.trackIndex,
  });
  if (!subtitle.ok) return subtitle;

  let converted;
  try {
    converted = subtitleBytesToVtt(base64ToBytes(subtitle.bodyBase64), subtitle.format, subtitle.contentType);
  } catch {
    return { ok: false, reason: "subtitle_decode_failed" };
  }
  if (!converted.ok) return { ok: false, reason: converted.reason || "subtitle_conversion_failed" };

  const track = linked.playback.subtitleTracks?.[message.trackIndex] || {};
  return {
    ok: true,
    roomCode,
    trackIndex: message.trackIndex,
    locale: typeof track.locale === "string" ? track.locale : "",
    sourceFormat: converted.sourceFormat,
    format: "vtt",
    vtt: converted.vtt,
    status: subtitle.status,
    upstreamCode: subtitle.upstreamCode || "",
    retryAfter: subtitle.retryAfter || "",
  };
}

async function sidebarRoomStatus() {
  const values = await chrome.storage.session.get(null);
  const rooms = Object.entries(values).filter(([key, value]) => {
    const code = key.startsWith(ROOM_SESSION_PREFIX) ? key.slice(ROOM_SESSION_PREFIX.length) : "";
    return /^[A-Z0-9]{6}$/.test(code) && value?.roomCode === code &&
      validSessionKey(value.sessionKey) && Number.isFinite(value.linkedAt);
  }).map(([, value]) => ({ roomCode: value.roomCode, linkedAt: value.linkedAt }))
    .sort((a, b) => b.linkedAt - a.linkedAt);
  for (const room of rooms) {
    const linked = await roomLinkedPlayback(room.roomCode);
    if (linked?.ok) return { roomCode: room.roomCode, sessionVerified: true, licenseRelayReady: true };
  }
  return { roomCode: "", sessionVerified: false, licenseRelayReady: false };
}

async function currentStatus() {
  await extensionStateReady;
  const auth = await getCurrentAuth(false);
  const cooldown = await activeRequestCooldown();
  const cooldownSeconds = cooldown ? Number(cooldown.retryAfter) || 0 : 0;
  const { [AUTH_CLIENT_KEY]: client } = await chrome.storage.session.get(AUTH_CLIENT_KEY);
  return auth.error ? { enabled: extensionEnabled, connected: false, reason: auth.error, cooldownSeconds } : {
    enabled: extensionEnabled,
    connected: true,
    ageSeconds: auth.ageSeconds,
    expiresInSeconds: auth.expiresInSeconds,
    expirySource: auth.expirySource,
    directRefreshPrepared: typeof client === "string",
    lastRefreshMethod,
    cooldownSeconds,
  };
}

async function setExtensionEnabled(enabled) {
  await extensionStateReady;
  if (typeof enabled !== "boolean") return { ok: false, reason: "invalid_enabled_state" };
  extensionEnabled = enabled;
  if (chrome.storage.local) await chrome.storage.local.set({ [EXTENSION_ENABLED_KEY]: enabled });
  if (!enabled) await forgetStoredState();
  return { ok: true, ...(await currentStatus()) };
}

async function ensureSession() {
  const auth = await getCurrentAuth(true);
  if (auth.error) return { connected: false, reason: auth.error, renewing: false };
  return {
    connected: true,
    renewed: Boolean(lastRefreshMethod),
    ageSeconds: auth.ageSeconds,
    expiresInSeconds: auth.expiresInSeconds,
    expirySource: auth.expirySource,
    lastRefreshMethod,
  };
}

async function forgetStoredState() {
  await extensionStateReady;
  const values = await chrome.storage.session.get(null);
  const authValue = values[STORAGE_KEY];
  let released = 0;
  let releaseFailures = 0;
  const cooldown = await activeRequestCooldown();
  if (!cooldown && extensionEnabled && authValue && validBearer(authValue.authorization)) {
    for (const [key, playback] of Object.entries(values)) {
      if (!key.startsWith(PLAYBACK_PREFIX) || !playback?.usesStreamLimits) continue;
      const ok = await invalidatePlayback(playback.episodeId, playback.playbackToken, authValue.authorization, true);
      if (ok) released++;
      else releaseFailures++;
    }
  }
  await chrome.storage.session.remove(Object.keys(values).filter((key) =>
    key === STORAGE_KEY || key === AUTH_CLIENT_KEY || key.startsWith(PLAYBACK_PREFIX) ||
    key.startsWith(ROOM_SESSION_PREFIX) ||
    key.startsWith(CATALOG_CACHE_PREFIX) || key.startsWith(LEGACY_CATALOG_CACHE_PREFIX) ||
    key === PROGRESS_PENDING_KEY || key === PROGRESS_COMPLETIONS_KEY ||
    key === PROGRESS_ACCOUNT_KEY || key === PROGRESS_ACCOUNT_RETRY_KEY ||
    key === MEDIA_RESOURCE_CACHE_INDEX_KEY || key === NATIVE_PLAYER_STATE_KEY));
  if (chrome.storage.local && typeof chrome.storage.local.remove === "function") {
    const localValues = await chrome.storage.local.get(null);
    await chrome.storage.local.remove(Object.keys(localValues).filter((key) => key.startsWith(CATALOG_CACHE_PREFIX)));
  }
  await clearMediaResourceCache();
  lastRefreshMethod = "";
  return { ok: true, released, releaseFailures, skippedReleaseForCooldown: Boolean(cooldown) };
}

async function handleRuntimeMessage(message, sender) {
  if (!message) return undefined;
  if (isPopupSender(sender) && message.type === "CR_LOCAL_BRIDGE_STATUS") return currentStatus();
  if (isPopupSender(sender) && message.type === "CR_LOCAL_BRIDGE_SET_ENABLED") {
    return setExtensionEnabled(message.enabled);
  }
  if (isPopupSender(sender) && message.type === "CR_LOCAL_BRIDGE_FORGET") {
    return forgetStoredState();
  }
  if (isSidebarSender(sender) && message.type === "CR_LOCAL_BRIDGE_STATUS") return currentStatus();
  if (isSidebarSender(sender) && message.type === "CR_SIDEBAR_ROOM_STATUS") return sidebarRoomStatus();
  if (isSidebarSender(sender) && message.type === "CR_LOCAL_BRIDGE_SET_ENABLED") {
    return setExtensionEnabled(message.enabled);
  }
  if (isSidebarSender(sender) && message.type === "CR_LOCAL_BRIDGE_FORGET") {
    return forgetStoredState();
  }
  if (isSidebarSender(sender) && message.type === "CR_NATIVE_PLAYER_STATUS") {
    if (!Number.isInteger(message.tabId)) return { ok: false, reason: "invalid_tab" };
    const values = await chrome.storage.session.get(NATIVE_PLAYER_STATE_KEY);
    const stored = values[NATIVE_PLAYER_STATE_KEY];
    return stored?.tabId === message.tabId
      ? { ok: true, snapshot: stored.snapshot }
      : { ok: false, reason: "player_not_detected" };
  }
  if (message.type === "CR_NATIVE_PLAYER_MONITOR_PERMISSION") {
    if (!isCrunchyrollMonitorSender(sender)) return undefined;
    await extensionStateReady;
    return { enabled: extensionEnabled };
  }
  if (message.type === "CR_NATIVE_PLAYER_UPDATE" || message.type === "CR_NATIVE_PLAYER_CLEAR") {
    if (!isCrunchyrollMonitorSender(sender)) return undefined;
    await extensionStateReady;
    if (!extensionEnabled) return { ok: false, reason: "extension_disabled" };
    if (message.type === "CR_NATIVE_PLAYER_CLEAR") {
      const values = await chrome.storage.session.get(NATIVE_PLAYER_STATE_KEY);
      if (values[NATIVE_PLAYER_STATE_KEY]?.tabId === sender.tab.id) {
        await chrome.storage.session.remove(NATIVE_PLAYER_STATE_KEY);
      }
      return { ok: true };
    }
    const snapshot = normalizeNativePlayerSnapshot(message.snapshot);
    if (!snapshot) return { ok: false, reason: "invalid_snapshot" };
    await chrome.storage.session.set({ [NATIVE_PLAYER_STATE_KEY]: { tabId: sender.tab.id, snapshot } });
    return { ok: true };
  }
  if (!isPlayerPageSender(sender)) return undefined;
  if (message.type === "CR_LOCAL_BRIDGE_STATUS") return currentStatus();
  await extensionStateReady;
  if (!extensionEnabled) return { ok: false, enabled: false, reason: "extension_disabled" };
  if (message.type === "CR_LOCAL_BRIDGE_ENSURE_SESSION") return ensureSession();
  if (message.type === "CR_LOCAL_BRIDGE_PROGRESS_SAVE") return savePlaybackProgress(message);
  if (message.type === "CR_LOCAL_BRIDGE_PROGRESS_COMPLETE") return completePlaybackProgress(message);
  if (message.type === "CR_LOCAL_BRIDGE_PROGRESS_FLUSH") return flushQueuedProgress();
  if (message.type === "CR_LOCAL_BRIDGE_FORGET") {
    return forgetStoredState();
  }
  if (message.type === "CR_LOCAL_BRIDGE_CATALOG_SEARCH") {
    return searchCatalog(message).catch((error) => ({ ok: false, reason: error?.message || "catalog_search_failed" }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_CATALOG_SEASONS") {
    return getCatalogSeasons(message).catch((error) => ({ ok: false, reason: error?.message || "catalog_seasons_failed" }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_CATALOG_EPISODES") {
    return getCatalogEpisodes(message).catch((error) => ({ ok: false, reason: error?.message || "catalog_episodes_failed" }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_PLAYBACK") {
    if (playbackRequestInFlight) {
      return { ok: false, reason: "playback_request_in_progress" };
    }
    playbackRequestInFlight = true;
    return fetchPlayback(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "network failure"}`,
    })).finally(() => { playbackRequestInFlight = false; });
  }
  if (message.type === "CR_LOCAL_BRIDGE_ROOM_SESSION") {
    if (playbackRequestInFlight) return { ok: false, reason: "playback_request_in_progress" };
    playbackRequestInFlight = true;
    return createRoomSession(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "room_session_failed"}`,
    })).finally(() => { playbackRequestInFlight = false; });
  }
  if (message.type === "CR_LOCAL_BRIDGE_ROOM_LICENSE_CHALLENGE") {
    return fetchRoomLicenseChallenge(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "room_license_failed"}`,
    }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_ROOM_SUBTITLE_VTT") {
    return fetchRoomSubtitleVtt(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "room_subtitle_failed"}`,
    }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_ROOM_RESOURCE") {
    return fetchRoomResource(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "room_resource_failed"}`,
    }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_LICENSE") {
    return fetchLicense(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "network failure"}`,
    }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_RESOURCE") {
    return fetchPlaybackResource(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "network failure"}`,
    }));
  }
  if (message.type === "CR_LOCAL_BRIDGE_SUBTITLE_DATA") {
    return fetchSubtitleData(message).catch((error) => ({
      ok: false,
      reason: `${error?.name || "Error"}: ${error?.message || "subtitle fetch failed"}`,
    }));
  }
  return undefined;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleRuntimeMessage(message, sender)
    .then((response) => sendResponse(response))
    .catch(() => sendResponse({ ok: false, reason: "extension_error" }));
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.session.remove([STORAGE_KEY, AUTH_CLIENT_KEY]);
  void pruneExpiredMediaResourceCache();
});
