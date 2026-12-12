"use strict";

const api = globalThis.browser || globalThis.chrome;
const copy = globalThis.WATCHPARTY_COPY;
for (const element of document.querySelectorAll("[data-copy]")) {
  const key = element.dataset.copy;
  if (copy?.[key]) element.textContent = copy[key];
}

const session = document.querySelector("#session");
const state = document.querySelector("#state");
const details = document.querySelector("#details");
const toggle = document.querySelector("#toggle");
const forget = document.querySelector("#forget");
const playerState = document.querySelector("#player-state");
const episode = document.querySelector("#episode");
const episodeId = document.querySelector("#episode-id");
const playback = document.querySelector("#playback");
const resolution = document.querySelector("#resolution");
const position = document.querySelector("#position");
const duration = document.querySelector("#duration");
const progressArea = document.querySelector("#progress-area");
const progressTrack = document.querySelector("#progress-track");
const progressFill = document.querySelector("#progress-fill");
const playerArt = document.querySelector("#player-art");
const poster = document.querySelector("#poster");
const playerMeta = document.querySelector("#player-meta");
const roomStatus = document.querySelector("#room-status");
const roomCodeLabel = document.querySelector("#room-code");
const openPlayer = document.querySelector("#open-player");
let activeRoomCode = "";

document.querySelector("#version").textContent = `v${api.runtime.getManifest().version}`;

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return "00:00";
  const seconds = Math.floor(value);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = seconds % 60;
  return hours
    ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`
    : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function formatRemaining(value) {
  if (!Number.isFinite(value) || value <= 0) return "Vigencia no disponible";
  if (value < 60) return `Válida · ${Math.ceil(value)} s`;
  return `Válida · ${Math.ceil(value / 60)} min`;
}

function clearPlayer() {
  playerState.dataset.state = "idle";
  playerMeta.hidden = true;
  playerState.textContent = "Sin reproductor";
  episode.textContent = "Abrí un episodio en Crunchyroll";
  episodeId.textContent = "";
  playback.textContent = "—";
  resolution.textContent = "—";
  position.textContent = "00:00";
  duration.textContent = "00:00";
  progressArea.hidden = true;
  progressFill.style.width = "0%";
  progressTrack.setAttribute("aria-valuenow", "0");
  poster.hidden = true;
  poster.removeAttribute("src");
  playerArt.classList.remove("has-poster");
}

function renderPlayer(snapshot) {
  if (!snapshot) {
    clearPlayer();
    return;
  }

  playerMeta.hidden = false;
  playerState.dataset.state = snapshot.ended ? "ended" : snapshot.paused ? "paused" : "playing";
  playerState.textContent = snapshot.ended ? "Finalizado" : snapshot.paused ? "En pausa" : "Reproduciendo";
  const cleanTitle = String(snapshot.title || "").replace(/\s*[|·-]\s*Crunchyroll\s*$/i, "").trim();
  episode.textContent = cleanTitle || (snapshot.episodeId ? `Episodio ${snapshot.episodeId}` : "Episodio detectado");
  episodeId.textContent = snapshot.episodeId ? `ID ${snapshot.episodeId}` : "";
  resolution.textContent = snapshot.width && snapshot.height ? `${snapshot.width} × ${snapshot.height}` : "Resolución —";
  playback.textContent = `${Number(snapshot.playbackRate) || 1}×`;

  const current = Math.max(0, Number(snapshot.currentTime) || 0);
  const total = Math.max(0, Number(snapshot.duration) || 0);
  position.textContent = formatTime(current);
  duration.textContent = formatTime(total);
  progressArea.hidden = total <= 0;
  const percent = total > 0 ? Math.min(100, Math.max(0, current / total * 100)) : 0;
  progressFill.style.width = `${percent}%`;
  progressTrack.setAttribute("aria-valuenow", String(Math.round(percent)));

  const posterUrl = typeof snapshot.poster === "string" ? snapshot.poster : "";
  if (posterUrl && poster.src !== posterUrl) {
    playerArt.classList.remove("has-poster");
    poster.hidden = true;
    poster.onload = () => {
      if (poster.src !== posterUrl) return;
      poster.hidden = false;
      playerArt.classList.add("has-poster");
    };
    poster.onerror = () => {
      if (poster.src !== posterUrl) return;
      poster.hidden = true;
      playerArt.classList.remove("has-poster");
    };
    poster.src = posterUrl;
  } else if (!posterUrl) {
    poster.hidden = true;
    poster.removeAttribute("src");
    playerArt.classList.remove("has-poster");
  }
}

async function render() {
  try {
    const [status, tabs, room] = await Promise.all([
      api.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" }),
      api.tabs.query({ active: true, lastFocusedWindow: true }),
      api.runtime.sendMessage({ type: "CR_SIDEBAR_ROOM_STATUS" }),
    ]);
    activeRoomCode = /^[A-Z0-9]{6}$/.test(room?.roomCode || "") ? room.roomCode : "";
    roomCodeLabel.textContent = activeRoomCode || "No hay una sala vinculada a esta sesión.";
    roomStatus.textContent = activeRoomCode ? "Sala disponible" : "Sin sala";
    roomStatus.dataset.state = activeRoomCode ? "ready" : "idle";
    openPlayer.textContent = activeRoomCode ? "Volver al reproductor compartido" : "Abrir reproductor compartido";
    openPlayer.disabled = false;
    const enabled = status.enabled !== false;
    toggle.disabled = false;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.textContent = enabled ? "Desactivar" : "Activar";
    forget.disabled = !enabled;
    session.dataset.state = !enabled ? "idle"
      : status.cooldownSeconds > 0 || status.reason === "stale" ? "error"
        : status.connected ? "ready" : "idle";
    state.textContent = !enabled ? "Desactivada"
      : status.cooldownSeconds > 0 ? "Límite temporal"
        : status.connected ? "Sesión activa"
          : status.reason === "stale" ? "Renovación pendiente" : "Sin credenciales";
    details.textContent = !enabled ? "Activá la extensión para usar tu sesión."
      : status.cooldownSeconds > 0 ? `Reintento en ${status.cooldownSeconds} s`
        : status.connected ? formatRemaining(status.expiresInSeconds)
          : status.reason === "stale" ? "Se renovará al iniciar la reproducción."
            : "Se comprobará al iniciar la reproducción.";

    const tabId = tabs[0]?.id;
    const player = Number.isInteger(tabId)
      ? await api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_STATUS", tabId })
      : { ok: false };
    renderPlayer(player?.ok ? player.snapshot : null);
  } catch {
    toggle.disabled = true;
    forget.disabled = true;
    session.dataset.state = "error";
    state.textContent = "Estado no disponible";
    details.textContent = "No se pudo consultar la extensión.";
    clearPlayer();
  }
}

openPlayer.addEventListener("click", async () => {
  openPlayer.disabled = true;
  try {
    const target = new URL("https://bukaii.github.io/crunchyroll-watch-party-poc/player.html");
    if (activeRoomCode) target.searchParams.set("room", activeRoomCode);
    const tabs = await api.tabs.query({});
    const existing = tabs.find(tab => {
      try { const url = new URL(tab.url || ""); return url.origin === "https://bukaii.github.io" && url.pathname === "/crunchyroll-watch-party-poc/player.html" && (url.searchParams.get("room") || "") === activeRoomCode; }
      catch { return false; }
    });
    if (existing?.id) { await api.tabs.update(existing.id,{active:true}); if(Number.isInteger(existing.windowId)) await api.windows.update(existing.windowId,{focused:true}); }
    else await api.tabs.create({url:target.href,active:true});
  } finally { openPlayer.disabled = false; }
});

forget.addEventListener("click", async () => {
  forget.disabled = true;
  const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
  const tabId = tabs[0]?.id;
  if (Number.isInteger(tabId)) {
    await api.tabs.sendMessage(tabId, { type: "CR_NATIVE_PLAYER_STOP" }).catch(() => {});
  }
  await api.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_FORGET" });
  await render();
});

toggle.addEventListener("click", async () => {
  toggle.disabled = true;
  try {
    const enabling = toggle.getAttribute("aria-pressed") !== "true";
    const result = await api.runtime.sendMessage({
      type: "CR_LOCAL_BRIDGE_SET_ENABLED",
      enabled: enabling,
    });
    const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
    const tabId = tabs[0]?.id;
    if (Number.isInteger(tabId)) {
      const command = enabling && result?.enabled ? "CR_NATIVE_PLAYER_START" : "CR_NATIVE_PLAYER_STOP";
      await api.tabs.sendMessage(tabId, { type: command }).catch(() => {});
    }
  } finally {
    await render();
  }
});

void render();
const refreshTimer = window.setInterval(() => {
  if (!document.hidden) void render();
}, 1200);
window.addEventListener("pagehide", () => window.clearInterval(refreshTimer));
