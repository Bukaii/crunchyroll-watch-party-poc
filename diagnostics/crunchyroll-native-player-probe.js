// Prueba manual de Fase 1 — Crunchyroll Native Player
// Uso: abre un episodio en Crunchyroll, abre DevTools > Consola y pega este archivo.
// La herramienta no hace solicitudes de red ni lee URLs multimedia, cookies o credenciales.
// Los controles solo se ejecutan cuando se pulsa un botón del panel.
(() => {
  "use strict";

  const HOST_ID = "cr-native-player-probe";
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    existing.remove();
    console.info("[CR Native Probe] Panel anterior cerrado.");
  }

  const host = document.createElement("div");
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  shadow.innerHTML = `
    <style>
      :host { all: initial; }
      .panel { position: fixed; right: 18px; bottom: 18px; z-index: 2147483647; width: 360px; max-width: calc(100vw - 36px); max-height: min(66vh, 560px); overflow: auto; color: #f4f4f5; background: #18181b; border: 1px solid #52525b; border-radius: 10px; box-shadow: 0 8px 32px #0009; font: 12px/1.45 system-ui, sans-serif; }
      header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:10px 12px; border-bottom:1px solid #3f3f46; font-weight:700; }
      header small { color:#a1a1aa; font-weight:400; }
      main { padding:10px 12px; }
      .status { white-space:pre-wrap; overflow-wrap:anywhere; color:#d4d4d8; margin-bottom:10px; }
      .controls { display:grid; grid-template-columns:repeat(3,1fr); gap:6px; }
      button { border:1px solid #52525b; border-radius:6px; padding:7px 8px; color:#fafafa; background:#27272a; font:inherit; cursor:pointer; }
      button:hover { background:#3f3f46; }
      button:focus-visible { outline:2px solid #f97316; outline-offset:2px; }
      .primary { background:#c2410c; border-color:#ea580c; }
      .primary:hover { background:#ea580c; }
      .events { margin:10px 0 0; padding:8px 0 0 18px; border-top:1px solid #3f3f46; color:#a1a1aa; max-height:150px; overflow:auto; }
      .events li { margin:2px 0; overflow-wrap:anywhere; }
      .foot { margin-top:8px; color:#71717a; font-size:11px; }
    </style>
    <section class="panel" role="region" aria-label="Diagnóstico del reproductor Crunchyroll">
      <header><span>Diagnóstico del reproductor</span><small>prueba local</small></header>
      <main>
        <div class="status" id="status">Buscando elementos de vídeo…</div>
        <div class="controls">
          <button id="scan">Detectar</button>
          <button id="play" class="primary">Reproducir</button>
          <button id="pause">Pausar</button>
          <button id="back">−10 s</button>
          <button id="forward">+10 s</button>
          <button id="close">Cerrar</button>
        </div>
        <ol class="events" id="events"></ol>
        <div class="foot">No lee ni muestra URLs multimedia, cookies, tokens ni datos de licencia. No realiza solicitudes de red.</div>
      </main>
    </section>`;
  document.documentElement.appendChild(host);

  const $ = (id) => shadow.getElementById(id);
  const statusNode = $("status");
  const eventsNode = $("events");
  let activeVideo = null;
  let videoCount = 0;
  let observer = null;
  let refreshTimer = null;
  let lastPath = location.pathname;
  let scanQueued = false;
  const attachedEvents = ["loadedmetadata", "play", "playing", "pause", "seeking", "seeked", "ended", "waiting", "stalled", "error", "emptied", "ratechange"];

  function episodeFromPath(path) {
    const match = path.match(/(?:^|\/)watch\/([A-Za-z0-9_-]+)/i);
    return match ? match[1] : "no detectado en URL";
  }

  function collectVideos(root) {
    const found = new Set(root.querySelectorAll ? root.querySelectorAll("video") : []);
    const elements = root.querySelectorAll ? root.querySelectorAll("*") : [];
    for (const element of elements) {
      if (element.shadowRoot) {
        for (const video of collectVideos(element.shadowRoot)) found.add(video);
      }
    }
    return [...found];
  }

  function scoreVideo(video) {
    if (!video.isConnected) return -1;
    const rect = video.getBoundingClientRect();
    const style = getComputedStyle(video);
    const visible = rect.width > 80 && rect.height > 60 && style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) !== 0;
    const area = Math.max(0, rect.width) * Math.max(0, rect.height);
    return (visible ? area : 0) + (video.readyState >= HTMLMediaElement.HAVE_METADATA ? 1e8 : 0) + (video.videoWidth > 0 ? 1e7 : 0);
  }

  function formatTime(value) {
    if (!Number.isFinite(value)) return "n/d";
    const seconds = Math.max(0, Math.floor(value));
    return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  }

  function logEvent(name) {
    const video = activeVideo;
    const time = video ? formatTime(video.currentTime) : "sin vídeo";
    const item = document.createElement("li");
    item.textContent = `${new Date().toLocaleTimeString()} · ${name} · ${time}`;
    eventsNode.prepend(item);
    while (eventsNode.children.length > 10) eventsNode.lastElementChild.remove();
  }

  function detachVideo() {
    if (!activeVideo) return;
    for (const name of attachedEvents) activeVideo.removeEventListener(name, onVideoEvent);
    activeVideo = null;
  }

  function onVideoEvent(event) {
    logEvent(event.type);
    renderStatus();
  }

  function renderStatus() {
    const video = activeVideo;
    const lines = [
      `Página: ${location.host}${location.pathname}`,
      `ID de episodio (URL): ${episodeFromPath(location.pathname)}`,
      `Elementos <video> detectados: ${videoCount}`,
    ];
    if (video) {
      let seekable = 0;
      try { seekable = video.seekable.length; } catch {}
      lines.push(
        `Vídeo seleccionado: ${video.isConnected ? "conectado" : "desconectado"}`,
        `Estado: ${video.paused ? "pausado" : "reproduciendo"} · readyState=${video.readyState} · networkState=${video.networkState}`,
        `Tiempo: ${formatTime(video.currentTime)} / ${formatTime(video.duration)}`,
        `Dimensiones: ${video.videoWidth || 0}×${video.videoHeight || 0} · playbackRate=${video.playbackRate}`,
        `Rangos seekable: ${seekable} · error=${video.error ? video.error.code : "ninguno"}`
      );
    } else {
      lines.push("No se encontró un elemento <video> accesible en el documento ni en shadow roots abiertos.");
    }
    statusNode.textContent = lines.join("\n");
  }

  function scan() {
    const videos = collectVideos(document);
    videoCount = videos.length;
    const next = videos.sort((a, b) => scoreVideo(b) - scoreVideo(a))[0] || null;
    if (next !== activeVideo) {
      detachVideo();
      activeVideo = next;
      if (activeVideo) {
        for (const name of attachedEvents) activeVideo.addEventListener(name, onVideoEvent);
        logEvent("video seleccionado");
      }
    }
    renderStatus();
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
    if (!activeVideo) return logEvent("sin vídeo para reproducir");
    try {
      await activeVideo.play();
      logEvent("play() aceptado");
    } catch (error) {
      logEvent(`play() rechazado: ${error?.name || "Error"}`);
    }
    renderStatus();
  }

  function pause() {
    if (!activeVideo) return logEvent("sin vídeo para pausar");
    activeVideo.pause();
    renderStatus();
  }

  function seekBy(delta) {
    const video = activeVideo;
    if (!video) return logEvent("sin vídeo para buscar");
    let lower = 0;
    let upper = Number.isFinite(video.duration) ? video.duration : NaN;
    try {
      if (video.seekable.length) {
        lower = video.seekable.start(0);
        upper = video.seekable.end(video.seekable.length - 1);
      }
    } catch {}
    if (!Number.isFinite(upper) || upper <= lower) return logEvent("posición no seekable");
    const target = Math.min(Math.max(video.currentTime + delta, lower), Math.max(lower, upper - 0.25));
    try {
      video.currentTime = target;
      logEvent(`búsqueda solicitada ${delta > 0 ? "+" : ""}${delta}s`);
    } catch (error) {
      logEvent(`búsqueda rechazada: ${error?.name || "Error"}`);
    }
    renderStatus();
  }

  $("scan").addEventListener("click", scan);
  $("play").addEventListener("click", play);
  $("pause").addEventListener("click", pause);
  $("back").addEventListener("click", () => seekBy(-10));
  $("forward").addEventListener("click", () => seekBy(10));
  $("close").addEventListener("click", () => {
    if (observer) observer.disconnect();
    if (refreshTimer) clearInterval(refreshTimer);
    detachVideo();
    host.remove();
  });

  observer = new MutationObserver((records) => {
    if (records.some((record) => !host.contains(record.target))) scheduleScan();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
  refreshTimer = setInterval(() => {
    if (location.pathname !== lastPath) {
      lastPath = location.pathname;
      logEvent("cambio de ruta");
      scan();
    } else if (!activeVideo?.isConnected) {
      scan();
    } else {
      renderStatus();
    }
  }, 750);

  scan();
  console.info("[CR Native Probe] Activo. Solo inspecciona el elemento de vídeo y ejecuta controles locales tras pulsar sus botones.");
})();