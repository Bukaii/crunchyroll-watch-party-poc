"use strict";

const api = globalThis.browser || globalThis.chrome;
const copy = globalThis.WATCHPARTY_COPY;
const session = document.querySelector("#session");
const state = document.querySelector("#state");
const details = document.querySelector("#details");
const toggle = document.querySelector("#toggle");
const forget = document.querySelector("#forget");
const version = document.querySelector("#version");

for (const element of document.querySelectorAll("[data-copy]")) {
  const key = element.dataset.copy;
  if (copy[key]) element.textContent = copy[key];
}

version.textContent = `v${api.runtime.getManifest().version}`;
version.setAttribute("aria-label", copy.versionLabel.replace("{version}", api.runtime.getManifest().version));
toggle.setAttribute("aria-label", copy.toggleLabel);

function format(template, values = {}) {
  return template.replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ""));
}

async function renderStatus() {
  try {
    const result = await api.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_STATUS" });
    const enabled = result.enabled !== false;
    toggle.disabled = false;
    toggle.dataset.enabled = String(enabled);
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.textContent = enabled ? copy.pauseAndClear : copy.acceptAndEnable;
    toggle.title = enabled ? copy.pauseAndClearTitle : copy.acceptAndEnableTitle;
    forget.disabled = !enabled;
    forget.title = enabled ? copy.forgetTitleOn : copy.forgetTitleOff;

    const coolingDown = result.cooldownSeconds > 0;
    session.dataset.state = !enabled ? "idle"
      : coolingDown ? "error" : result.connected ? "ready" : result.reason === "stale" ? "error" : "idle";
    state.textContent = !enabled ? copy.stateDisabled
      : coolingDown ? copy.stateCooldown
        : result.connected ? copy.stateConnected : result.reason === "stale" ? copy.stateStale : copy.stateUnavailable;
    const detail = !enabled ? copy.detailDisabled
      : result.connected
        ? format(copy.detailConnected, { expiresInSeconds: result.expiresInSeconds, ageSeconds: result.ageSeconds })
        : result.reason === "stale" ? copy.detailStale : copy.detailUnavailable;
    details.textContent = coolingDown
      ? format(copy.cooldownDetail, { cooldownSeconds: result.cooldownSeconds, detail })
      : detail;
  } catch {
    toggle.disabled = true;
    forget.disabled = true;
    session.dataset.state = "error";
    state.textContent = copy.stateError;
    details.textContent = copy.detailError;
  }
}

forget.addEventListener("click", async () => {
  await api.runtime.sendMessage({ type: "CR_LOCAL_BRIDGE_FORGET" });
  await renderStatus();
});

toggle.addEventListener("click", async () => {
  toggle.disabled = true;
  try {
    await api.runtime.sendMessage({
      type: "CR_LOCAL_BRIDGE_SET_ENABLED",
      enabled: toggle.getAttribute("aria-pressed") !== "true",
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
