"use strict";

(() => {
  const api = globalThis.browser || globalThis.chrome;
  const EPISODE_PATH = /^(?:\/[a-z]{2}(?:-[a-z0-9]{2,3})?)?\/watch\/([A-Za-z0-9_-]+)/i;
  const EVENT_NAMES = ["loadedmetadata", "durationchange", "timeupdate", "play", "playing", "pause", "waiting", "seeking", "seeked", "ended", "ratechange"];
  let video = null;
  let observer = null;
  let lastFingerprint = "";
  let started = false;

  function episodeIdFromLocation() {
    return location.pathname.match(EPISODE_PATH)?.[1] || "";
  }

  function snapshot() {
    if (!video || !video.isConnected) return null;
    const currentTime = Number(video.currentTime);
    const duration = Number(video.duration);
    const playbackRate = Number(video.playbackRate);
    return {
      episodeId: episodeIdFromLocation(),
      title: String(document.title || "").slice(0, 240),
      poster: typeof video.poster === "string" ? video.poster.slice(0, 2048) : "",
      paused: Boolean(video.paused),
      ended: Boolean(video.ended),
      currentTime: Number.isFinite(currentTime) && currentTime >= 0 ? currentTime : 0,
      duration: Number.isFinite(duration) && duration >= 0 ? duration : 0,
      playbackRate: Number.isFinite(playbackRate) && playbackRate > 0 ? playbackRate : 1,
      readyState: Number.isInteger(video.readyState) ? video.readyState : 0,
      width: Number.isFinite(video.videoWidth) ? video.videoWidth : 0,
      height: Number.isFinite(video.videoHeight) ? video.videoHeight : 0,
      observedAt: Date.now(),
    };
  }

  function publish(force = false) {
    const value = snapshot();
    if (!value) return;
    const { observedAt, ...stableValue } = value;
    const fingerprint = JSON.stringify({ ...stableValue, currentTime: Math.floor(value.currentTime) });
    if (!force && fingerprint === lastFingerprint) return;
    lastFingerprint = fingerprint;
    void api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_UPDATE", snapshot: value }).catch(() => {});
  }

  function handleNavigation() {
    publish();
  }

  function detachVideo() {
    if (!video) return;
    for (const name of EVENT_NAMES) video.removeEventListener(name, publish);
    video = null;
  }

  function attachVideo() {
    const candidate = document.querySelector("video");
    if (candidate === video) {
      publish();
      return;
    }
    const hadVideo = Boolean(video);
    detachVideo();
    if (!candidate) {
      if (hadVideo) void api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_CLEAR" }).catch(() => {});
      return;
    }
    video = candidate;
    for (const name of EVENT_NAMES) video.addEventListener(name, publish);
    publish(true);
  }

  function stop() {
    if (!started) return;
    started = false;
    detachVideo();
    observer?.disconnect();
    observer = null;
    window.removeEventListener("popstate", handleNavigation);
    window.removeEventListener("hashchange", handleNavigation);
  }

  function start() {
    if (started) return;
    started = true;
    attachVideo();
    if (typeof MutationObserver === "function" && document.documentElement) {
      observer = new MutationObserver(attachVideo);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    }
    window.addEventListener("popstate", handleNavigation);
    window.addEventListener("hashchange", handleNavigation);
    window.addEventListener("pagehide", () => {
      void api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_CLEAR" }).catch(() => {});
      detachVideo();
      observer?.disconnect();
    }, { once: true });
  }

  async function requestPermissionAndStart() {
    try {
      const permission = await api.runtime.sendMessage({ type: "CR_NATIVE_PLAYER_MONITOR_PERMISSION" });
      if (!permission?.enabled) return;
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", start, { once: true });
      } else {
        start();
      }
    } catch {
      // No se inicia la observación si el background no confirma la activación.
    }
  }

  api.runtime.onMessage.addListener((message) => {
    if (message?.type === "CR_NATIVE_PLAYER_START") void requestPermissionAndStart();
    if (message?.type === "CR_NATIVE_PLAYER_STOP") stop();
  });
  void requestPermissionAndStart();
})();
