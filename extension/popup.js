"use strict";

const session = document.querySelector("#session");
const state = document.querySelector("#state");
const details = document.querySelector("#details");
const toggle = document.querySelector("#toggle");
const toggleState = document.querySelector("#toggle-state");

async function renderStatus() {
  try {
    const result = await browser.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" });
    toggle.disabled = false;
    toggle.dataset.enabled = String(result.enabled !== false);
    toggle.setAttribute("aria-checked", String(result.enabled !== false));
    toggle.title = result.enabled === false ? "Encender complemento" : "Apagar complemento";
    toggleState.textContent = result.enabled === false ? "NO" : "SÍ";
    const forget = document.querySelector("#forget");
    forget.disabled = result.enabled === false;
    forget.title = result.enabled === false ? "Enciende el complemento para gestionar la sesión" : "Borrar la sesión temporal";
    session.dataset.state = result.enabled === false ? "idle"
      : result.connected ? "ready" : result.reason === "stale" ? "error" : "idle";
    state.textContent = result.enabled === false ? "Complemento apagado"
      : result.connected ? "Sesión activa" : result.reason === "stale" ? "Renovación pendiente" : "Sesión no disponible";
    details.textContent = result.enabled === false
      ? "Complemento apagado · sesión temporal borrada; la sesión oficial de Crunchyroll sigue abierta."
      : result.connected
        ? `Vigencia local: ${result.expiresInSeconds} s · actualizada hace ${result.ageSeconds} s`
        : result.reason === "stale" ? "Se intentará renovar al solicitar un episodio."
        : "La sesión se comprobará al solicitar un episodio.";
  } catch {
    session.dataset.state = "error";
    state.textContent = "Estado no disponible";
    details.textContent = "No se pudo consultar la sesión temporal.";
  }
}

document.querySelector("#forget").addEventListener("click", async () => {
  await browser.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_FORGET" });
  await renderStatus();
});

toggle.addEventListener("click", async () => {
  toggle.disabled = true;
  try {
    await browser.runtime.sendMessage({
      type: "CR_LOCAL_BRIDGE_SET_ENABLED",
      enabled: toggle.getAttribute("aria-checked") !== "true",
    });
  } finally {
    await renderStatus();
  }
});

renderStatus();
const statusTimer = window.setInterval(() => {
  if (!document.hidden) renderStatus();
}, 1500);
window.addEventListener("pagehide", () => window.clearInterval(statusTimer));
