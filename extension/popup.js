"use strict";

const session = document.querySelector("#session");
const state = document.querySelector("#state");
const details = document.querySelector("#details");

async function renderStatus() {
  try {
    const result = await browser.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" });
    session.dataset.state = result.connected ? "ready" : result.reason === "stale" ? "error" : "idle";
    state.textContent = result.connected ? "Sesión activa" : result.reason === "stale" ? "Renovación pendiente" : "Sesión no disponible";
    details.textContent = result.connected
      ? `Vigencia local: ${result.expiresInSeconds} s · actualizada hace ${result.ageSeconds} s`
      : result.reason === "stale" ? "Se intentará renovar al usar el reproductor."
      : "Se renueva automáticamente al abrir el reproductor.";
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

renderStatus();
const statusTimer = window.setInterval(() => {
  if (!document.hidden) renderStatus();
}, 1500);
window.addEventListener("pagehide", () => window.clearInterval(statusTimer));
