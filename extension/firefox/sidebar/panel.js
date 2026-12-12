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
const playback = document.querySelector("#playback");
const position = document.querySelector("#position");
document.querySelector("#version").textContent = `v${api.runtime.getManifest().version}`;

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return "—";
  const seconds = Math.floor(value);
  return `${String(Math.floor(seconds / 3600)).padStart(2, "0")}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

async function render() {
  try {
    const [status, tabs] = await Promise.all([
      api.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" }),
      api.tabs.query({ active: true, lastFocusedWindow: true }),
    ]);
    const enabled = status.enabled !== false;
    toggle.disabled = false;
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.textContent = enabled ? "Pausar y borrar datos" : "Acepto y activar";
    forget.disabled = !enabled;
    const coolingDown = status.cooldownSeconds > 0;
    session.dataset.state = !enabled ? "idle" : coolingDown || status.reason === "stale" ? "error" : status.connected ? "ready" : "idle";
    state.textContent = !enabled ? "Complemento apagado" : coolingDown ? "Pausa por límite activo" : status.connected ? "Sesión activa" : status.reason === "stale" ? "Renovación pendiente" : "Sesión no disponible";
    details.textContent = !enabled ? "La sesión de Crunchyroll sigue abierta; los datos temporales del complemento se borraron."
      : status.connected ? `Vigencia local: ${status.expiresInSeconds} s · actualizada hace ${status.ageSeconds} s`
        : coolingDown ? `Solicitudes pausadas durante ${status.cooldownSeconds} s.`
          : status.reason === "stale" ? "Se intentará renovar al solicitar reproducción." : "La sesión se comprobará al solicitar reproducción.";

    const tabId = tabs[0]?.id;
    const player = Number.isInteger(tabId)
      ? await api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_STATUS", tabId })
      : { ok: false, reason: "no_active_tab" };
    if (!player?.ok || !player.snapshot) {
      playerState.dataset.state = "idle";
      playerState.textContent = "No se detectó un reproductor de Crunchyroll en esta pestaña.";
      episode.textContent = "—";
      playback.textContent = "—";
      position.textContent = "—";
    } else {
      const snapshot = player.snapshot;
      playerState.dataset.state = "ready";
      playerState.textContent = snapshot.ended ? "Episodio finalizado" : snapshot.paused ? "En pausa" : "Reproduciendo";
      episode.textContent = snapshot.title || snapshot.episodeId || "No identificado";
      playback.textContent = snapshot.readyState >= 2 ? `${snapshot.width || "?"} × ${snapshot.height || "?"} · velocidad ${snapshot.playbackRate}×` : "Preparando";
      position.textContent = `${formatTime(snapshot.currentTime)} / ${formatTime(snapshot.duration)}`;
    }
  } catch {
    toggle.disabled = true;
    forget.disabled = true;
    session.dataset.state = "error";
    state.textContent = "Estado no disponible";
    details.textContent = "No se pudo consultar el estado de la extensión.";
    playerState.textContent = "No se pudo consultar el reproductor.";
  }
}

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
}, 1500);
window.addEventListener("pagehide", () => window.clearInterval(refreshTimer));
