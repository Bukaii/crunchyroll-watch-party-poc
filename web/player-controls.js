(() => {
  const shell = document.querySelector('#player-shell');
  const video = document.querySelector('#video');
  const startButton = document.querySelector('#start');
  const centerPlay = document.querySelector('#center-play');
  const controls = document.querySelector('#player-controls');
  const playToggle = document.querySelector('#play-toggle');
  const skipBack = document.querySelector('#skip-back');
  const skipForward = document.querySelector('#skip-forward');
  const muteToggle = document.querySelector('#mute-toggle');
  const seek = document.querySelector('#seek');
  const volume = document.querySelector('#volume');
  const volumePercent = document.querySelector('#volume-percent');
  const timeDisplay = document.querySelector('#time-display');
  const fullscreenToggle = document.querySelector('#fullscreen-toggle');
  const soloViewToggle = document.querySelector('#solo-view-toggle');
  let idleTimer = 0;
  let lastVolume = 1;
  let scrubbing = false;
  let sourcePending = true;
  let roomInterfaceReady = false;
  let roomInterfaceDuration = 0;
  let roomPlayhead = 0;
  let roomPlaybackState = 'paused';
  let roomPlaybackUpdatedAt = Date.now();
  let roomPlaybackRate = 1;

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    const value = Math.floor(seconds);
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor(value % 3600 / 60);
    const rest = String(value % 60).padStart(2, '0');
    return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
  }

  function currentRoomPlayhead() {
    if (roomPlaybackState !== 'playing') return roomPlayhead;
    return Math.max(0, roomPlayhead + Math.max(0, (Date.now() - roomPlaybackUpdatedAt) / 1000) * roomPlaybackRate);
  }

  function syncTime(previewTime) {
    const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const duration = mediaDuration || roomInterfaceDuration;
    const current = previewTime ?? (mediaDuration ? video.currentTime : roomInterfaceReady ? currentRoomPlayhead() : video.currentTime);
    const canSeek = Boolean(mediaDuration || (roomInterfaceReady && roomInterfaceDuration));
    timeDisplay.textContent = `${formatTime(current)} / ${duration ? formatTime(duration) : '--:--'}`;
    seek.disabled = !canSeek;
    skipBack.disabled = !canSeek;
    skipForward.disabled = !canSeek;
    if (!scrubbing && previewTime === undefined) seek.value = duration ? String(Math.round(current / duration * 1000)) : '0';
    seek.style.setProperty('--range-progress', `${Number(seek.value) / 10}%`);
    seek.setAttribute('aria-valuetext', `${formatTime(current)} de ${formatTime(duration)}`);
  }

  function syncPlayback() {
    const mediaReady = !sourcePending && video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0;
    const interfaceReady = roomInterfaceReady || mediaReady;
    const playing = mediaReady ? (!video.paused && !video.ended) : roomInterfaceReady && roomPlaybackState === 'playing';
    const canControl = mediaReady || roomInterfaceReady;
    controls.hidden = !interfaceReady;
    centerPlay.hidden = !interfaceReady || playing;
    soloViewToggle.hidden = !interfaceReady;
    playToggle.dataset.playing = String(playing);
    playToggle.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    playToggle.disabled = !canControl;
    centerPlay.disabled = !canControl;
    scheduleIdle();
  }

  function markMediaPending() {
    sourcePending = true;
    syncPlayback();
  }

  function syncVolume() {
    const muted = video.muted || video.volume === 0;
    muteToggle.dataset.muted = String(muted);
    muteToggle.setAttribute('aria-label', muted ? 'Activar sonido' : 'Silenciar');
    volume.value = muted ? '0' : String(video.volume);
    volume.style.setProperty('--range-progress', `${Number(volume.value) * 100}%`);
    volumePercent.textContent = `${Math.round(Number(volume.value) * 100)}%`;
    volume.setAttribute('aria-valuetext', volumePercent.textContent);
    if (video.volume > 0) lastVolume = video.volume;
  }

  function isPlaybackActive() {
    const mediaReady = !sourcePending && video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0;
    return mediaReady
      ? !video.paused && !video.ended
      : roomInterfaceReady && roomPlaybackState === 'playing';
  }

  function scheduleIdle(delay = 2800) {
    window.clearTimeout(idleTimer);
    idleTimer = window.setTimeout(() => {
      const keyboardFocusedButton = controls.querySelector('button:focus-visible') || centerPlay.matches(':focus-visible');
      if (keyboardFocusedButton) return;
      const idle = isPlaybackActive();
      if (idle) {
        controls.classList.add('is-idle');
        centerPlay.classList.add('is-idle');
        soloViewToggle.classList.add('is-idle');
      } else {
        controls.classList.remove('is-idle');
        centerPlay.classList.remove('is-idle');
        soloViewToggle.classList.remove('is-idle');
      }
      if (document.fullscreenElement === shell) shell.classList.toggle('cursor-idle', idle);
    }, delay);
  }

  function revealControls() {
    controls.classList.remove('is-idle');
    centerPlay.classList.remove('is-idle');
    shell.classList.remove('cursor-idle');
    soloViewToggle.classList.remove('is-idle');
    scheduleIdle();
  }

  async function togglePlayback() {
    const mediaReady = !sourcePending && video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0;
    if (roomInterfaceReady && !mediaReady) {
      const action = roomPlaybackState === 'playing' ? 'pause' : 'play';
      const playhead = currentRoomPlayhead();
      window.dispatchEvent(new CustomEvent('watchparty:remote-control', { detail: { action, playhead } }));
      roomPlaybackState = action === 'play' ? 'playing' : 'paused';
      roomPlayhead = playhead;
      roomPlaybackUpdatedAt = Date.now();
      syncPlayback();
      return;
    }
    if (!video.currentSrc && video.readyState === 0) {
      startButton.click();
      return;
    }
    if (video.paused) {
      try { await video.play(); } catch { /* La POC muestra el error de carga en su diagnóstico. */ }
    } else video.pause();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === shell) await document.exitFullscreen();
      else await shell.requestFullscreen();
    } catch { /* El navegador puede rechazar pantalla completa fuera de un gesto del usuario. */ }
  }
  function seekBy(seconds) {
    const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const duration = mediaDuration || roomInterfaceDuration;
    if (!duration) return;
    if (roomInterfaceReady && !mediaDuration) {
      const playhead = Math.max(0, Math.min(duration, currentRoomPlayhead() + seconds));
      window.dispatchEvent(new CustomEvent('watchparty:remote-control', { detail: { action: 'seek', playhead } }));
      roomPlayhead = playhead;
      roomPlaybackUpdatedAt = Date.now();
      syncTime();
      return;
    }
    if (mediaDuration) video.currentTime = Math.max(0, Math.min(duration, video.currentTime + seconds));
  }

  centerPlay.addEventListener('click', togglePlayback);
  playToggle.addEventListener('click', togglePlayback);
  skipBack.addEventListener('click', () => seekBy(-10));
  skipForward.addEventListener('click', () => seekBy(10));
  video.addEventListener('click', togglePlayback);
  window.addEventListener('watchparty:interface-ready', (event) => {
    roomInterfaceReady = true;
    roomInterfaceDuration = Number.isFinite(event.detail?.duration) ? Math.max(0, event.detail.duration) : 0;
    sourcePending = false;
    muteToggle.disabled = true;
    volume.disabled = true;
    syncTime();
    syncPlayback();
  });
  window.addEventListener('watchparty:playback-update', (event) => {
    const state = event.detail || {};
    roomPlayhead = Number.isFinite(state.playhead) ? Math.max(0, state.playhead) : roomPlayhead;
    roomPlaybackState = state.state === 'playing' ? 'playing' : 'paused';
    roomPlaybackUpdatedAt = Number.isFinite(state.updatedAt) ? state.updatedAt : Date.now();
    roomPlaybackRate = Number.isFinite(state.playbackRate) && state.playbackRate > 0 ? state.playbackRate : 1;
    syncTime();
    syncPlayback();
  });
  window.setInterval(() => {
    if (roomInterfaceReady && roomPlaybackState === 'playing') syncTime();
  }, 250);
  video.addEventListener('play', () => { soloViewToggle.classList.remove('is-idle'); syncPlayback(); });
  video.addEventListener('pause', () => { soloViewToggle.classList.remove('is-idle'); syncPlayback(); });
  video.addEventListener('ended', syncPlayback);
  video.addEventListener('loadstart', markMediaPending);
  video.addEventListener('emptied', markMediaPending);
  video.addEventListener('loadedmetadata', () => {
    sourcePending = false;
    syncTime();
    syncPlayback();
  });
  video.addEventListener('loadeddata', syncPlayback);
  video.addEventListener('error', markMediaPending);
  video.addEventListener('durationchange', () => syncTime());
  video.addEventListener('timeupdate', () => { if (!scrubbing) syncTime(); });
  video.addEventListener('volumechange', syncVolume);
  new MutationObserver(syncPlayback).observe(startButton, { attributes: true, attributeFilter: ['disabled'] });

  seek.addEventListener('pointerdown', () => { scrubbing = true; revealControls(); });
  seek.addEventListener('input', () => {
    const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const duration = mediaDuration || roomInterfaceDuration;
    syncTime(duration * Number(seek.value) / 1000);
  });
  seek.addEventListener('change', () => {
    const mediaDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
    const duration = mediaDuration || roomInterfaceDuration;
    const target = duration * Number(seek.value) / 1000;
    if (mediaDuration) video.currentTime = target;
    else if (roomInterfaceReady && duration) {
      window.dispatchEvent(new CustomEvent('watchparty:remote-control', { detail: { action: 'seek', playhead: target } }));
      roomPlayhead = target;
      roomPlaybackUpdatedAt = Date.now();
    }
    scrubbing = false;
    syncTime();
  });
  seek.addEventListener('pointercancel', () => { scrubbing = false; syncTime(); });
  muteToggle.addEventListener('click', () => {
    if (video.muted || video.volume === 0) {
      video.volume = lastVolume || 1;
      video.muted = false;
    } else video.muted = true;
    syncVolume();
  });
  volume.addEventListener('input', () => {
    video.volume = Number(volume.value);
    video.muted = false;
    syncVolume();
  });
  fullscreenToggle.addEventListener('click', toggleFullscreen);
  soloViewToggle.addEventListener('click', () => {
    const enabled = document.body.classList.toggle('solo-view');
    soloViewToggle.setAttribute('aria-pressed', String(enabled));
    soloViewToggle.querySelector('span').textContent = enabled ? 'Mostrar interfaz' : 'Solo vídeo';
    soloViewToggle.title = enabled ? 'Volver a mostrar toda la interfaz' : 'Ocultar toda la interfaz';
    revealControls();
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreenToggle.setAttribute('aria-label', document.fullscreenElement === shell ? 'Salir de pantalla completa' : 'Pantalla completa');
    const focusedControl = controls.querySelector('button:focus:not(:focus-visible)');
    focusedControl?.blur();
    revealControls();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target instanceof Element && event.target.closest('input, textarea, select, button, a, [contenteditable="true"]')) return;
    if (!(Number.isFinite(video.duration) && video.duration > 0) && !(roomInterfaceReady && roomInterfaceDuration > 0)) return;
    event.preventDefault();
    seekBy(event.key === 'ArrowRight' ? 10 : -10);
    revealControls();
  });
  shell.addEventListener('pointermove', revealControls);
  shell.addEventListener('pointerleave', () => scheduleIdle());
  shell.addEventListener('focusin', revealControls);

  video.removeAttribute('controls');
  controls.hidden = true;
  centerPlay.hidden = true;
  syncTime();
  syncVolume();
  syncPlayback();
})();
