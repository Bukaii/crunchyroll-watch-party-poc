"use strict";

const statusBox = document.querySelector("#status");
document.querySelector("#version").textContent = `Versión ${browser.runtime.getManifest().version} · localhost 8080 y 8081`;

async function renderStatus() {
  try {
    const result = await browser.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" });
    if (!result.connected) {
      statusBox.textContent = result.reason === "stale"
        ? "La sesión temporal caducó. El próximo playback intentará renovarla desde la sesión oficial."
        : "Aún no se ha observado una solicitud autenticada. Abre Crunchyroll en otra pestaña e inicia sesión; no hace falta abrir F12.";
      return;
    }
    statusBox.textContent = `Sesión temporal disponible.\nObservada hace ${result.ageSeconds} s.\nVigencia local restante: ${result.expiresInSeconds} s.\nSe elimina al cerrar el navegador o al pulsar Olvidar.`;
  } catch {
    statusBox.textContent = "No se pudo leer el estado temporal de la extensión.";
  }
}

document.querySelector("#forget").addEventListener("click", async () => {
    await browser.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_FORGET" });
  await renderStatus();
});

renderStatus();
