"use strict";
(() => {
  const api = globalThis.browser || globalThis.chrome;
  const SOURCE = "watchparty-native-player";
  const EVENTS = ["loadedmetadata","play","playing","pause","seeking","seeked","ended","waiting","stalled","error","emptied","ratechange"];
  let enabled = false, video = null, episodeId = "", observer = null, timer = null, panel = null, ui = null, closed = false, queued = false;

  api.storage.local.get("crunchyrollBridgeEnabled").then(v => { enabled = v.crunchyrollBridgeEnabled === true; if (enabled) start(); }).catch(() => {});
  api.storage.onChanged.addListener((changes, area) => {
    if (area !== "local" || !changes.crunchyrollBridgeEnabled) return;
    enabled = changes.crunchyrollBridgeEnabled.newValue === true;
    if (enabled) { closed = false; start(); } else stop();
  });

  function videos(node) {
    const result = new Set(node.querySelectorAll ? node.querySelectorAll("video") : []);
    for (const el of (node.querySelectorAll ? node.querySelectorAll("*") : []))
      if (el.shadowRoot) for (const item of videos(el.shadowRoot)) result.add(item);
    return [...result];
  }
  function score(v) {
    if (!v.isConnected) return -1;
    const r = v.getBoundingClientRect(), s = getComputedStyle(v);
    const visible = r.width > 80 && r.height > 60 && s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) !== 0;
    return (visible ? r.width*r.height : 0) + (v.readyState >= 1 ? 1e8 : 0) + (v.videoWidth ? 1e7 : 0);
  }
  function time(v) {
    if (!Number.isFinite(v)) return "—";
    const n = Math.max(0, Math.floor(v));
    return String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
  }
  function mount() {
    if (panel || closed || !video) return;
    panel = document.createElement("div");
    panel.id = "watchparty-native-player";
    ui = panel.attachShadow({mode:"open"});
    ui.innerHTML = '<style>:host{all:initial}.panel{position:fixed;right:18px;bottom:18px;z-index:2147483647;width:300px;max-width:calc(100vw - 36px);color:#f1f1f4;background:#101116;border:1px solid #373944;border-radius:7px;box-shadow:0 8px 28px #0009;font:13px/1.45 system-ui,sans-serif}.head{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid #373944}.brand{font-weight:750;letter-spacing:-.04em}.brand span{color:#f47521}.muted{color:#aeb0ba;font-size:11px}.body{padding:10px 12px}.state{margin:0 0 9px}.time{font-variant-numeric:tabular-nums;font-weight:700}.controls{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}button{min-height:34px;border:1px solid #373944;border-radius:4px;background:#1b1c24;color:#f1f1f4;font:inherit;cursor:pointer}button:hover{border-color:#aeb0ba}button:focus-visible{outline:2px solid #f47521;outline-offset:2px}.primary{background:#f47521;border-color:#f47521;color:#101116;font-weight:700}.close{min-height:26px;padding:2px 7px}</style><section class="panel" aria-label="Controles del reproductor nativo"><header class="head"><strong class="brand">watchparty<span>.</span></strong><span class="muted">Crunchyroll · nativo</span><button class="close" id="close" aria-label="Cerrar">×</button></header><div class="body"><p class="state" id="state">Detectando reproductor…</p><div class="controls"><button id="back">−10 s</button><button id="play" class="primary">Play</button><button id="pause">Pausa</button><button id="forward">+10 s</button></div><p class="muted" id="episode">Episodio: identificando…</p></div></section>';
    document.documentElement.appendChild(panel);
    const by = id => ui.getElementById(id);
    by("play").addEventListener("click", play);
    by("pause").addEventListener("click", pause);
    by("back").addEventListener("click", () => seek(-10));
    by("forward").addEventListener("click", () => seek(10));
    by("close").addEventListener("click", () => { closed = true; unmount(); });
    render();
  }
  function unmount() { if (panel) panel.remove(); panel = null; ui = null; }
  function render() {
    if (!ui || !video) return;
    const state = video.error ? "Error del reproductor" : video.ended ? "Episodio finalizado" : video.paused ? "En pausa" : video.readyState < 3 ? "Cargando…" : "Reproduciendo";
    ui.getElementById("state").innerHTML = state + ' <span class="time">' + time(video.currentTime) + " / " + time(video.duration) + "</span>";
    ui.getElementById("episode").textContent = "Episodio: " + (episodeId || "identificación pendiente");
  }
  function onEvent() { render(); }
  function detach() { if (video) for (const e of EVENTS) video.removeEventListener(e,onEvent); video=null; }
  function scan() {
    if (!enabled) return;
    const next = videos(document).sort((a,b)=>score(b)-score(a))[0] || null;
    if (next !== video) {
      detach(); video=next;
      if (video) { for (const e of EVENTS) video.addEventListener(e,onEvent); mount(); }
      else unmount();
    }
    render();
  }
  function schedule() { if (queued) return; queued=true; queueMicrotask(()=>{queued=false;scan();}); }
  async function play() { if (!video) return; try { await video.play(); } catch(e) { if(ui) ui.getElementById("state").textContent="No se pudo reproducir: "+(e?.name||"Error"); } render(); }
  function pause() { if(video) video.pause(); render(); }
  function seek(delta) {
    if(!video) return;
    let start=0, end=Number.isFinite(video.duration)?video.duration:NaN;
    try { if(video.seekable.length){start=video.seekable.start(0);end=video.seekable.end(video.seekable.length-1);} } catch {}
    if(!Number.isFinite(end)||end<=start){if(ui)ui.getElementById("state").textContent="No hay un rango disponible para buscar.";return;}
    const target=Math.min(Math.max(video.currentTime+delta,start),Math.max(start,end-.25));
    try { video.currentTime=target; } catch { if(ui)ui.getElementById("state").textContent="El reproductor rechazó la búsqueda."; }
    render();
  }
  window.addEventListener("message",e=>{
    if(e.source!==window.parent||e.origin!=="https://www.crunchyroll.com")return;
    const d=e.data;
    if(!d||d.source!==SOURCE||d.type!=="EPISODE_CONTEXT"||typeof d.episodeId!=="string"||!/^[A-Za-z0-9_-]{4,64}$/.test(d.episodeId))return;
    episodeId=d.episodeId;render();
  });
  function start() {
    if(observer||!enabled)return;
    observer=new MutationObserver(records=>{if(records.some(r=>!panel||!panel.contains(r.target)))schedule();});
    observer.observe(document.documentElement,{childList:true,subtree:true});
    timer=window.setInterval(scan,1000);
    scan();
    window.parent.postMessage({source:SOURCE,type:"REQUEST_EPISODE_CONTEXT"},"https://www.crunchyroll.com");
  }
  function stop() { if(observer)observer.disconnect();if(timer)clearInterval(timer);observer=null;timer=null;detach();unmount(); }
})();
