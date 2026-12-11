// Diagnóstico temporal de Fase 1. No forma parte de extension/firefox ni extension/chrome.
(() => {
  "use strict";

  const PANEL_ID = "cr-native-probe-panel";
  if (document.getElementById(PANEL_ID)) return;

  const events = ["loadedmetadata", "play", "playing", "pause", "seeking", "seeked", "ended", "waiting", "stalled", "error", "emptied", "ratechange"];
  let selected = null;
  let observer = null;
  let timer = null;
  let scanQueued = false;
  let videoCount = 0;
  let episodeId = "no recibido";
  let lastPath = location.pathname;
  let lastBroadcastAt = 0;

  const host = document.createElement("div");
  host.id = PANEL_ID;
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML =
    '<style>' +
    '.panel{position:fixed;right:16px;bottom:16px;z-index:2147483647;width:340px;max-width:calc(100vw - 32px);max-height:55vh;overflow:auto;box-sizing:border-box;padding:12px;color:#f4f4f5;background:#18181b;border:1px solid #52525b;border-radius:9px;box-shadow:0 8px 30px #0009;font:12px/1.45 system-ui,sans-serif}' +
    '.head{display:flex;justify-content:space-between;gap:8px;align-items:center;font-weight:700;margin-bottom:8px}.head small,.foot{color:#a1a1aa;font-weight:400}' +
    '.status{white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 9px;color:#e4e4e7}.controls{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}' +
    'button{padding:7px 5px;border:1px solid #52525b;border-radius:5px;background:#27272a;color:#fafafa;font:inherit;cursor:pointer}button:hover{background:#3f3f46}' +
    'button:focus-visible{outline:2px solid #f97316;outline-offset:2px}.primary{background:#c2410c;border-color:#ea580c}' +
    '.events{margin:9px 0 0;padding:8px 0 0 18px;border-top:1px solid #3f3f46;color:#a1a1aa;max-height:105px;overflow:auto}.events li{margin:2px 0;overflow-wrap:anywhere}.foot{margin-top:8px;font-size:10px}' +
    '</style><section class="panel" role="region" aria-label="Diagnóstico local del reproductor">' +
    '<div class="head"><span>Diagnóstico del reproductor</span><small>local · Fase 1</small></div>' +
    '<pre class="status" id="status">Buscando vídeo…</pre><div class="controls">' +
    '<button id="scan">Detectar</button><button class="primary" id="play">Reproducir</button><button id="pause">Pausar</button>' +
    '<button id="back">−10 s</button><button id="forward">+10 s</button><button id="close">Cerrar</button></div>' +
    '<ol class="events" id="events"></ol><div class="foot">Solo inspecciona y controla el vídeo de este frame. Sin red, credenciales, cookies, licencias ni URLs multimedia.</div></section>';

  const byId = (id) => root.getElementById(id);
  const status = byId("status");
  const eventList = byId("events");

  function videosIn(node) {
    const result = new Set(node.querySelectorAll ? node.querySelectorAll("video") : []);
    for (const element of (node.querySelectorAll ? node.querySelectorAll("*") : [])) {
      if (element.shadowRoot) {
        for (const video of videosIn(element.shadowRoot)) result.add(video);
      }
    }
    return [...result];
  }

  function score(video) {
    if (!video.isConnected) return -1;
    const rect = video.getBoundingClientRect();
    const style = getComputedStyle(video);
    const visible = rect.width > 80 && rect.height > 60 && style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0;
    return (visible ? rect.width * rect.height : 0)
      + (video.readyState >= HTMLMediaElement.HAVE_METADATA ? 1e8 : 0)
      + (video.videoWidth > 0 ? 1e7 : 0);
  }

  function formatTime(value) {
    if (!Number.isFinite(value)) return "n/d";
    const seconds = Math.max(0, Math.floor(value));
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  }

  function record(name) {
    const item = document.createElement("li");
    item.textContent = new Date().toLocaleTimeString() + " · " + name + " · " + (selected ? formatTime(selected.currentTime) : "sin vídeo");
    eventList.prepend(item);
    while (eventList.children.length > 8) eventList.lastElementChild.remove();
  }

  function onMediaEvent(event) {
    record(event.type);
    render();
  }

  function detach() {
    if (!selected) return;
    for (const name of events) selected.removeEventListener(name, onMediaEvent);
    selected = null;
  }

  function episodeFromPath(path) {
    const match = path.match(/(?:^|\/)watch\/([A-Za-z0-9_-]{4,64})(?:\/|$)/i);
    return match ? match[1] : "no detectado en URL";
  }

  function render() {
    const lines = [
      "Frame: " + (window === window.top ? "página principal" : "iframe"),
      "Episodio: " + (window === window.top ? episodeFromPath(location.pathname) : episodeId),
      "Origen: " + location.origin,
      "Ruta: " + location.pathname,
      "Vídeos detectados en este frame: " + videoCount
    ];

    if (selected) {
      let seekable = 0;
      try { seekable = selected.seekable.length; } catch {}
      lines.push(
        "Seleccionado: " + (selected.isConnected ? "conectado" : "desconectado"),
        "Estado: " + (selected.paused ? "pausado" : "reproduciendo") + " · readyState=" + selected.readyState,
        "Tiempo: " + formatTime(selected.currentTime) + " / " + formatTime(selected.duration),
        "Vídeo: " + (selected.videoWidth || 0) + "×" + (selected.videoHeight || 0) + " · velocidad=" + selected.playbackRate,
        "Rangos seekable: " + seekable + " · error=" + (selected.error ? selected.error.code : "ninguno")
      );
    } else {
      lines.push("Este frame no contiene un elemento video accesible. Si el vídeo está en un iframe, el diagnóstico debe aparecer dentro de ese frame.");
    }
    status.textContent = lines.join("\n");
  }

  function publishEpisodeContext() {
    if (window !== window.top) return;
    const id = episodeFromPath(location.pathname);
    if (id === "no detectado en URL") return;
    const now = Date.now();
    if (location.pathname === lastPath && now - lastBroadcastAt < 2000) return;
    lastPath = location.pathname;
    lastBroadcastAt = now;
    const message = { source: "cr-native-probe", type: "EPISODE_CONTEXT", episodeId: id };
    for (let index = 0; index < window.frames.length; index++) {
      try { window.frames[index].postMessage(message, "*"); } catch {}
    }
  }

  if (window !== window.top) {
    window.addEventListener("message", (event) => {
      if (event.source !== window.parent || !/^https:\/\/([a-z0-9-]+\.)*crunchyroll\.com$/i.test(event.origin)) return;
      const data = event.data;
      if (!data || data.source !== "cr-native-probe" || data.type !== "EPISODE_CONTEXT") return;
      if (typeof data.episodeId !== "string" || !/^[A-Za-z0-9_-]{4,64}$/.test(data.episodeId)) return;
      episodeId = data.episodeId;
      render();
    });
  }

  function scan() {
    const candidates = videosIn(document);
    videoCount = candidates.length;
    const next = candidates.sort((a, b) => score(b) - score(a))[0] || null;
    if (next !== selected) {
      detach();
      selected = next;
      if (selected) {
        for (const name of events) selected.addEventListener(name, onMediaEvent);
        record("vídeo seleccionado");
      }
    }
    render();
  }

  function scheduleScan() {
    if (scanQueued) return;
    scanQueued = true;
    queueMicrotask(() => {
      scanQueued = false;
      scan();
    });
  }

  async function play() {
    if (!selected) return record("no hay vídeo seleccionado");
    try {
      await selected.play();
      record("play() aceptado");
    } catch (error) {
      record("play() rechazado: " + (error && error.name || "Error"));
    }
    render();
  }

  function pause() {
    if (!selected) return record("no hay vídeo seleccionado");
    selected.pause();
    render();
  }

  function seek(delta) {
    if (!selected) return record("no hay vídeo seleccionado");
    let start = 0;
    let end = Number.isFinite(selected.duration) ? selected.duration : NaN;
    try {
      if (selected.seekable.length) {
        start = selected.seekable.start(0);
        end = selected.seekable.end(selected.seekable.length - 1);
      }
    } catch {}
    if (!Number.isFinite(end) || end <= start) return record("el vídeo no ofrece un rango seekable");
    const target = Math.min(Math.max(selected.currentTime + delta, start), Math.max(start, end - 0.25));
    try {
      selected.currentTime = target;
      record("búsqueda solicitada " + (delta > 0 ? "+" : "") + delta + "s");
    } catch (error) {
      record("búsqueda rechazada: " + (error && error.name || "Error"));
    }
    render();
  }

  byId("scan").addEventListener("click", scan);
  byId("play").addEventListener("click", play);
  byId("pause").addEventListener("click", pause);
  byId("back").addEventListener("click", () => seek(-10));
  byId("forward").addEventListener("click", () => seek(10));
  byId("close").addEventListener("click", () => {
    if (observer) observer.disconnect();
    if (timer) clearInterval(timer);
    detach();
    host.remove();
  });

  document.documentElement.appendChild(host);
  observer = new MutationObserver((records) => {
    if (records.some((record) => !host.contains(record.target))) scheduleScan();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  timer = setInterval(() => {
    if (window === window.top) publishEpisodeContext();
    if (!selected || !selected.isConnected) scan();
    else render();
  }, 750);
  publishEpisodeContext();
  scan();
  console.info("[CR Native Probe] Diagnóstico local activo; frame:", window === window.top ? "top" : location.origin);
})();
