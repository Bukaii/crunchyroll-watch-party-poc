(() => {
  const statusBox = document.querySelector('#status');
  const playbackState = document.querySelector('#playback-state');
  const logPanel = document.querySelector('.log-panel');
  const roomBadge = document.querySelector('#room-badge');
  const catalogPickersContainer = document.querySelector('.catalog-pickers');
  const headerSearchForm = document.querySelector('#episode-search');
  const video = document.querySelector('#video');
  const playerShell = document.querySelector('#player-shell');
  const startButton = document.querySelector('#start');
  const episodeInput = document.querySelector('#episode');
  const currentTitle = document.querySelector('#current-title');
  const episodeCurrent = document.querySelector('#episode-current');
  const episodeListCount = document.querySelector('#episode-list-count');
  const episodeNumberGrid = document.querySelector('#episode-picker-options');
  const searchResults = document.querySelector('#search-results');
  const seasonPicker = document.querySelector('#season-picker');
  const episodePicker = document.querySelector('#episode-picker');
  const catalogPickers = [
    { select: seasonPicker, trigger: document.querySelector('#season-picker-trigger'), list: document.querySelector('#season-picker-options') },
  ];
  const audioSelect = document.querySelector('#audio-track');
  const textSelect = document.querySelector('#text-track');
  const qualitySelect = document.querySelector('#quality-track');
  const trackStatus = document.querySelector('#track-status');
  const qualityStatus = document.querySelector('#quality-status');
  const appShell = document.querySelector('.app-shell');
  const chatStatus = document.querySelector('#chat-status');
  const chatParticipantCount = document.querySelector('#chat-participant-count');
  const syncDrift = document.querySelector('#sync-drift');
  const chatLog = document.querySelector('#chat-log');
  const chatForm = document.querySelector('#chat-form');
  const chatInput = document.querySelector('#chat-input');
  let sessionKey = '';
  let player = null;
  let currentEpisodeId = '';
  let audioTracks = [];
  let textTracks = [];
  let audioVersions = [];
  let subtitleCatalog = [];
  const externalTextTracks = new Map();
  const subtitleObjectUrls = new Set();
  let licenseResponses = 0;
  let localMediaCacheHitLogged = false;
  let lastLicenseFormat = 'todavía no recibida';
  const pending = new Map();
  const requestKinds = new Map();
  let currentPhase = 'playback de Crunchyroll';
  let audioSwitching = false;
  let qualityMode = 'max';
  let qualityMonitorTimer = 0;
  let roomCatalogPublishTimer = 0;
  let lastPublishedRoomQualitySignature = '';
  let searchTimer = 0;
  let selectedEpisodeId = '';
  let selectedSeries = null;
  const PROGRESS_SAMPLE_MS = 30_000;
  const PROGRESS_FIRST_SAVE_SECONDS = 120;
  const PROGRESS_SAVE_INTERVAL_SECONDS = 600;
  const PROGRESS_EVENT_MIN_DELTA_SECONDS = 15;
  const RELOAD_PLAYHEAD_KEY = 'watchparty.reload-playhead.v1';
  let reloadPlayhead = readReloadPlayhead();
  let reloadPlayheadRestoreStarted = false;
  let activeProgressEpisodeId = '';
  let progressSubmittedPosition = 0;
  let progressPending = false;
  let progressRequestInFlight = false;
  let progressCompletedEpisodeId = '';
  let progressTrackingEnabled = true;
  function readReloadPlayhead() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(RELOAD_PLAYHEAD_KEY) || 'null');
      if (!saved || !/^[A-Z0-9]{8,16}$/.test(saved.episodeId || '') ||
        !Number.isFinite(saved.position) || saved.position < 1 ||
        !Number.isFinite(saved.savedAt) || Date.now() - saved.savedAt > 30 * 60 * 1000) {
        sessionStorage.removeItem(RELOAD_PLAYHEAD_KEY);
        return null;
      }
      return { episodeId: saved.episodeId, position: saved.position };
    } catch {
      return null;
    }
  }

  function saveReloadPlayhead() {
    if (!currentEpisodeId || !/^[A-Z0-9]{8,16}$/.test(currentEpisodeId) ||
      !Number.isFinite(video.currentTime) || video.currentTime < 1) return;
    try {
      sessionStorage.setItem(RELOAD_PLAYHEAD_KEY, JSON.stringify({
        episodeId: currentEpisodeId,
        position: video.currentTime,
        savedAt: Date.now(),
      }));
    } catch { }
  }

  const TRACK_PREFERENCES_KEY = 'watchparty.track-preferences.v1';
  let applyingTrackPreferences = false;
  let trackPreferences = readTrackPreferences();

  function closeCatalogPickers(except = null) {
    for (const picker of catalogPickers) {
      if (picker === except) continue;
      picker.list.hidden = true;
      picker.trigger.setAttribute('aria-expanded', 'false');
    }
  }

  function renderCatalogPicker(picker) {
    const { select, trigger, list } = picker;
    const selected = [...select.options].find((option) => option.value === select.value);
    trigger.querySelector('span').textContent = selected?.textContent || select.options[0]?.textContent || '';
    trigger.disabled = select.disabled;
    trigger.setAttribute('aria-disabled', String(select.disabled));
    list.replaceChildren();
    const options = [...select.options];
    const start = options[0]?.value === '' ? 1 : 0;
    options.slice(start).forEach((option, index) => {
      const item = document.createElement('div');
      item.className = 'catalog-picker-option';
      item.id = `${list.id}-${index}`;
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.value === select.value));
      item.tabIndex = -1;
      item.textContent = option.textContent;
      item.addEventListener('click', () => {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        renderCatalogPicker(picker);
        list.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        trigger.focus();
      });
      item.addEventListener('keydown', (event) => {
        const items = [...list.querySelectorAll('[role="option"]')];
        const index = items.indexOf(item);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          items[(index + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          items[event.key === 'Home' ? 0 : items.length - 1]?.focus();
        } else if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          item.click();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          list.hidden = true;
          trigger.setAttribute('aria-expanded', 'false');
          trigger.focus();
        }
      });
      list.append(item);
    });
  }

  function renderEpisodeNumbers() {
    const episodes = [...episodePicker.options].filter((option) => option.value !== '');
    episodeNumberGrid.replaceChildren();
    episodeNumberGrid.setAttribute('aria-disabled', String(episodePicker.disabled || episodes.length === 0));
    episodeListCount.textContent = episodes.length ? `${episodes.length} episodios` : '';
    let selected = episodes.find((option) => option.value === episodePicker.value);
    const restoreId = String(selectedEpisodeId || currentEpisodeId || '').toUpperCase();
    if (!selected && restoreId) {
      selected = episodes.find((option) => String(option.value || '').toUpperCase() === restoreId);
      if (selected) episodePicker.value = selected.value;
    }
    episodeCurrent.textContent = selected ? `Episodio ${selected.textContent}` : 'Elige un episodio';
    for (const option of episodes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'episode-number-option';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-label', `Episodio ${option.textContent}`);
      button.setAttribute('aria-selected', String(option.value === episodePicker.value));
      button.textContent = option.textContent;
      button.disabled = episodePicker.disabled;
      button.addEventListener('click', () => {
        episodePicker.value = option.value;
        episodePicker.dispatchEvent(new Event('change', { bubbles: true }));
      });
      episodeNumberGrid.append(button);
    }
    if (selected) episodeNumberGrid.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }

  for (const picker of catalogPickers) {
    renderCatalogPicker(picker);
    new MutationObserver(() => renderCatalogPicker(picker))
      .observe(picker.select, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
    picker.select.addEventListener('change', () => renderCatalogPicker(picker));
    picker.trigger.addEventListener('click', () => {
      if (picker.select.disabled) return;
      const opening = picker.list.hidden;
      closeCatalogPickers(picker);
      picker.list.hidden = !opening;
      picker.trigger.setAttribute('aria-expanded', String(opening));
      if (opening) picker.list.querySelector('[aria-selected="true"]')?.focus();
    });
    picker.trigger.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      picker.trigger.click();
      const options = [...picker.list.querySelectorAll('[role="option"]')];
      (event.key === 'ArrowUp' ? options.at(-1) : options[0])?.focus();
    });
  }

  renderEpisodeNumbers();
  new MutationObserver(renderEpisodeNumbers)
    .observe(episodePicker, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] });
  episodePicker.addEventListener('change', renderEpisodeNumbers);

  const ROOM_PREFIX = 'watchparty.room.';
  const ROOM_TTL_MS = 10 * 60 * 1000;
  const ROOM_DRIFT_MAX_SECONDS = 0.5;
  const roomParam = new URLSearchParams(window.location.search).get('room') || '';
  const roomCode = roomParam.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  const hasRoom = /^[A-Z0-9]{6}$/.test(roomCode);
  const ROOM_STATE_KEY = `${ROOM_PREFIX}${hasRoom ? roomCode : 'LOCAL'}`;
  const roomChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(ROOM_STATE_KEY) : null;
  if (roomBadge && hasRoom) {
    roomBadge.textContent = `SALA ${roomCode}`;
    roomBadge.hidden = false;
  }
  if (!hasRoom) {
    if (appShell) appShell.hidden = true;
    return;
  }
  let extensionAvailable = false;
  let currentSeasonId = '';
  let cachedSeasons = [];
  let cachedEpisodesBySeason = {};
  let roomSocket = null;
  let roomSocketConnected = false;
  let roomSyncMuted = false;
  let roomLatestPlayback = null;
  let roomPendingPlayback = null;
  let roomMediaLoadQueue = Promise.resolve();
  let roomPlaybackLoaded = false;
  let roomPlaybackManifest = '';
  let roomUsers = 0;
  let roomExtensionVerifiedUsers = 0;
  let providerClientId = '';
  let roomSyncMuteTimer = 0;
  const pendingRoomLicenses = new Map();
  const pendingRoomResources = new Map();
  const roomSocketReadyWaiters = [];
  let roomSessionToken = '';
  let roomSessionRegistered = false;
  let roomRegistrationWaiter = null;
  let roomMediaAvailable = false;
  let roomManifestDescriptor = null;
  let roomSubtitleVtts = [];
  let roomSocketReconnectTimer = 0;
  let roomRestoreAttemptedEpisodeId = '';

  function purgeExpiredRooms() {
    const now = Date.now();
    try {
      for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(ROOM_PREFIX)) continue;
        const data = JSON.parse(localStorage.getItem(key) || 'null');
        if (!data || !Number.isFinite(data.lastSeenAt) || now - data.lastSeenAt > ROOM_TTL_MS) {
          localStorage.removeItem(key);
        }
      }
    } catch { }
  }

  function loadRoomState() {
    purgeExpiredRooms();
    try {
      const saved = JSON.parse(localStorage.getItem(ROOM_STATE_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return null;
      if (!Number.isFinite(saved.lastSeenAt) || Date.now() - saved.lastSeenAt > ROOM_TTL_MS) {
        localStorage.removeItem(ROOM_STATE_KEY);
        return null;
      }
      return saved;
    } catch {
      return null;
    }
  }

  function saveRoomState(broadcast = true) {
    try {
      const existing = loadRoomState() || {};
      const payload = {
        series: selectedSeries ? { id: selectedSeries.id, title: selectedSeries.title } : existing.series || null,
        seasonId: currentSeasonId || seasonPicker.value || existing.seasonId || '',
        episodeId: selectedEpisodeId || currentEpisodeId || existing.episodeId || '',
        seasons: cachedSeasons.length ? cachedSeasons : (existing.seasons || []),
        episodesBySeason: Object.keys(cachedEpisodesBySeason).length ? cachedEpisodesBySeason : (existing.episodesBySeason || {}),
        lastSeenAt: Date.now(),
      };
      localStorage.setItem(ROOM_STATE_KEY, JSON.stringify(payload));
      if (broadcast && roomChannel) roomChannel.postMessage({ type: 'ROOM_UPDATED', payload });
    } catch { }
  }

  function touchRoomPresence() {
    purgeExpiredRooms();
    try {
      const saved = loadRoomState();
      if (!saved) return;
      saved.lastSeenAt = Date.now();
      localStorage.setItem(ROOM_STATE_KEY, JSON.stringify(saved));
    } catch { }
  }

  function setChatState(message) {
    if (chatStatus) chatStatus.textContent = message;
    if (chatParticipantCount) chatParticipantCount.textContent = `${roomUsers} conectado${roomUsers === 1 ? '' : 's'}`;
  }

  function appendChatMessage(text, self = false, clientId = '') {
    if (!chatLog) return;
    const item = document.createElement('article');
    item.className = `chat-message${self ? ' self' : ''}`;
    const avatar = document.createElement('span');
    avatar.className = `chat-avatar${self ? ' avatar-self' : ''}`;
    const author = self ? 'Tú' : clientId ? `Usuario ${clientId.slice(0, 6)}` : 'Sala';
    avatar.textContent = self ? 'TÚ' : clientId ? clientId.slice(0, 2).toUpperCase() : 'WP';
    avatar.setAttribute('aria-hidden', 'true');
    const content = document.createElement('div');
    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const name = document.createElement('b');
    name.textContent = author;
    const time = document.createElement('time');
    time.textContent = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    meta.append(name, time);
    const body = document.createElement('p');
    body.className = 'chat-text';
    body.textContent = text;
    content.append(meta, body);
    item.append(avatar, content);
    chatLog.append(item);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function roomSocketUrl() {
    const params = new URLSearchParams(window.location.search);
    const explicit = params.get('ws') || window.WATCHPARTY_WS_URL || '';
    const localHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const defaultUrl = localHost
      ? 'ws://127.0.0.1:8787/watchparty/ws'
      : (window.location.protocol === 'https:'
        ? 'wss://bukaii.github.io/watchparty/ws'
        : 'ws://127.0.0.1:8787/watchparty/ws');
    const candidate = explicit || defaultUrl;
    const parsed = new URL(candidate, window.location.href);
    if (!['ws:', 'wss:'].includes(parsed.protocol)) throw new Error('El endpoint de sala debe usar ws:// o wss://.');
    if (window.location.protocol === 'https:' && parsed.protocol !== 'wss:') {
      throw new Error('Las páginas HTTPS requieren un endpoint WSS. Configura ?ws=wss://... o WATCHPARTY_WS_URL.');
    }
    return parsed.toString();
  }

  function roomSocketSend(payload) {
    if (!roomSocketConnected || !roomSocket || roomSocket.readyState !== WebSocket.OPEN) return false;
    roomSocket.send(JSON.stringify(payload));
    return true;
  }

  function computeRoomPlayhead(playback, serverTime = Date.now()) {
    const base = Number.isFinite(playback?.playhead) ? playback.playhead : 0;
    if (playback?.state !== 'playing') return Math.max(0, base);
    const updatedAt = Number.isFinite(playback?.updatedAt) ? playback.updatedAt : serverTime;
    const rate = Number.isFinite(playback?.playbackRate) && playback.playbackRate > 0 ? playback.playbackRate : 1;
    return Math.max(0, base + Math.max(0, (serverTime - updatedAt) / 1000) * rate);
  }

  function relayRoomLicenseChallenge(challengeBase64, timeoutMs = 70000) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const timer = setTimeout(() => {
        pendingRoomLicenses.delete(requestId);
        reject(new Error('La sala no respondió al challenge de licencia.'));
      }, timeoutMs);
      pendingRoomLicenses.set(requestId, { resolve, reject, timer });
      const sent = roomSocketSend({
        type: 'LICENSE_CHALLENGE',
        roomCode,
        requestId,
        challengeBase64,
      });
      if (!sent) {
        clearTimeout(timer);
        pendingRoomLicenses.delete(requestId);
        reject(new Error('No hay conexión WS a la sala para pedir licencia.'));
      }
    });
  }

  function relayRoomResourceChallenge(targetUrl, resourceType, headers, timeoutMs = 70000) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const startedAt = Date.now();
      const timer = setTimeout(() => {
        pendingRoomResources.delete(requestId);
        appendLog({ level: 'ERROR', category: 'SALA', event: 'RESOURCE_RELAY_TIMEOUT', message: 'El proveedor no respondió a la solicitud de un recurso multimedia dentro del plazo.', details: { resourceType, timeoutMs, elapsedMs: Date.now() - startedAt } });
        reject(new Error('La sala no respondió al pedido de recurso.'));
      }, timeoutMs);
      pendingRoomResources.set(requestId, { resolve, reject, timer, startedAt, resourceType });
      const sent = roomSocketSend({ type: 'RESOURCE_CHALLENGE', roomCode, requestId, targetUrl, resourceType, headers });
      if (sent) appendLog({ level: 'INFO', category: 'SALA', event: 'RESOURCE_RELAY_REQUEST_SENT', message: 'Solicitud de recurso multimedia enviada al proveedor de la sala.', details: { resourceType, timeoutMs } });
      if (!sent) {
        clearTimeout(timer);
        pendingRoomResources.delete(requestId);
        reject(new Error('No hay conexión WS a la sala para pedir el recurso.'));
      }
    });
  }

  async function answerRoomLicenseChallenge(message) {
    if (!message?.requestId || !message?.sourceClientId) return;
    if (!extensionAvailable || !roomSessionRegistered || !message?.challengeBase64) {
      const reason = !extensionAvailable ? 'extension_not_available_for_room_license'
        : !roomSessionRegistered ? 'room_session_not_registered'
          : 'invalid_room_license_challenge';
      status('No se pudo responder a la solicitud de licencia de la sala: ' + reason + '.', { level: 'ERROR', category: 'DRM', event: 'ROOM_LICENSE_CHALLENGE_FAILED' });
      roomSocketSend({
        type: 'LICENSE_RESPONSE',
        roomCode,
        requestId: message.requestId,
        targetClientId: message.sourceClientId,
        ok: false,
        reason,
      });
      return;
    }
    let response;
    try {
      response = await bridge('ROOM_LICENSE_CHALLENGE', {
        roomCode,
        requestId: message.requestId,
        challengeBase64: message.challengeBase64,
      }, 60000);
    } catch (error) {
      response = { ok: false, reason: error?.message || 'room_license_bridge_failed' };
    }
    roomSocketSend({
      type: 'LICENSE_RESPONSE',
      roomCode,
      requestId: message.requestId,
      targetClientId: message.sourceClientId,
      ok: Boolean(response?.ok),
      reason: typeof response?.reason === 'string' ? response.reason : '',
      status: Number.isFinite(response?.status) ? response.status : undefined,
      contentType: typeof response?.contentType === 'string' ? response.contentType : '',
      licenseFormat: typeof response?.licenseFormat === 'string' ? response.licenseFormat : '',
      bodyBase64: typeof response?.bodyBase64 === 'string' ? response.bodyBase64 : '',
      upstreamCode: typeof response?.upstreamCode === 'string' ? response.upstreamCode : '',
    });
  }

  async function answerRoomResourceChallenge(message) {
    if (!message?.requestId || !message?.sourceClientId) return;
    const startedAt = Date.now();
    const resourceType = typeof message.resourceType === 'string' ? message.resourceType : 'desconocido';
    appendLog({ level: 'INFO', category: 'SALA', event: 'RESOURCE_RELAY_REQUEST_RECEIVED', message: 'Solicitud de recurso multimedia recibida para el proveedor.', details: { resourceType } });
    if (!extensionAvailable || !roomSessionRegistered || typeof message?.targetUrl !== 'string') {
      const reason = !extensionAvailable ? 'extension_not_available_for_room_resource'
        : !roomSessionRegistered ? 'room_session_not_registered'
          : 'invalid_room_resource_challenge';
      status('No se pudo responder a la solicitud de recurso de la sala: ' + reason + '.', { level: 'ERROR', category: 'SALA', event: 'ROOM_RESOURCE_REQUEST_FAILED' });
      roomSocketSend({
        type: 'RESOURCE_RESPONSE',
        roomCode,
        requestId: message.requestId,
        targetClientId: message.sourceClientId,
        ok: false,
        reason,
      });
      return;
    }
    let response;
    try {
      response = await bridge('ROOM_RESOURCE', {
        roomCode,
        requestId: message.requestId,
        targetUrl: message.targetUrl,
        resourceType: typeof message.resourceType === 'string' ? message.resourceType : '',
        headers: message.headers && typeof message.headers === 'object' ? message.headers : {},
      }, 60000);
    } catch (error) {
      response = { ok: false, reason: error?.message || 'room_resource_bridge_failed' };
    }
    appendLog({ level: response?.ok ? 'SUCCESS' : 'ERROR', category: 'SALA', event: response?.ok ? 'RESOURCE_RELAY_PROVIDER_FETCHED' : 'RESOURCE_RELAY_PROVIDER_FAILED', message: response?.ok ? 'El proveedor obtuvo el recurso multimedia y lo devolverá a la sala.' : 'El proveedor no pudo obtener el recurso multimedia.', details: { resourceType, status: Number.isFinite(response?.status) ? response.status : 0, reason: typeof response?.reason === 'string' ? response.reason : '', bytesBase64: typeof response?.bodyBase64 === 'string' ? response.bodyBase64.length : 0, elapsedMs: Date.now() - startedAt } });
    roomSocketSend({
      type: 'RESOURCE_RESPONSE',
      roomCode,
      requestId: message.requestId,
      targetClientId: message.sourceClientId,
      ok: Boolean(response?.ok),
      reason: typeof response?.reason === 'string' ? response.reason : '',
      status: Number.isFinite(response?.status) ? response.status : undefined,
      headers: response?.headers && typeof response.headers === 'object' ? response.headers : {},
      finalUrl: typeof response?.finalUrl === 'string' ? response.finalUrl : '',
      bodyBase64: typeof response?.bodyBase64 === 'string' ? response.bodyBase64 : '',
      upstreamCode: typeof response?.upstreamCode === 'string' ? response.upstreamCode : '',
    });
  }

  function waitForRoomSocket(timeoutMs = 10000) {
    if (roomSocketConnected) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      const waiter = { resolve, reject, timer: 0 };
      waiter.timer = window.setTimeout(() => {
        const index = roomSocketReadyWaiters.indexOf(waiter);
        if (index >= 0) roomSocketReadyWaiters.splice(index, 1);
        reject(new Error('No se pudo conectar con el servidor de la sala.'));
      }, timeoutMs);
      roomSocketReadyWaiters.push(waiter);
      if (!roomSocket || roomSocket.readyState === WebSocket.CLOSED) connectRoomSocket();
    });
  }

  function sendRoomRegistration() {
    if (!roomSessionToken || !roomSocketConnected) return false;
    roomSessionRegistered = false;
    return roomSocketSend({ type: 'REGISTER_SESSION', sessionToken: roomSessionToken });
  }

  async function registerRoomSession(sessionToken) {
    if (typeof sessionToken !== 'string' || sessionToken.length < 16) {
      throw new Error('La extensión no devolvió un identificador de sesión válido.');
    }
    roomSessionToken = sessionToken;
    roomSessionRegistered = false;
    await waitForRoomSocket();
    return new Promise((resolve, reject) => {
      if (roomRegistrationWaiter) {
        window.clearTimeout(roomRegistrationWaiter.timer);
        roomRegistrationWaiter.reject(new Error('Se reemplazó el registro de sesión anterior.'));
      }
      const waiter = { resolve, reject, timer: 0 };
      waiter.timer = window.setTimeout(() => {
        if (roomRegistrationWaiter === waiter) roomRegistrationWaiter = null;
        reject(new Error('El backend no confirmó REGISTER_SESSION.'));
      }, 8000);
      roomRegistrationWaiter = waiter;
      if (!sendRoomRegistration()) {
        window.clearTimeout(waiter.timer);
        roomRegistrationWaiter = null;
        reject(new Error('No se pudo enviar REGISTER_SESSION.'));
      }
    });
  }

  function handleRoomLicenseResponse(message) {
    const waiter = pendingRoomLicenses.get(message.requestId);
    if (!waiter) return;
    pendingRoomLicenses.delete(message.requestId);
    window.clearTimeout(waiter.timer);
    if (!message.ok) {
      waiter.reject(new Error(message.reason || 'La extensión no pudo obtener la licencia.'));
      return;
    }
    if (typeof message.bodyBase64 !== 'string' || !message.bodyBase64) {
      waiter.reject(new Error('La respuesta de licencia llegó vacía.'));
      return;
    }
    waiter.resolve(message);
  }

  function handleRoomResourceResponse(message) {
    const waiter = pendingRoomResources.get(message.requestId);
    if (!waiter) return;
    pendingRoomResources.delete(message.requestId);
    window.clearTimeout(waiter.timer);
    const elapsedMs = Date.now() - (waiter.startedAt || Date.now());
    if (!message.ok) {
      appendLog({ level: 'ERROR', category: 'SALA', event: 'RESOURCE_RELAY_RESPONSE_REJECTED', message: 'El proveedor rechazó la solicitud de un recurso multimedia.', details: { resourceType: waiter.resourceType, status: message.status || 0, reason: message.reason || 'sin detalle', elapsedMs } });
      waiter.reject(new Error(message.reason || `Recurso de sala HTTP ${message.status ?? 'sin respuesta'}.`));
      return;
    }
    if (typeof message.bodyBase64 !== 'string') {
      appendLog({ level: 'ERROR', category: 'SALA', event: 'RESOURCE_RELAY_EMPTY_RESPONSE', message: 'El proveedor respondió sin contenido para el recurso multimedia.', details: { resourceType: waiter.resourceType, status: message.status || 0, elapsedMs } });
      waiter.reject(new Error('La respuesta del recurso llegó vacía.'));
      return;
    }
    appendLog({ level: 'SUCCESS', category: 'SALA', event: 'RESOURCE_RELAY_RESPONSE_RECEIVED', message: 'Respuesta del recurso multimedia recibida desde el proveedor.', details: { resourceType: waiter.resourceType, status: message.status || 0, bytesBase64: message.bodyBase64.length, elapsedMs } });
    waiter.resolve(message);
  }

  function applyRoomPlayback(playback, serverTime = Date.now()) {
    if (!playback) return;
    roomLatestPlayback = playback;
    const target = computeRoomPlayhead(playback, serverTime);
    if (syncDrift) syncDrift.textContent = Number.isFinite(target) && Number.isFinite(video.currentTime)
      ? `Deriva ${Math.abs(video.currentTime - target).toFixed(2)}s`
      : 'Deriva —';
    window.dispatchEvent(new CustomEvent('watchparty:playback-update', {
      detail: {
        playhead: target,
        state: playback.state === 'playing' ? 'playing' : 'paused',
        updatedAt: Number.isFinite(playback.updatedAt) ? playback.updatedAt : serverTime,
        playbackRate: Number.isFinite(playback.playbackRate) && playback.playbackRate > 0 ? playback.playbackRate : 1,
      },
    }));
    if (!roomPlaybackLoaded || !video.currentSrc) {
      roomPendingPlayback = { playback, serverTime };
      return;
    }
    roomPendingPlayback = null;
    roomSyncMuted = true;
    if (roomSyncMuteTimer) window.clearTimeout(roomSyncMuteTimer);
    try {
      if (Number.isFinite(target) && Math.abs(video.currentTime - target) > ROOM_DRIFT_MAX_SECONDS) video.currentTime = target;
      if (playback.audioLocale) {
        trackPreferences.audioLocale = playback.audioLocale;
        void applySavedAudioPreference();
      }
      if (typeof playback.subtitleLocale === 'string') {
        if (playback.subtitleLocale) trackPreferences.subtitleLocale = playback.subtitleLocale;
        trackPreferences.subtitlesEnabled = Boolean(playback.subtitleLocale);
        void applySavedSubtitlePreference();
      }
      if (Number.isInteger(playback.qualityHeight) && playback.qualityHeight >= 0 && player) {
        if (playback.qualityHeight > 0) {
          const matchingVariants = player.getVariantTracks()
            .filter((track) => track.height === playback.qualityHeight)
            .sort((left, right) => (right.bandwidth || 0) - (left.bandwidth || 0));
          if (matchingVariants.length && !matchingVariants.some((track) => track.active)) {
            qualityMode = String(matchingVariants[0].id);
            player.configure({ abr: { enabled: false } });
            player.selectVariantTrack(matchingVariants[0], true);
            refreshQualityControls();
          }
        } else {
          qualityMode = 'auto';
          player.configure({ abr: { enabled: true } });
          refreshQualityControls();
        }
      }
      if (playback.state === 'playing' && video.paused &&
        (extensionAvailable || roomExtensionVerifiedUsers > 0)) {
        void video.play().catch((error) => {
          status(`La reproducción solicitada por la sala fue rechazada por el navegador: ${error?.name || 'Error'}.`, { level: 'WARNING', category: 'REPRODUCCIÓN', event: 'ROOM_AUTOPLAY_REJECTED' });
        });
      }
      else if (playback.state !== 'playing' && !video.paused) video.pause();
    } catch { }
    roomSyncMuteTimer = window.setTimeout(() => {
      roomSyncMuted = false;
      roomSyncMuteTimer = 0;
    }, 500);
  }

  function updateRoomProviderPresence(count) {
    roomExtensionVerifiedUsers = Number.isFinite(count) ? Math.max(0, count) : 0;
    if (roomExtensionVerifiedUsers > 0) {
      setChatState('Conectado');
      if (!extensionAvailable && roomPlaybackLoaded && video.currentSrc && roomLatestPlayback?.state === 'playing' && video.paused) {
        status('Participante con extensión verificada; sesión DRM disponible. Reanudando reproducción.', { level: 'SUCCESS', category: 'SALA', event: 'DRM_PROVIDER_READY' });
        void video.play().catch(() => { });
      } else if (!extensionAvailable && roomMediaAvailable) {
        status('Catálogo de sala disponible; la reproducción local requiere medios autorizados en este participante.', { level: 'INFO', category: 'SALA', event: 'ROOM_METADATA_PROVIDER_AVAILABLE' });
      } else if (!extensionAvailable && !roomMediaAvailable) {
        status('Participante con extensión verificada; esperando los medios de reproducción.', { category: 'SALA', event: 'WAITING_FOR_MEDIA' });
      }
      return;
    }
    if (!extensionAvailable) {
      setChatState(`Conectado · ${roomUsers} participante(s)`);
      status('Esperando a que un participante active la sesión DRM.', { category: 'SALA', event: 'WAITING_FOR_PROVIDER' });
    }
  }

  function handleRoomState(message) {
    if (message.sourceClientId && message.sourceClientId === providerClientId) return;
    const state = message.state || {};
    providerClientId = typeof message.clientId === 'string' ? message.clientId : providerClientId;
    roomUsers = Number.isFinite(state.connectedUsers) ? state.connectedUsers : roomUsers;
    setChatState(`Conectado · ${roomUsers} participante(s)`);
    updateRoomProviderPresence(state.extensionVerifiedUsers);
    const localSaved = loadRoomState();
    const saved = {
      series: state.series || localSaved?.series || null,
      seasonId: state.seasonId || localSaved?.seasonId || '',
      episodeId: state.episodeId || localSaved?.episodeId || '',
      seasons: Array.isArray(state.seasonsCache) && state.seasonsCache.length
        ? state.seasonsCache : (localSaved?.seasons || []),
      episodesBySeason: state.episodesCache && typeof state.episodesCache === 'object' && Object.keys(state.episodesCache).length
        ? state.episodesCache : (localSaved?.episodesBySeason || {}),
      lastSeenAt: Date.now(),
    };
    if (saved.episodeId) {
      try { localStorage.setItem(ROOM_STATE_KEY, JSON.stringify(saved)); } catch { }
    }
    void connectionReady.then(async (ready) => {
      await restoreSelectionFromRoom(saved);
      await loadRemoteRoomMedia({ ...state, episodeId: state.episodeId || saved.episodeId }, message.serverTime);
      if (ready && saved.episodeId && !player && roomRestoreAttemptedEpisodeId !== saved.episodeId) {
        roomRestoreAttemptedEpisodeId = saved.episodeId;
        await startPlayback({ restoreOnly: true, episodeId: saved.episodeId });
      }
    }).catch((error) => status('No se pudo restaurar el estado de la sala: ' + (error?.message || error), { level: 'ERROR', category: 'SALA', event: 'ROOM_RESTORE_FAILED' }));
    if (state.playback) applyRoomPlayback(state.playback, message.serverTime);
  }

  async function answerRoomAudioVersionRequest(message) {
    if (!message?.requestId || !message?.sourceClientId) return;
    const versionId = typeof message.versionId === 'string' ? message.versionId : '';
    if (!extensionAvailable || !roomSessionRegistered || !/^[A-Z0-9]{8,16}$/i.test(versionId)) {
      roomSocketSend({
        type: 'AUDIO_VERSION_RESULT',
        roomCode,
        requestId: message.requestId,
        targetClientId: message.sourceClientId,
        ok: false,
        reason: 'audio_version_provider_not_ready',
      });
      return;
    }
    const option = [...audioSelect.options].find((item) => item.value === `version:${versionId}`);
    if (!option) {
      roomSocketSend({
        type: 'AUDIO_VERSION_RESULT',
        roomCode,
        requestId: message.requestId,
        targetClientId: message.sourceClientId,
        ok: false,
        reason: 'audio_version_not_available',
      });
      return;
    }
    audioSelect.value = option.value;
    await handleAudioSelectionChange();
    const ok = currentEpisodeId === versionId && Boolean(roomManifestDescriptor?.manifestUrl);
    roomSocketSend({
      type: 'AUDIO_VERSION_RESULT',
      roomCode,
      requestId: message.requestId,
      targetClientId: message.sourceClientId,
      ok,
      reason: ok ? '' : 'provider_audio_switch_failed',
    });
  }

  function handleRoomSocketMessage(message) {
    if (!message || (message.roomCode && message.roomCode !== roomCode)) return;
    if (message.type === 'ROOM_STATE') handleRoomState(message);
    else if (message.type === 'ROOM_PRESENCE') {
      roomUsers = Number(message.connectedUsers) || 0;
      updateRoomProviderPresence(message.extensionVerifiedUsers);
    } else if (message.type === 'SYNC_STATE') {
      if (message.sourceClientId && message.sourceClientId === providerClientId) return;
      applyRoomPlayback(message.playback, message.serverTime);
    } else if (message.type === 'CHAT_MESSAGE') {
      appendChatMessage(message.text || '', message.sourceClientId === providerClientId, message.sourceClientId || '');
    }
    else if (message.type === 'LICENSE_CHALLENGE') void answerRoomLicenseChallenge(message);
    else if (message.type === 'LICENSE_RESPONSE') handleRoomLicenseResponse(message);
    else if (message.type === 'RESOURCE_CHALLENGE') void answerRoomResourceChallenge(message);
    else if (message.type === 'RESOURCE_RESPONSE') handleRoomResourceResponse(message);
    else if (message.type === 'AUDIO_VERSION_REQUEST') void answerRoomAudioVersionRequest(message);
    else if (message.type === 'AUDIO_VERSION_RESULT') {
      trackStatus.textContent = message.ok ? 'Versión de audio cambiada por el proveedor.' : `No se pudo cambiar el audio: ${message.reason || 'error del proveedor'}.`;
      if (message.ok) refreshTrackControls();
    }
    else if (message.type === 'SESSION_REGISTERED') {
      roomSessionRegistered = true;
      if (roomRegistrationWaiter) {
        window.clearTimeout(roomRegistrationWaiter.timer);
        roomRegistrationWaiter.resolve(true);
        roomRegistrationWaiter = null;
      }
      if (roomManifestDescriptor && roomPlaybackLoaded) void publishRoomCatalogUpdate();
    } else if (message.type === 'ERROR') {
      if (roomRegistrationWaiter) {
        window.clearTimeout(roomRegistrationWaiter.timer);
        roomRegistrationWaiter.reject(new Error(message.detail || message.code || 'Error registrando sesión.'));
        roomRegistrationWaiter = null;
      }
      status('El servidor de sala informó un error: ' + (message.detail || message.code || 'error de WebSocket') + '.', { level: 'ERROR', category: 'SALA', event: 'ROOM_SERVER_ERROR' });
    }
  }

  function connectRoomSocket() {
    if (!hasRoom || (roomSocket && [WebSocket.CONNECTING, WebSocket.OPEN].includes(roomSocket.readyState))) return;
    if (roomSocketReconnectTimer) {
      window.clearTimeout(roomSocketReconnectTimer);
      roomSocketReconnectTimer = 0;
    }
    let socket;
    try {
      const endpoint = roomSocketUrl();
      status('Conexión con el servidor de sala iniciada.', { category: 'CONEXIÓN', event: 'WEBSOCKET_CONNECTING' });
      socket = new WebSocket(endpoint);
    } catch (error) {
      status('No se pudo crear la conexión WebSocket de la sala: ' + (error?.message || error), { level: 'ERROR', category: 'CONEXIÓN', event: 'WEBSOCKET_CREATE_FAILED' });
      setChatState('Error de configuración · revisa el Registro técnico.');
      roomSocketReconnectTimer = window.setTimeout(connectRoomSocket, 5000);
      return;
    }
    roomSocket = socket;
    socket.addEventListener('open', () => {
      if (roomSocket !== socket) return;
      roomSocketConnected = true;
      roomSocketSend({ type: 'WS_JOIN', roomCode });
      setChatState('Conectando al chat de la sala…');
      for (const waiter of roomSocketReadyWaiters.splice(0)) {
        window.clearTimeout(waiter.timer);
        waiter.resolve(true);
      }
      if (roomSessionToken) sendRoomRegistration();
    });
    socket.addEventListener('message', (event) => {
      if (roomSocket !== socket) return;
      try { handleRoomSocketMessage(JSON.parse(event.data)); } catch { }
    });
    socket.addEventListener('close', () => {
      if (roomSocket !== socket) return;
      roomSocketConnected = false;
      roomSessionRegistered = false;
      setChatState('Desconectado · intentando reconectar…');
      status('Conexión WebSocket cerrada; se intentará reconectar en 2,5 segundos.', { level: 'WARNING', category: 'CONEXIÓN', event: 'WEBSOCKET_CLOSED' });
      if (roomRegistrationWaiter) {
        window.clearTimeout(roomRegistrationWaiter.timer);
        roomRegistrationWaiter.reject(new Error('Se perdió la conexión durante el registro de sesión.'));
        roomRegistrationWaiter = null;
      }
      roomSocketReconnectTimer = window.setTimeout(connectRoomSocket, 2500);
    });
    socket.addEventListener('error', () => {
      if (roomSocket === socket) {
        roomSocketConnected = false;
        setChatState('Error de conexión · intentando reconectar…');
        status('Error de transporte WebSocket. Verificar el backend y el endpoint WSS configurado.', { level: 'ERROR', category: 'CONEXIÓN', event: 'WEBSOCKET_ERROR' });
      }
    });
  }

  function publishRoomPlayerAction(action) {
    if (roomSyncMuted || !roomSocketConnected || !roomPlaybackLoaded) return;
    roomSocketSend({
      type: 'PLAYER_ACTION',
      action,
      playhead: Number.isFinite(video.currentTime) ? video.currentTime : 0,
      playbackRate: Number.isFinite(video.playbackRate) ? video.playbackRate : 1,
      audioLocale: audioLocaleForSelection(),
      subtitleLocale: textLocaleForSelection(textSelect.value),
    });
  }

  window.addEventListener('watchparty:remote-control', (event) => {
    if (!hasRoom || extensionAvailable || !roomMediaAvailable || !roomSocketConnected) return;
    const action = event.detail?.action;
    if (!['play', 'pause', 'seek'].includes(action)) return;
    const playhead = Number.isFinite(event.detail?.playhead) ? Math.max(0, event.detail.playhead) : 0;
    roomSocketSend({ type: 'PLAYER_ACTION', action, playhead, playbackRate: 1 });
  });

  window.addEventListener('watchparty:remote-preferences', (event) => {
    if (!hasRoom || extensionAvailable || !roomMediaAvailable || !roomSocketConnected) return;
    const preferences = event.detail || {};
    const payload = { type: 'PLAYER_PREFERENCES' };
    if (typeof preferences.subtitleLocale === 'string') payload.subtitleLocale = preferences.subtitleLocale;
    if (Number.isInteger(preferences.qualityHeight) && preferences.qualityHeight >= 0) payload.qualityHeight = preferences.qualityHeight;
    roomSocketSend(payload);
  });

  video.addEventListener('play', () => publishRoomPlayerAction('play'));
  video.addEventListener('pause', () => publishRoomPlayerAction('pause'));
  video.addEventListener('seeked', () => publishRoomPlayerAction('seek'));
  video.addEventListener('loadedmetadata', scheduleRoomCatalogPublication);
  video.addEventListener('durationchange', scheduleRoomCatalogPublication);
  window.setInterval(() => {
    if (extensionAvailable && roomPlaybackLoaded && roomSocketConnected && !video.paused && !video.ended) {
      publishRoomPlayerAction('sync');
    }
  }, 2000);

  chatForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = String(chatInput?.value || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 400);
    if (!text) return;
    if (!roomSocketSend({ type: 'CHAT_MESSAGE', text })) {
      setChatState('Chat desconectado · mensaje no enviado.');
      return;
    }
    if (chatInput) chatInput.value = '';
  });

  function collectRoomQualityMetadata() {
    let variants = [];
    try {
      variants = player && typeof player.getVariantTracks === 'function' ? player.getVariantTracks() : [];
    } catch { }
    const qualityByResolution = new Map();
    let dimensionedVariantCount = 0;
    for (const track of variants) {
      const width = Number(track.width);
      const height = Number(track.height);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) continue;
      dimensionedVariantCount += 1;
      const normalizedWidth = Math.round(width);
      const normalizedHeight = Math.round(height);
      const bandwidth = Number.isFinite(Number(track.bandwidth)) ? Math.max(0, Number(track.bandwidth)) : 0;
      const key = `${normalizedWidth}x${normalizedHeight}`;
      const previous = qualityByResolution.get(key);
      if (!previous || bandwidth > previous.bandwidth) {
        qualityByResolution.set(key, {
          width: normalizedWidth,
          height: normalizedHeight,
          bandwidth,
        });
      }
    }
    return {
      variantTrackCount: variants.length,
      dimensionedVariantCount,
      durationSeconds: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0,
      qualityLevels: [...qualityByResolution.values()]
        .sort((left, right) => left.height - right.height || left.width - right.width),
    };
  }

  function scheduleRoomCatalogPublication() {
    if (!hasRoom || !extensionAvailable) return;
    if (roomCatalogPublishTimer) window.clearTimeout(roomCatalogPublishTimer);
    roomCatalogPublishTimer = window.setTimeout(() => {
      roomCatalogPublishTimer = 0;
      if (!roomSessionRegistered || !roomPlaybackLoaded || !roomSocketConnected || !roomManifestDescriptor) return;
      const metadata = collectRoomQualityMetadata();
      const signature = JSON.stringify({
        durationSeconds: metadata.durationSeconds,
        qualityLevels: metadata.qualityLevels,
      });
      if (signature === lastPublishedRoomQualitySignature) return;
      void publishRoomCatalogUpdate();
    }, 500);
  }

  async function publishRoomCatalogUpdate() {
    const readiness = {
      hasRoom,
      sessionRegistered: roomSessionRegistered,
      manifestCaptured: Boolean(roomManifestDescriptor?.bodyBase64),
      socketConnected: roomSocketConnected,
    };
    if (!hasRoom || !roomSessionRegistered || !roomManifestDescriptor || !roomSocketConnected) {
      appendLog({ level: 'WARNING', category: 'SALA', event: 'ROOM_MEDIA_PUBLICATION_SKIPPED', message: 'No se publicó el estado multimedia porque faltan condiciones de publicación.', details: readiness });
      return false;
    }
    const subtitleTracksForRoom = [];
    const { variantTrackCount, dimensionedVariantCount, durationSeconds, qualityLevels } = collectRoomQualityMetadata();
    const payloadBytes = 0;
    const sent = roomSocketSend({
      type: 'CATALOG_UPDATE',
      state: {
        series: selectedSeries ? { id: selectedSeries.id, title: selectedSeries.title } : null,
        seasonId: currentSeasonId || seasonPicker.value || '',
        episodeId: currentEpisodeId,
        seasonsCache: cachedSeasons,
        episodesCache: cachedEpisodesBySeason,
        mediaSnapshot: {
          manifestUrlOrDescriptor: '',
          audioVersions: audioVersions.map((version) => ({
            id: version.id,
            audioLocale: version.audioLocale || version.audio_locale || 'und',
            original: version.original === true,
            roles: Array.isArray(version.roles) ? version.roles.slice(0, 4) : [],
          })),
          subtitleCatalog: subtitleCatalog.map((track) => ({
            locale: track.locale || track.language || 'und',
            caption: Boolean(track.caption),
            forced: Boolean(track.forced),
            format: track.format || 'unknown',
          })),
          subtitleTracks: subtitleTracksForRoom,
          durationSeconds,
          qualityLevels,
        },
      },
    });
    if (sent) {
      lastPublishedRoomQualitySignature = JSON.stringify({ durationSeconds, qualityLevels });
    }
    appendLog({
      level: sent ? 'SUCCESS' : 'ERROR',
      category: 'SALA',
      event: sent ? 'ROOM_MEDIA_PUBLICATION_SENT' : 'ROOM_MEDIA_PUBLICATION_SEND_FAILED',
      message: sent ? 'El estado multimedia se envió al servidor de sala.' : 'No se pudo enviar el estado multimedia al servidor de sala.',
      details: { durationSeconds, variantTrackCount, dimensionedVariantCount, qualityLevels: qualityLevels.length, subtitleTracks: subtitleTracksForRoom.length, payloadBytes, socketConnected: roomSocketConnected },
    });
    if (sent && qualityLevels.length === 0) {
      appendLog({
        level: 'WARNING',
        category: 'SALA',
        event: 'ROOM_QUALITY_CATALOG_EMPTY',
        message: 'El manifiesto todavía no expone variantes con dimensiones para compartir.',
        details: { variantTrackCount, dimensionedVariantCount },
      });
    }
    return sent;
  }

  const diagnosticLogs = [];
  const MAX_DIAGNOSTIC_LOGS = 200;
  const copyLogsButton = document.querySelector('#copy-logs');
  function formatLogTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString('es-UY', {
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
  }
  function sanitizeLogText(value) {
    return String(value)
      .replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [REDACTED]')
      .replace(/\b(authorization|cookie|set-cookie)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
      .replace(/([?&](?:token|access_token|refresh_token|policy|signature|key|auth|hdnea|expires)=)[^&\s]+/gi, '$1[REDACTED]')
      .replace(/https?:\/\/[^\s"'<>]+/gi, (value) => {
        try {
          const url = new URL(value);
          if (url.search) url.search = '?[REDACTED]';
          url.username = '';
          url.password = '';
          return url.toString();
        } catch {
          return value.split('?')[0] + (value.includes('?') ? '?[REDACTED]' : '');
        }
      });
  }
  function sanitizeLogDetails(value, depth = 0) {
    if (depth > 3 || value == null) return null;
    if (typeof value === 'string') return sanitizeLogText(value);
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (Array.isArray(value)) return value.slice(0, 20).map((item) => sanitizeLogDetails(item, depth + 1));
    if (typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).slice(0, 30)
        .filter(([key]) => !/(?:token|authorization|cookie|secret|challenge|license|manifest|url|credential|bearer)/i.test(key))
        .map(([key, item]) => [key, sanitizeLogDetails(item, depth + 1)]));
    }
    return null;
  }
  function appendLog({ level = 'INFO', category = 'SISTEMA', event = 'GENERAL', message = '', details = null } = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      category,
      event,
      message: sanitizeLogText(String(message || 'Evento sin descripción').replace(/\s*\n\s*/g, ' · ').trim()),
      details: details && typeof details === 'object' ? sanitizeLogDetails(details) : null,
    };
    diagnosticLogs.push(entry);
    if (diagnosticLogs.length > MAX_DIAGNOSTIC_LOGS) diagnosticLogs.shift();
    statusBox.textContent = diagnosticLogs.map((item) =>
      `[${formatLogTime(item.timestamp)}] [${item.level}] [${item.category}] ${item.message}`
    ).join('\n');
    statusBox.scrollTop = statusBox.scrollHeight;
    const failed = entry.level === 'ERROR';
    const stateText = entry.message.length > 110 ? `${entry.message.slice(0, 107)}…` : entry.message;
    playbackState.dataset.state = failed ? 'error' : 'normal';
    playbackState.textContent = entry.details?.stateLabel || stateText;
    if (failed && logPanel && !logPanel.open) {
      logPanel.open = true;
      logPanel.dataset.autoOpened = 'true';
    } else if (!failed && logPanel && logPanel.dataset.autoOpened === 'true' &&
      ['PLAYBACK_STARTED', 'AUDIO_CHANGED', 'MANIFEST_READY'].includes(entry.event)) {
      logPanel.open = false;
      delete logPanel.dataset.autoOpened;
    }
    return entry;
  }
  function status(message, metadata = {}) {
    return appendLog({
      level: metadata.level || 'INFO',
      category: metadata.category || 'SISTEMA',
      event: metadata.event || 'GENERAL',
      message,
      details: metadata.details || null,
    });
  }
  copyLogsButton?.addEventListener('click', async () => {
    const header = [
      'Watch Party — Registro técnico',
      `Generado: ${new Date().toISOString()}`,
      `Eventos incluidos: ${diagnosticLogs.length}`,
      'Formato: timestamp ISO 8601 · nivel · categoría · evento · mensaje',
      'Los registros no incluyen credenciales ni datos de licencia.',
      '',
    ];
    const body = diagnosticLogs.map((entry) => {
      const details = entry.details ? ` · ${JSON.stringify(entry.details)}` : '';
      return `[${entry.timestamp}] [${entry.level}] [${entry.category}] [${entry.event}] ${entry.message}${details}`;
    });
    try {
      await navigator.clipboard.writeText([...header, ...body].join('\n'));
      copyLogsButton.textContent = 'Copiado';
      copyLogsButton.dataset.copyState = 'success';
      window.setTimeout(() => {
        copyLogsButton.textContent = 'Copiar registros';
        delete copyLogsButton.dataset.copyState;
      }, 1800);
    } catch {
      copyLogsButton.textContent = 'No se pudo copiar';
      copyLogsButton.dataset.copyState = 'error';
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void saveProgressCheckpoint(true);
  });

  async function saveProgressCheckpoint(force = false) {
    const episodeId = activeProgressEpisodeId;
    const position = Math.floor(video.currentTime);
    if (!progressTrackingEnabled || !episodeId || progressRequestInFlight || !video.currentSrc || !Number.isFinite(position) || position < 1 ||
      progressCompletedEpisodeId === episodeId) return;
    const minimumDelta = progressSubmittedPosition
      ? (force ? PROGRESS_EVENT_MIN_DELTA_SECONDS : PROGRESS_SAVE_INTERVAL_SECONDS)
      : PROGRESS_FIRST_SAVE_SECONDS;
    const movedBack = force && progressSubmittedPosition > 0 && position < progressSubmittedPosition - PROGRESS_EVENT_MIN_DELTA_SECONDS;
    if (!movedBack && position - progressSubmittedPosition < minimumDelta) return;

    progressRequestInFlight = true;
    try {
      const result = await bridge('PROGRESS_SAVE', { episodeId, playhead: position }, 10000);
      if (result.ok || result.queued) {
        progressSubmittedPosition = position;
        progressPending = Boolean(result.queued);
      }
    } catch {
      // No retry loop here; a later playback tick or lifecycle event can retry.
    } finally {
      progressRequestInFlight = false;
    }
  }

  async function completeProgressEpisode() {
    const episodeId = activeProgressEpisodeId;
    if (!episodeId || progressCompletedEpisodeId === episodeId) return;
    progressCompletedEpisodeId = episodeId;
    progressRequestInFlight = true;
    try {
      const result = await bridge('PROGRESS_COMPLETE', { episodeId }, 10000);
      progressPending = Boolean(result.queued);
    } catch {
      progressPending = true;
    } finally {
      progressRequestInFlight = false;
    }
  }

  async function flushQueuedProgress() {
    if (!progressPending || progressRequestInFlight) return;
    progressRequestInFlight = true;
    try {
      const result = await bridge('PROGRESS_FLUSH', {}, 10000);
      progressPending = Boolean(result.queued);
    } catch {
      // Keep the pending flag; the next local timer tick can ask the extension again.
    } finally {
      progressRequestInFlight = false;
    }
  }

  video.addEventListener('pause', () => { void saveProgressCheckpoint(true); });
  video.addEventListener('seeked', () => { void saveProgressCheckpoint(true); });
  video.addEventListener('ended', () => { void completeProgressEpisode(); });
  window.addEventListener('pagehide', () => { void saveProgressCheckpoint(true); void flushQueuedProgress(); });
  window.setInterval(() => {
    if (video.paused) void flushQueuedProgress();
    else void saveProgressCheckpoint(false);
  }, PROGRESS_SAMPLE_MS);
  progressPending = true;
  void flushQueuedProgress();

  function languageName(language) {
    const code = String(language || '').trim();
    if (!code || code.toLowerCase() === 'und') return 'Idioma no especificado';
    try { return new Intl.DisplayNames(['es'], { type: 'language' }).of(code) || code; }
    catch { return code; }
  }
  function trackLabel(track) {
    const label = String(track.label || '').trim();
    const language = languageName(track.language);
    const parts = [label && label.toLowerCase() !== language.toLowerCase() ? label : '', language];
    const roles = (track.roles || []).filter((role) => role && role !== 'main');
    if (roles.length) parts.push(roles.join(', '));
    if (track.channelsCount) parts.push(track.channelsCount === 2 ? 'Estéreo' : String(track.channelsCount) + ' canales');
    if (track.forced) parts.push('forzados');
    return parts.filter(Boolean).join(' · ');
  }
  function versionLabel(version) {
    const locale = version.audioLocale || version.audio_locale || 'und';
    const parts = [languageName(locale)];
    parts.push(version.original ? 'original' : 'doblaje');
    if (Array.isArray(version.roles) && version.roles.length) parts.push(version.roles.join(', '));
    return parts.join(' · ');
  }
  function readTrackPreferences() {
    const defaults = { audioLocale: '', subtitlesEnabled: null, subtitleLocale: '' };
    try {
      const saved = JSON.parse(localStorage.getItem(TRACK_PREFERENCES_KEY) || 'null');
      if (!saved || typeof saved !== 'object') return defaults;
      return {
        audioLocale: typeof saved.audioLocale === 'string' ? saved.audioLocale.slice(0, 32) : '',
        subtitlesEnabled: typeof saved.subtitlesEnabled === 'boolean' ? saved.subtitlesEnabled : null,
        subtitleLocale: typeof saved.subtitleLocale === 'string' ? saved.subtitleLocale.slice(0, 32) : '',
      };
    } catch { return defaults; }
  }
  function saveTrackPreferences() {
    try { localStorage.setItem(TRACK_PREFERENCES_KEY, JSON.stringify(trackPreferences)); }
    catch { /* El navegador puede bloquear el almacenamiento local; la reproducción sigue. */ }
  }
  function normalizeLocale(value) {
    return String(value || '').trim().replace(/_/g, '-').toLowerCase();
  }
  function localeIndex(items, preferred, getLocale) {
    const target = normalizeLocale(preferred);
    if (!target) return -1;
    const exact = items.findIndex((item) => normalizeLocale(getLocale(item)) === target);
    if (exact >= 0) return exact;
    const language = target.split('-')[0];
    return items.findIndex((item) => {
      const candidate = normalizeLocale(getLocale(item));
      return candidate && candidate !== 'und' && candidate.split('-')[0] === language;
    });
  }
  function audioLocaleForSelection() {
    if (audioSelect.value.startsWith('version:')) {
      const id = audioSelect.value.slice('version:'.length);
      const version = audioVersions.find((item) => item.id === id);
      return version?.audioLocale || version?.audio_locale || '';
    }
    const track = audioTracks[Number(audioSelect.value.replace('track:', ''))];
    return track?.language || '';
  }
  function textLocaleForSelection(value) {
    const [source, rawIndex] = value.split(':');
    const index = Number(rawIndex);
    if (source === 'manifest') return textTracks[index]?.language || '';
    if (source === 'external') {
      const track = subtitleCatalog[index];
      return track?.locale || track?.language || '';
    }
    return '';
  }
  function rememberAudioPreference() {
    if (applyingTrackPreferences) return;
    const locale = audioLocaleForSelection();
    if (!locale) return;
    trackPreferences.audioLocale = locale;
    saveTrackPreferences();
  }
  function rememberSubtitlePreference() {
    if (applyingTrackPreferences) return;
    if (!textSelect.value) {
      trackPreferences.subtitlesEnabled = false;
    } else {
      trackPreferences.subtitlesEnabled = true;
      const locale = textLocaleForSelection(textSelect.value);
      if (locale) trackPreferences.subtitleLocale = locale;
    }
    saveTrackPreferences();
  }
  async function applySavedAudioPreference() {
    if (!player || !trackPreferences.audioLocale) return;
    const versionIndex = localeIndex(audioVersions, trackPreferences.audioLocale,
      (version) => version.audioLocale || version.audio_locale);
    if (versionIndex >= 0 && audioVersions[versionIndex].id !== currentEpisodeId) {
      const version = audioVersions[versionIndex];
      audioSelect.value = `version:${version.id}`;
      applyingTrackPreferences = true;
      try { await handleAudioSelectionChange(); }
      finally { applyingTrackPreferences = false; }
      return;
    }
    const trackIndex = localeIndex(audioTracks, trackPreferences.audioLocale, (track) => track.language);
    if (trackIndex >= 0 && !audioTracks[trackIndex].active) {
      player.selectAudioTrack(audioTracks[trackIndex], 4);
      audioSelect.value = String(trackIndex);
    }
  }
  async function applySavedSubtitlePreference() {
    if (!player || trackPreferences.subtitlesEnabled === null) return;
    applyingTrackPreferences = true;
    try {
      if (!trackPreferences.subtitlesEnabled) {
        player.selectTextTrack(null);
        textSelect.value = '';
        refreshTrackControls();
        return;
      }
      let source = '';
      let index = -1;
      if (trackPreferences.subtitleLocale) {
        index = localeIndex(textTracks, trackPreferences.subtitleLocale, (track) => track.language);
        if (index >= 0) source = 'manifest';
        else {
          index = localeIndex(subtitleCatalog, trackPreferences.subtitleLocale,
            (track) => track.locale || track.language);
          if (index >= 0) source = 'external';
        }
      }
      if (!source && textTracks.length) {
        index = Math.max(0, textTracks.findIndex((track) => track.active));
        source = 'manifest';
      } else if (!source && subtitleCatalog.length) {
        index = 0;
        source = 'external';
      }
      if (!source) return;
      const value = `${source}:${index}`;
      textSelect.value = value;
      const track = source === 'manifest'
        ? textTracks[index]
        : await loadExternalSubtitle(index);
      player.selectTextTrack(track);
      refreshTrackControls();
    } catch (error) {
      trackStatus.textContent = `No se pudo aplicar el subtítulo guardado: ${error.message}`;
    } finally { applyingTrackPreferences = false; }
  }
  function cleanupExternalTracks() {
    externalTextTracks.clear();
    for (const url of subtitleObjectUrls) URL.revokeObjectURL(url);
    subtitleObjectUrls.clear();
  }
  function selectMaximumQuality() {
    if (!player) return;
    player.configure({ abr: { enabled: false } });
    const variants = player.getVariantTracks().filter((track) => track.width > 0 && track.height > 0);
    const highest = variants.sort((a, b) =>
      b.height - a.height || b.width - a.width || (b.bandwidth || 0) - (a.bandwidth || 0))[0];
    if (highest) player.selectVariantTrack(highest, true);
  }
  function restoreQualityAfterLoad(preferredHeight = 0) {
    if (qualityMode === 'auto') {
      player.configure({ abr: { enabled: true } });
      return;
    }
    if (qualityMode !== 'max' && preferredHeight) {
      const match = player.getVariantTracks()
        .filter((track) => track.height === preferredHeight)
        .sort((a, b) => (b.bandwidth || 0) - (a.bandwidth || 0))[0];
      if (match) {
        qualityMode = String(match.id);
        player.configure({ abr: { enabled: false } });
        player.selectVariantTrack(match, true);
        return;
      }
    }
    qualityMode = 'max';
    selectMaximumQuality();
  }
  function refreshQualityControls() {
    if (!player) return;
    const variants = player.getVariantTracks().filter((track) => track.width > 0 && track.height > 0);
    const uniqueVariants = new Map();
    for (const track of variants) {
      const key = `${track.width}x${track.height}:${track.videoCodec || ''}`;
      const previous = uniqueVariants.get(key);
      if (!previous || (track.bandwidth || 0) > (previous.bandwidth || 0)) uniqueVariants.set(key, track);
    }
    const choices = [...uniqueVariants.values()].sort((a, b) => a.height - b.height || a.width - b.width);
    const options = [new Option('Máxima disponible', 'max'), new Option('Automática · según conexión', 'auto')];
    for (const track of choices) {
      const rate = track.bandwidth ? ` · ${(track.bandwidth / 1_000_000).toFixed(2)} Mb/s` : '';
      const option = new Option(`${track.height}p (${track.width}×${track.height})${rate}`, String(track.id));
      options.push(option);
    }
    if (options.length !== qualitySelect.options.length || options.some((option, index) =>
      option.value !== qualitySelect.options[index].value || option.textContent !== qualitySelect.options[index].textContent)) {
      qualitySelect.replaceChildren(...options);
    }
    qualitySelect.value = qualityMode;
    if (qualitySelect.selectedIndex < 0) qualitySelect.value = 'max';
    qualitySelect.disabled = choices.length === 0;
    const active = variants.find((track) => track.active);
    const qualityIndicator = document.querySelector('#active-quality');
    if (qualityIndicator) {
      const height = video.videoHeight || active?.height || 0;
      qualityIndicator.textContent = height ? `${height}P` : '';
      qualityIndicator.hidden = !height;
    }
    const stats = player.getStats();
    const actual = video.videoWidth && video.videoHeight ? `${video.videoWidth}×${video.videoHeight}` : 'aún sin fotogramas';
    const selected = active ? `${active.width}×${active.height}` : 'sin variante activa';
    const estimate = stats.estimatedBandwidth ? ` · estimación ABR ${(stats.estimatedBandwidth / 1_000_000).toFixed(2)} Mb/s` : '';
    const available = choices.length ? choices.map((track) => `${track.height}p`).join(', ') : 'ninguna variante con dimensiones';
    qualityStatus.textContent = `Resolución real: ${actual} · variante activa: ${selected} · disponibles: ${available}${estimate}${qualityMode === 'auto' ? ' · modo automático' : qualityMode === 'max' ? ' · máxima disponible' : ' · calidad fija'}`;
    scheduleRoomCatalogPublication();
  }
  qualitySelect.addEventListener('change', () => {
    if (!player) {
      if (hasRoom && roomMediaAvailable && qualitySelect.value.startsWith('room:')) {
        const value = qualitySelect.value.slice('room:'.length);
        const qualityHeight = value === 'auto' ? 0 : Number(value);
        if (Number.isInteger(qualityHeight) && qualityHeight >= 0) {
          window.dispatchEvent(new CustomEvent('watchparty:remote-preferences', { detail: { qualityHeight } }));
          qualityStatus.textContent = qualityHeight
            ? `Solicitando ${qualityHeight}p al anfitrión.`
            : 'Solicitando calidad automática al anfitrión.';
        }
      }
      return;
    }
    if (qualitySelect.value === 'auto') {
      qualityMode = 'auto';
      player.configure({ abr: { enabled: true } });
      refreshQualityControls();
      return;
    }
    if (qualitySelect.value === 'max') {
      qualityMode = 'max';
      selectMaximumQuality();
      refreshQualityControls();
      return;
    }
    const variant = player.getVariantTracks().find((track) => String(track.id) === qualitySelect.value);
    if (!variant) return;
    qualityMode = String(variant.id);
    player.configure({ abr: { enabled: false } });
    player.selectVariantTrack(variant, true);
    refreshQualityControls();
  });
  video.addEventListener('resize', refreshQualityControls);
  function assTime(value) {
    const match = String(value).trim().match(/^(\d+):(\d{2}):(\d{2})[.,](\d{1,2})$/);
    if (!match) return '00:00:00.000';
    const hours = String(Number(match[1])).padStart(2, '0');
    const millis = String(Number(match[4]) * (match[4].length === 1 ? 100 : 10)).padStart(3, '0');
    return `${hours}:${match[2]}:${match[3]}.${millis}`;
  }
  function decodeSubtitleBytes(buffer) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    return new TextDecoder('utf-8').decode(bytes);
  }
  function detectSubtitleFormat(raw, advertised) {
    const source = String(raw).replace(/^\uFEFF/, '').replace(/\0/g, '').trimStart();
    const hint = String(advertised || '').toLowerCase();
    if (/^WEBVTT(?:\s|$)/i.test(source) || /^\d{2}:\d{2}:\d{2}\.\d{3}\s+-->/.test(source)) return 'vtt';
    if (/^\[Script Info\]/i.test(source) || /^\[Events\]/im.test(source)) return 'ass';
    if (/^\s*\d+\s*\n\d{2}:\d{2}:\d{2},\d{3}/.test(source)) return 'srt';
    if (hint.includes('ass') || hint.includes('ssa')) return 'ass';
    if (hint.includes('vtt')) return 'vtt';
    if (hint.includes('srt')) return 'srt';
    return 'unknown';
  }
  function captionInset(vtt) {
    const lines = vtt.split('\n');
    const preferredLine = '95%,end';
    for (let index = 0; index < lines.length; index += 1) {
      const cueTiming = lines[index];
      if (!cueTiming.includes('-->')) continue;
      // Anchor the cue box's bottom edge to a continuous 95% viewport offset.
      // This gives one- and multi-line cues the same 5% bottom inset.
      const lineSetting = /(^|\s)line:(auto|-?\d+(?:\.\d+)?%?)(?:,([^\s]+))?/i;
      const match = cueTiming.match(lineSetting);
      if (!match) {
        lines[index] = `${cueTiming} line:${preferredLine}`;
        continue;
      }
      const [, space, value] = match;
      const percent = Number.parseFloat(value);
      const fromBottom = value.toLowerCase() === 'auto'
        || (value.endsWith('%') && percent >= 89)
        || (!value.endsWith('%') && percent < 0);
      if (fromBottom) lines[index] = cueTiming.replace(lineSetting, `${space}line:${preferredLine}`);
    }
    return lines.join('\n');
  }
  function assTextToVtt(rawText, baseStyle, styles) {
    const state = { ...baseStyle };
    const open = [];
    let output = '';
    const closeAll = () => { while (open.length) output += `</${open.pop()}>`; };
    for (const token of rawText.split(/(\{[^}]*\})/g)) {
      if (!token) continue;
      if (token.startsWith('{') && token.endsWith('}')) {
        for (const rawTag of token.slice(1, -1).split('\\')) {
          const tag = rawTag.trim();
          if (!tag) continue;
          if (/^r(.*)$/i.test(tag)) {
            const target = tag.slice(1).replace(/^\*/, '').trim().toLowerCase();
            Object.assign(state, (target && styles.get(target)) || baseStyle);
          } else if (/^i[01]$/i.test(tag)) {
            state.i = tag[1] === '1';
          } else if (/^b\d+$/i.test(tag)) {
            state.b = Number(tag.slice(1)) !== 0;
          } else if (/^u[01]$/i.test(tag)) {
            state.u = tag[1] === '1';
          }
        }
        continue;
      }
      const escaped = token
        .replace(/\\[Nn]/g, '\n')
        .replace(/\\h/g, '\u00a0')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      if (!escaped) continue;
      const desired = ['b', 'i', 'u'].filter((tag) => state[tag]);
      if (desired.length !== open.length || desired.some((tag, idx) => open[idx] !== tag)) {
        closeAll();
        for (const tag of desired) { output += `<${tag}>`; open.push(tag); }
      }
      output += escaped;
    }
    closeAll();
    return output;
  }
  function subtitleAsVtt(raw, format) {
    const source = String(raw).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    if (format === 'vtt' || /^WEBVTT(?:\s|$)/m.test(source) || /^\d{2}:\d{2}:\d{2}\.\d{3}\s+-->/m.test(source)) return captionInset(source.startsWith('WEBVTT') ? source : `WEBVTT\n\n${source}`);
    if (format === 'srt' || /^\s*\d+\s*\n\d{2}:\d{2}:\d{2},\d{3}/.test(source)) {
      return captionInset(`WEBVTT\n\n${source.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')}`);
    }
    if (format !== 'ass') throw new Error(`Formato de subtítulos no compatible: ${format || 'desconocido'}`);
    let section = '';
    let styleFields = [];
    let eventFields = [];
    const styles = new Map();
    const cues = [];
    const emptyStyle = { b: false, i: false, u: false };
    for (const line of source.split('\n')) {
      const sectionMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
      if (sectionMatch) { section = sectionMatch[1].trim().toLowerCase(); continue; }
      const formatMatch = line.match(/^\s*Format:\s*(.+)$/i);
      if (formatMatch) {
        const parsedFields = formatMatch[1].split(',').map((x) => x.trim().toLowerCase());
        if (section === 'v4+ styles' || section === 'v4 styles') styleFields = parsedFields;
        else if (section === 'events') eventFields = parsedFields;
        continue;
      }
      if ((section === 'v4+ styles' || section === 'v4 styles') && /^\s*Style:/i.test(line) && styleFields.length) {
        const values = line.replace(/^\s*Style:\s*/i, '').split(',');
        const name = values[styleFields.indexOf('name')]?.replace(/^\*/, '').trim().toLowerCase();
        if (!name) continue;
        const flag = (field) => {
          const idx = styleFields.indexOf(field);
          return idx >= 0 && Number(values[idx]?.trim() || 0) !== 0;
        };
        styles.set(name, { b: flag('bold'), i: flag('italic'), u: flag('underline') });
        continue;
      }
      if (section !== 'events' || !/^\s*Dialogue:/i.test(line) || !eventFields.length) continue;
      const values = line.replace(/^\s*Dialogue:\s*/i, '').split(',');
      const textIndex = eventFields.indexOf('text');
      if (textIndex < 0 || values.length < eventFields.length) continue;
      const styleName = values[eventFields.indexOf('style')]?.replace(/^\*/, '').trim().toLowerCase() || '';
      const formatted = assTextToVtt(values.slice(textIndex).join(','), styles.get(styleName) || emptyStyle, styles);
      const start = assTime(values[eventFields.indexOf('start')]);
      const end = assTime(values[eventFields.indexOf('end')]);
      if (start < end && formatted.replace(/<[^>]+>/g, '').trim()) cues.push(`${start} --> ${end}\n${formatted}`);
    }
    if (!cues.length) throw new Error('El archivo ASS no contiene diálogos WebVTT convertibles.');
    return captionInset(`WEBVTT\n\n${cues.join('\n\n')}`);
  }
  async function loadExternalSubtitle(index) {
    if (externalTextTracks.has(index)) return externalTextTracks.get(index);
    const item = subtitleCatalog[index];
    if (!item) throw new Error('La pista externa ya no está en el catálogo de playback.');
    let vtt = '';
    const roomTrack = roomSubtitleVtts[index];
    if (!player && hasRoom && roomMediaAvailable && typeof roomTrack?.vtt === 'string') {
      vtt = roomTrack.vtt;
    } else {
      const result = await bridge('SUBTITLE_DATA', { sessionKey, trackIndex: index }, 30000);
      if (!result.ok) throw new Error(`Subtítulo HTTP ${result.status ?? 'sin respuesta'}: ${result.reason || 'rechazado'}`);
      const raw = decodeSubtitleBytes(decodeBase64(result.bodyBase64));
      const format = detectSubtitleFormat(raw, item.format);
      if (format === 'unknown') {
        throw new Error(`formato no reconocido; playback=${item.format || 'sin formato'}, HTTP=${result.status}, tipo=${result.contentType || 'desconocido'}, bytes=${new Blob([raw]).size}`);
      }
      vtt = subtitleAsVtt(raw, format);
    }
    const objectUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt;charset=utf-8' }));
    subtitleObjectUrls.add(objectUrl);
    const language = item.locale || item.language || 'und';
    const kind = item.caption ? 'captions' : 'subtitles';
    const label = `${languageName(language)}${item.forced ? ' · forzados' : ''}`;
    const track = await player.addTextTrackAsync(objectUrl, language, kind, 'text/vtt', undefined, label, Boolean(item.forced));
    externalTextTracks.set(index, track);
    return track;
  }
  function refreshTrackControls() {
    if (!player) return;
    audioTracks = player.getAudioTracks();
    textTracks = player.getTextTracks();

    audioSelect.replaceChildren();
    if (audioVersions.length > 1) {
      audioVersions.forEach((version) => {
        const option = new Option(versionLabel(version), `version:${version.id}`);
        option.selected = version.id === currentEpisodeId;
        audioSelect.add(option);
      });
      audioSelect.disabled = false;
    } else if (!audioTracks.length) {
      audioSelect.add(new Option('Sin pistas de audio en el manifiesto', ''));
      audioSelect.disabled = true;
    } else {
      audioTracks.forEach((track, index) => audioSelect.add(new Option(trackLabel(track), String(index))));
      const activeAudio = audioTracks.findIndex((track) => track.active);
      audioSelect.value = String(activeAudio >= 0 ? activeAudio : 0);
      audioSelect.disabled = false;
    }

    textSelect.replaceChildren();
    textSelect.add(new Option('Desactivados', ''));
    textTracks.forEach((track, index) => textSelect.add(new Option(trackLabel(track), `manifest:${index}`)));
    subtitleCatalog.forEach((track, index) => {
      const language = track.locale || track.language || 'und';
      const suffix = track.caption ? ' · CC' : track.forced ? ' · forzados' : '';
      textSelect.add(new Option(`${languageName(language)}${suffix}`, `external:${index}`));
    });
    const activeText = textTracks.findIndex((track) => track.active);
    if (activeText >= 0) textSelect.value = `manifest:${activeText}`;
    else {
      const activeExternal = [...externalTextTracks.entries()].find(([, track]) => track.active);
      textSelect.value = activeExternal ? `external:${activeExternal[0]}` : '';
    }
    textSelect.disabled = !textTracks.length && !subtitleCatalog.length;

    const audioCount = audioVersions.length > 1 ? `${audioVersions.length} versiones de audio` : `${audioTracks.length} pista(s) de audio`;
    const textCount = textTracks.length + subtitleCatalog.length;
    trackStatus.textContent = `${audioCount} · ${textCount} pista(s) de subtítulos${subtitleCatalog.length ? ` (${subtitleCatalog.length} externas al manifiesto)` : ''}`;
    refreshQualityControls();
  }
  async function handleAudioSelectionChange() {
    rememberAudioPreference();
    if (audioSelect.value.startsWith('version:')) {
      const nextId = audioSelect.value.slice('version:'.length);
      if ((!player && !(hasRoom && roomMediaAvailable)) || audioSwitching || !nextId || nextId === currentEpisodeId) return;
      audioSwitching = true;
      const time = video.currentTime;
      const shouldResume = !video.paused;
      void saveProgressCheckpoint(true);
      const preferredHeight = player?.getVariantTracks().find((track) => String(track.id) === qualityMode)?.height || 0;
      audioSelect.disabled = true;
      trackStatus.textContent = 'Cambiando a otra versión de audio…';
      try {
        if (!player && hasRoom && roomMediaAvailable) {
          const requestId = crypto.randomUUID();
          const sent = roomSocketSend({ type: 'AUDIO_VERSION_REQUEST', requestId, versionId: nextId });
          if (!sent) throw new Error('No hay conexión con el proveedor de la sala.');
          trackStatus.textContent = 'Solicitando al proveedor cambiar la versión de audio…';
          return;
        }
        const playback = await bridge(hasRoom ? 'ROOM_SESSION' : 'PLAYBACK', {
          ...(hasRoom ? { roomCode } : {}),
          episodeId: nextId,
          locale: 'es-419',
          replaceSessionKey: sessionKey,
        }, 45000);
        if (!playback.ok) throw new Error(playback.reason || `Playback HTTP ${playback.status ?? 'fallido'}`);
        const manifest = findManifest(playback.data);
        if (!manifest) throw new Error('La respuesta de esa versión no incluye manifiesto.');
        sessionKey = playback.sessionKey;
        currentEpisodeId = nextId;
        audioVersions = playback.versions || audioVersions;
        subtitleCatalog = playback.subtitles || [];
        cleanupExternalTracks();
        await player.load(manifest, time);
        if (hasRoom) await registerRoomSession(playback.sessionKey);
        restoreQualityAfterLoad(preferredHeight);
        refreshTrackControls();
        if (!applyingTrackPreferences) await applySavedSubtitlePreference();
        if (shouldResume) await video.play();
        status('Pista de audio cambiada: ' + versionLabel(audioVersions.find((x) => x.id === currentEpisodeId) || { audioLocale: 'und' }) + '.', { level: 'SUCCESS', category: 'AUDIO', event: 'AUDIO_CHANGED' });
      } catch (error) {
        if (isSignedCloudFrontSegmentRejection(error)) {
          try {
            status('El CDN rechazó un segmento firmado; se inició una renovación de playback.', { level: 'WARNING', category: 'REPRODUCCIÓN', event: 'CDN_SEGMENT_REJECTED' });
            const refreshed = await bridge(hasRoom ? 'ROOM_SESSION' : 'PLAYBACK', {
              ...(hasRoom ? { roomCode } : {}),
              episodeId: nextId,
              locale: 'es-419',
              replaceSessionKey: sessionKey,
            }, 45000);
            if (!refreshed.ok) throw new Error(refreshed.reason || `Playback HTTP ${refreshed.status ?? 'fallido'}`);
            const refreshedManifest = findManifest(refreshed.data);
            if (!refreshedManifest) throw new Error('El playback renovado no incluye manifiesto.');
            sessionKey = refreshed.sessionKey;
            currentEpisodeId = nextId;
            audioVersions = refreshed.versions || audioVersions;
            subtitleCatalog = refreshed.subtitles || subtitleCatalog;
            await player.load(refreshedManifest, time);
            if (hasRoom) await registerRoomSession(refreshed.sessionKey);
            restoreQualityAfterLoad(preferredHeight);
            refreshTrackControls();
            if (!applyingTrackPreferences) await applySavedSubtitlePreference();
            if (shouldResume) await video.play();
            status('Pista de audio cambiada: ' + versionLabel(audioVersions.find((x) => x.id === currentEpisodeId) || { audioLocale: 'und' }) + '. URL de CDN renovada tras HTTP 403.', { level: 'SUCCESS', category: 'AUDIO', event: 'AUDIO_CHANGED' });
          } catch (refreshError) {
            const originalDetails = Array.isArray(error?.data) ? `\n${shakaFailureDetails(error)}` : '';
            status('Falló la renovación de playback: ' + refreshError.message + originalDetails, { level: 'ERROR', category: 'SESIÓN', event: 'PLAYBACK_REFRESH_FAILED' });
            refreshTrackControls();
          }
          return;
        }
        const details = Array.isArray(error?.data) ? `\n${shakaFailureDetails(error)}` : '';
        status('No se pudo cambiar la versión de audio: ' + error.message + details, { level: 'ERROR', category: 'AUDIO', event: 'AUDIO_SWITCH_FAILED' });
        refreshTrackControls();
      } finally { audioSelect.disabled = false; audioSwitching = false; }
      return;
    }
    const track = audioTracks[Number(audioSelect.value.replace('track:', ''))];
    if (player && track) {
      player.selectAudioTrack(track, 4);
      trackStatus.textContent = 'Solicitando cambio de pista de audio…';
    }
  }
  audioSelect.addEventListener('change', () => { void handleAudioSelectionChange(); });
  async function handleTextSelectionChange() {
    rememberSubtitlePreference();
    if (!player) {
      if (hasRoom && !extensionAvailable && roomMediaAvailable) {
        window.dispatchEvent(new CustomEvent('watchparty:remote-preferences', {
          detail: { subtitleLocale: textLocaleForSelection(textSelect.value) },
        }));
        trackStatus.textContent = textSelect.value
          ? 'Preferencia de subtítulos enviada al anfitrión.'
          : 'Solicitud para desactivar subtítulos enviada al anfitrión.';
      }
      return;
    }
    const [source, rawIndex] = textSelect.value.split(':');
    try {
      if (!textSelect.value) {
        player.selectTextTrack(null);
      } else if (source === 'manifest') {
        const track = textTracks[Number(rawIndex)];
        player.selectTextTrack(track);
      } else if (source === 'external') {
        const track = await loadExternalSubtitle(Number(rawIndex));
        player.selectTextTrack(track);
      }
      refreshTrackControls();
    } catch (error) {
      trackStatus.textContent = `Error cargando subtítulo: ${error.message}`;
      textSelect.value = '';
    }
  }
  textSelect.addEventListener('change', () => { void handleTextSelectionChange(); });
  function bridge(type, payload = {}, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const requestId = crypto.randomUUID();
      const timer = setTimeout(() => {
        pending.delete(requestId);
        reject(new Error('La extensión no respondió a tiempo.'));
      }, timeoutMs);
      pending.set(requestId, { resolve, reject, timer, type });
      window.postMessage({ type: `CR_LOCAL_BRIDGE_${type}`, requestId, ...payload }, location.origin);
    });
  }
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin || !event.data) return;
    const entry = pending.get(event.data.requestId);
    if (!entry || event.data.type !== `CR_LOCAL_BRIDGE_${entry.type}_RESULT`) return;
    clearTimeout(entry.timer);
    pending.delete(event.data.requestId);
    entry.resolve(event.data);
  });

  function findManifest(value, depth = 0) {
    if (!value || typeof value !== 'object' || depth > 8) return '';
    for (const key of ['url', 'manifest_url', 'manifestUrl', 'stream_url']) {
      if (typeof value[key] === 'string' && /\.mpd(?:[?#]|$)|\.m3u8(?:[?#]|$)/i.test(value[key])) return value[key];
    }
    for (const child of Object.values(value)) {
      const found = findManifest(child, depth + 1);
      if (found) return found;
    }
    return '';
  }
  function decodeBase64(value) {
    const raw = atob(value);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
  }
  function encodeBase64(value) {
    const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  }
  function safeRequestTarget(uri) {
    try {
      const url = new URL(uri);
      const queryKeys = [...new Set([...url.searchParams.keys()])]
        .filter((key) => /^[a-z0-9_-]{1,32}$/i.test(key))
        .sort();
      return `${url.hostname}${url.pathname}${queryKeys.length ? ` [query keys: ${queryKeys.join(', ')}]` : ''}`;
    } catch {
      return String(uri).split('?')[0].slice(0, 120);
    }
  }
  function diagnosticRequestUri(uri) {
    if (typeof uri !== 'string' || !uri) return '';
    try {
      const parsed = new URL(uri);
      if (parsed.protocol === 'crbridge:' && parsed.hostname === 'resource') {
        const target = parsed.searchParams.get('target');
        if (!target) return '';
        const original = new URL(target);
        if (original.protocol !== 'https:' || !original.hostname || original.username || original.password) return '';
        return original.href;
      }
      return uri;
    } catch {
      return '';
    }
  }
  function requestKind(type) {
    const kinds = shaka.net.NetworkingEngine.RequestType;
    return Object.entries(kinds).find(([, value]) => value === type)?.[0] || `tipo ${type}`;
  }
  function cloudFrontPolicyInfo(uri) {
    try {
      const policy = new URL(uri).searchParams.get('Policy');
      if (!policy) return '';
      let encoded = policy.replace(/ /g, '+').replace(/-/g, '+').replace(/_/g, '/');
      encoded += '='.repeat((4 - encoded.length % 4) % 4);
      const binary = atob(encoded);
      const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
      const document = JSON.parse(new TextDecoder().decode(bytes));
      const statement = document?.Statement?.[0];
      const condition = statement?.Condition;
      const expiry = Number(condition?.DateLessThan?.['AWS:EpochTime']);
      const notBefore = Number(condition?.DateGreaterThan?.['AWS:EpochTime']);
      const details = [];
      if (typeof statement?.Resource === 'string') {
        const requestUrl = new URL(uri);
        for (const key of ['Policy', 'Signature', 'Key-Pair-Id']) requestUrl.searchParams.delete(key);
        const resourcePattern = statement.Resource
          .replace(/[.+^${}()|[\]\\]/g, '\\$&')
          .replace(/\*/g, '.*');
        const included = new RegExp(`^${resourcePattern}$`).test(requestUrl.href);
        details.push(`ruta incluida en política: ${included ? 'sí' : 'no'}`);
      }
      if (Number.isFinite(expiry) && expiry > 0) {
        details.push(`firma vence ${new Date(expiry * 1000).toISOString()}${expiry * 1000 <= Date.now() ? ' (expirada)' : ''}`);
      }
      if (Number.isFinite(notBefore) && notBefore > 0 && notBefore * 1000 > Date.now()) {
        details.push(`firma válida desde ${new Date(notBefore * 1000).toISOString()}`);
      }
      return details.join(', ');
    } catch { return ''; }
  }
  function isSignedCloudFrontSegmentRejection(error) {
    const data = Array.isArray(error?.data) ? error.data : [];
    if (Number(data[1]) !== 403 || !Number.isFinite(data[4]) ||
      data[4] !== shaka.net.NetworkingEngine.RequestType.SEGMENT) return false;
    const rawUri = typeof data[0] === 'string' ? data[0] : '';
    const uri = requestKinds.get(rawUri)?.diagnosticUri || rawUri;
    try {
      const url = new URL(uri);
      if (!url.hostname.endsWith('.crunchyrollcdn.com')) return false;
      return ['Policy', 'Signature', 'Key-Pair-Id'].every((key) => url.searchParams.has(key));
    } catch { return false; }
  }
  function cloudFrontErrorClass(responseText) {
    if (typeof responseText !== 'string' || responseText.length > 12000) return '';
    const code = responseText.match(/<Code>\s*([^<]{1,100})\s*<\/Code>/i)?.[1]?.trim() || '';
    const message = responseText.match(/<Message>\s*([^<]{1,500})\s*<\/Message>/i)?.[1]?.trim().toLowerCase() || '';
    const category = /expired|expiration/.test(message) ? 'expired'
      : /signature.*(does not match|mismatch)|does not match.*signature/.test(message) ? 'signature mismatch'
        : /not yet valid|before the allowed/.test(message) ? 'not yet valid'
          : /key.?pair|public key/.test(message) ? 'key pair rejected'
            : /access.?denied/.test(message) ? 'access denied' : '';
    if (code) return `CloudFront=${code}${category ? ` (${category})` : ''}`;
    if (/cloudfront|request could not be satisfied/i.test(responseText)) return 'CloudFront=403 page';
    return '';
  }
  function shakaFailureDetails(error) {
    const data = Array.isArray(error?.data) ? error.data : [];
    const uri = typeof data[0] === 'string' ? data[0] : '';
    const mapped = uri ? requestKinds.get(uri) : null;
    const diagnosticUri = mapped?.diagnosticUri || diagnosticRequestUri(uri);
    const target = mapped?.target || (diagnosticUri ? safeRequestTarget(diagnosticUri) : (uri ? safeRequestTarget(uri) : 'sin identificar'));
    const requestType = Number.isFinite(data[4])
      ? Object.entries(shaka.net.NetworkingEngine.RequestType).find(([, value]) => value === data[4])?.[0]
      : '';
    const kind = mapped?.kind || (uri.startsWith('crbridge://resource')
      ? (requestType || 'RESOURCE')
      : (uri ? 'solicitud Shaka' : 'sin identificar'));
    const cause = data.find((item) => item && typeof item === 'object' && (item.name || item.message));
    const causeText = cause ? `${cause.name || 'Error'}: ${cause.message || 'sin mensaje'}` : '';
    const httpStatus = Number.isFinite(data[1]) ? ` · HTTP ${data[1]}` : '';
    const rawHeaders = data[3];
    const headerEntries = rawHeaders instanceof Map ? [...rawHeaders.entries()] : Object.entries(rawHeaders || {});
    const safeHeaderNames = new Set(['content-type', 'server', 'via', 'x-cache', 'x-request-id', 'x-amz-cf-pop', 'cf-ray']);
    const responseInfo = headerEntries
      .filter(([name, value]) => safeHeaderNames.has(String(name).toLowerCase()) && typeof value === 'string' && value.length <= 160 && !/[\r\n]/.test(value))
      .map(([name, value]) => `${String(name).toLowerCase()}=${value}`)
      .join(', ');
    const cloudFrontInfo = cloudFrontErrorClass(data[2]);
    const policyInfo = cloudFrontPolicyInfo(diagnosticUri || uri);
    const signedUrlInfo = [cloudFrontInfo, policyInfo].filter(Boolean).join(' · ');
    return `Petición: ${kind}${requestType && kind === 'solicitud Shaka' ? ` (${requestType})` : ''} · ${target}${httpStatus}${responseInfo ? ` · ${responseInfo}` : ''}${signedUrlInfo ? ` · ${signedUrlInfo}` : ''}${causeText ? `\nDetalle del navegador: ${causeText}` : ''}`;
  }
  if (window.shaka) {
    shaka.net.NetworkingEngine.registerScheme('roommanifest', (uri) => {
      const promise = Promise.resolve().then(() => {
        if (!roomManifestDescriptor?.bodyBase64 || !roomManifestDescriptor?.manifestUrl) {
          throw new Error('El manifiesto compartido de la sala no está disponible.');
        }
        return {
          uri: roomManifestDescriptor.manifestUrl,
          originalUri: uri,
          data: decodeBase64(roomManifestDescriptor.bodyBase64),
          headers: { 'content-type': roomManifestDescriptor.contentType || 'application/dash+xml' },
          timeMs: 0,
          fromCache: false,
        };
      });
      return new shaka.util.AbortableOperation(promise, () => { });
    });
    shaka.net.NetworkingEngine.registerScheme('roomlicense', (uri, request) => {
      let canceled = false;
      const promise = relayRoomLicenseChallenge(encodeBase64(request.body || new Uint8Array(0)))
        .then((result) => {
          if (canceled) throw new Error('Solicitud de licencia cancelada.');
          return {
            uri,
            originalUri: uri,
            data: decodeBase64(result.bodyBase64),
            headers: result.contentType ? { 'content-type': result.contentType } : {},
            timeMs: 0,
            fromCache: false,
          };
        });
      return new shaka.util.AbortableOperation(promise, () => { canceled = true; });
    });
    shaka.net.NetworkingEngine.registerScheme('roomresource', (uri, request) => {
      let canceled = false;
      const promise = (async () => {
        const parsed = new URL(uri);
        const targetUrl = parsed.searchParams.get('target') || '';
        if (!targetUrl) throw new Error('Recurso de sala sin URL de destino.');
        const resourceType = requestKinds.get(uri)?.kind === 'MANIFEST' ? 'MANIFEST' : 'SEGMENT';
        const allowedHeaders = {};
        for (const [name, value] of Object.entries(request.headers || {})) {
          if (['range', 'if-range', 'accept'].includes(name.toLowerCase())) allowedHeaders[name] = value;
        }
        const result = await relayRoomResourceChallenge(targetUrl, resourceType, allowedHeaders, 68000);
        if (canceled) throw new Error('Solicitud de recurso de sala cancelada.');
        if (!result.ok) {
          const rejectedTarget = safeRequestTarget(result.finalUrl || targetUrl);
          throw new Error(`Recurso de sala HTTP ${result.status ?? 'sin respuesta'} · ${rejectedTarget}${result.upstreamCode ? ` · x-cr-error-code ${result.upstreamCode}` : ''} · ${result.reason || 'rechazado'}`);
        }
        return {
          uri: result.finalUrl || targetUrl,
          originalUri: targetUrl,
          data: decodeBase64(result.bodyBase64),
          headers: result.headers || {},
          timeMs: 0,
          fromCache: false,
        };
      })();
      return new shaka.util.AbortableOperation(promise, () => { canceled = true; });
    });
    shaka.net.NetworkingEngine.registerScheme('crbridge', (uri, request) => {
      let canceled = false;
      const promise = (async () => {
        const bridgeUrl = new URL(uri);
        let messageType;
        let payload;
        if (bridgeUrl.hostname === 'license') {
          messageType = 'LICENSE';
          payload = { sessionKey, challengeBase64: encodeBase64(request.body || new ArrayBuffer(0)) };
        } else if (bridgeUrl.hostname === 'resource') {
          messageType = 'RESOURCE';
          const allowedHeaders = {};
          for (const [name, value] of Object.entries(request.headers || {})) {
            if (['range', 'if-range', 'accept'].includes(name.toLowerCase())) allowedHeaders[name] = value;
          }
          payload = {
            sessionKey,
            targetUrl: bridgeUrl.searchParams.get('target') || '',
            resourceType: requestKinds.get(uri)?.kind === 'MANIFEST' ? 'MANIFEST' : 'SEGMENT',
            method: request.method || 'GET',
            headers: allowedHeaders,
          };
        } else {
          throw new Error('Ruta de red desconocida en el puente.');
        }
        const result = await bridge(messageType, payload, 45000);
        if (canceled) throw new Error('Solicitud de licencia cancelada.');
        if (!result.ok) {
          const rejectedTarget = messageType === 'RESOURCE'
            ? safeRequestTarget(result.finalUrl || payload.targetUrl)
            : 'cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine';
          const rejectedType = messageType === 'RESOURCE'
            ? (result.headers?.['content-type'] || 'content-type desconocido')
            : (result.contentType || 'content-type desconocido');
          const edgeInfo = Object.entries(result.edgeDiagnostics || {}).map(([name, value]) => `${name}: ${value}`).join(' · ');
          throw new Error(`${messageType === 'LICENSE' ? 'Licencia' : 'Recurso'} HTTP ${result.status ?? 'sin respuesta'} · ${rejectedTarget} · ${rejectedType}${result.upstreamCode ? ` · x-cr-error-code ${result.upstreamCode}` : ''}${edgeInfo ? ` · ${edgeInfo}` : ''} · ${result.reason || 'rechazado'}`);
        }
        if (messageType === 'LICENSE') {
          licenseResponses++;
          lastLicenseFormat = result.licenseFormat || result.contentType || 'binaria';
        }
        if (messageType === 'RESOURCE' && result.cacheHit === true && !localMediaCacheHitLogged) {
          localMediaCacheHitLogged = true;
          appendLog({
            level: 'SUCCESS',
            category: 'REPRODUCCIÓN',
            event: 'LOCAL_MEDIA_CACHE_HIT',
            message: 'Se reutilizó un recurso multimedia desde la caché temporal local.',
            details: {
              episodeId: currentEpisodeId,
              resourceType: payload.resourceType,
              cacheAgeSeconds: Number.isFinite(result.cacheAgeSeconds) ? result.cacheAgeSeconds : 0,
            },
          });
        }
        if (messageType === 'RESOURCE' && hasRoom && extensionAvailable &&
          payload.resourceType === 'MANIFEST' &&
          typeof result.bodyBase64 === 'string') {
          roomManifestDescriptor = {
            manifestUrl: result.finalUrl || payload.targetUrl,
            bodyBase64: result.bodyBase64,
            contentType: result.headers?.['content-type'] || '',
          };
        }
        return {
          uri: messageType === 'RESOURCE' ? (result.finalUrl || payload.targetUrl) : uri,
          originalUri: messageType === 'RESOURCE' ? payload.targetUrl : uri,
          data: decodeBase64(result.bodyBase64),
          headers: messageType === 'RESOURCE'
            ? (result.headers || {})
            : (result.contentType ? { 'content-type': result.contentType } : {}),
          timeMs: 0,
          fromCache: result.cacheHit === true,
        };
      })();
      return new shaka.util.AbortableOperation(promise, () => { canceled = true; });
    });
  }

  function setExtensionAvailability(available, reason = '') {
    extensionAvailable = available;
    document.body.dataset.extensionAvailable = String(available);
    const canPlayRoomMedia = hasRoom && roomMediaAvailable;
    document.body.classList.toggle('extension-locked', !available && !canPlayRoomMedia);
    if (playerShell) playerShell.inert = false;
    if (catalogPickersContainer) catalogPickersContainer.inert = false;
    if (headerSearchForm) headerSearchForm.inert = !available;
    episodeInput.disabled = !available;
    startButton.disabled = !available && !canPlayRoomMedia;
    if (!available) {
      closeSearchResults();
      seasonPicker.disabled = true;
      episodePicker.disabled = true;
      if (reason) status(hasRoom
        ? (roomExtensionVerifiedUsers > 0
          ? (roomMediaAvailable
            ? 'Modo espectador activo. Medios compartidos disponibles; el relay DRM corresponde a otro participante.'
            : 'Extensión remota verificada. Esperando la publicación del manifiesto de reproducción.')
          : 'Esperando la activación de la extensión por un participante de la sala.')
        : reason, { category: 'EXTENSIÓN', event: 'EXTENSION_AVAILABILITY' });
      return;
    }
    seasonPicker.disabled = seasonPicker.options.length <= 1;
    episodePicker.disabled = episodePicker.options.length <= 1;
  }

  async function ensureExtensionReady(quiet = false) {
    try {
      const ping = await bridge('PING', {}, 2500);
      if (!ping.ready) {
        if (!quiet || extensionAvailable) setExtensionAvailability(false, 'Extensión no detectada. Instálala o actívala para usar el reproductor.');
        return false;
      }
      const result = await bridge('STATUS', {}, 5000);
      if (result.enabled === false) {
        if (!quiet || extensionAvailable) setExtensionAvailability(false, 'Complemento apagado. Enciéndelo desde su popup para usar el reproductor.');
        return false;
      }
      setExtensionAvailability(true);
      return result;
    } catch {
      if (!quiet || extensionAvailable) setExtensionAvailability(false, 'Extensión no detectada. Instálala o actívala para usar el reproductor.');
      return false;
    }
  }

  async function checkConnection() {
    const result = await ensureExtensionReady(false);
    if (!result) return false;
    status(result.connected
      ? `Sesión local disponible. Vigencia estimada: ${result.expiresInSeconds} s.`
      : 'No hay una sesión local vigente; se comprobará al solicitar un episodio.', { level: result.connected ? 'SUCCESS' : 'INFO', category: 'SESIÓN', event: 'LOCAL_SESSION_CHECK' });
    return true;
  }
  setExtensionAvailability(false);
  const connectionReady = checkConnection();
  window.addEventListener('focus', () => { touchRoomPresence(); void ensureExtensionReady(true); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { touchRoomPresence(); void ensureExtensionReady(true); }
  });
  window.setInterval(touchRoomPresence, 60000);

  function renderSearchMessage(message) {
    const paragraph = document.createElement('p');
    paragraph.className = 'search-message';
    paragraph.textContent = message;
    searchResults.replaceChildren(paragraph);
    searchResults.hidden = false;
    episodeInput.setAttribute('aria-expanded', 'true');
  }

  function closeSearchResults() {
    searchResults.hidden = true;
    episodeInput.setAttribute('aria-expanded', 'false');
  }

  function looksLikeEpisodeId(value) {
    return /^[A-Z0-9]{8,16}$/i.test(value) && /\d/.test(value);
  }

  let pendingEpisodeId = '';

  async function searchSeries(query) {
    if (query.length < 3) {
      if (query.length) renderSearchMessage('Escribe al menos 3 caracteres para buscar.');
      else closeSearchResults();
      return;
    }
    if (!(await ensureExtensionReady())) {
      closeSearchResults();
      return;
    }
    renderSearchMessage('Buscando en Crunchyroll…');
    const result = await bridge('CATALOG_SEARCH', { query, locale: 'es-419' }, 15000);
    if (episodeInput.value.trim() !== query) return;
    if (!result.ok) {
      if (result.reason === 'extension_disabled') setExtensionAvailability(false, 'Complemento apagado. Enciéndelo desde su popup para usar el reproductor.');
      renderSearchMessage(`No se pudo buscar en Crunchyroll (${result.reason || result.status || 'error'}).`);
      return;
    }
    if (!result.items.length) { renderSearchMessage('No se encontraron series con ese nombre.'); return; }
    const buttons = result.items.map((item) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'search-result';
      button.setAttribute('role', 'option');
      const title = document.createElement('span');
      title.textContent = item.title;
      if (typeof item.image === 'string' && /^https:\/\/[\w.-]*crunchyroll\.com\//i.test(item.image)) {
        const image = document.createElement('img');
        image.src = item.image;
        image.alt = '';
        image.loading = 'lazy';
        button.append(image);
      }
      button.append(title);
      button.addEventListener('click', () => selectSeries(item));
      return button;
    });
    searchResults.replaceChildren(...buttons);
    searchResults.hidden = false;
    episodeInput.setAttribute('aria-expanded', 'true');
  }

  async function selectSeries(series, restore = null) {
    const canUseCache = Boolean(restore && Array.isArray(restore.seasons) && restore.seasons.length);
    let items = canUseCache ? restore.seasons : null;
    if (!items) {
      if (!(await ensureExtensionReady())) return;
      closeSearchResults();
      if (!restore) status(`Búsqueda de temporadas iniciada para «${series.title}».`, { category: 'CATÁLOGO', event: 'SEASONS_SEARCH_STARTED' });
      const result = await bridge('CATALOG_SEASONS', { seriesId: series.id, locale: 'es-419' }, 20000);
      if (!result.ok) {
        if (result.reason === 'extension_disabled') setExtensionAvailability(false, 'Complemento apagado. Enciéndelo desde su popup para usar el reproductor.');
        else if (!restore) status(`No se pudieron obtener las temporadas de «${series.title}»: ${result.reason || result.status || 'error'}.`, { level: 'ERROR', category: 'CATÁLOGO', event: 'SEASONS_SEARCH_FAILED' });
        return;
      }
      items = result.items;
    }
    selectedSeries = series;
    const seriesTitleKey = String(series.title || '').trim().toLocaleLowerCase();
    cachedSeasons = items.map((season, index) => {
      const seasonTitle = String(season.title || '').trim();
      const isSeriesTitle = !seasonTitle || seasonTitle.toLocaleLowerCase() === seriesTitleKey;
      return { id: season.id, title: isSeriesTitle ? `Season ${index + 1}` : seasonTitle };
    });
    if (!restore) cachedEpisodesBySeason = {};
    selectedEpisodeId = restore?.episodeId?.toUpperCase() || '';
    currentSeasonId = '';
    currentTitle.textContent = series.title;
    episodeInput.value = series.title;
    episodePicker.replaceChildren(new Option('Selecciona una temporada', ''));
    episodePicker.disabled = true;
    renderEpisodeNumbers();
    seasonPicker.replaceChildren(new Option('Elige una temporada', ''), ...cachedSeasons.map((season) => new Option(season.title, season.id)));
    seasonPicker.disabled = !extensionAvailable || items.length === 0;
    const restoreEpisodeId = String(restore?.episodeId || '').toUpperCase();
    const cachedSeasonMatch = restoreEpisodeId
      ? items.find((season) => (cachedEpisodesBySeason[season.id] || restore?.episodesBySeason?.[season.id] || [])
        .some((episode) => String(episode.id || '').toUpperCase() === restoreEpisodeId))
      : null;
    const restoredSeason = restore?.seasonId && items.some((season) => season.id === restore.seasonId)
      ? restore.seasonId
      : cachedSeasonMatch?.id || '';
    if (restoredSeason) {
      seasonPicker.value = restoredSeason;
      await loadSeasonEpisodes(restoredSeason, restore.episodeId, true, restore?.episodesBySeason?.[restoredSeason] || null);
    } else if (items.length === 1) {
      seasonPicker.value = items[0].id;
      await loadSeasonEpisodes(items[0].id, restore?.episodeId || '', Boolean(restore), restore?.episodesBySeason?.[items[0].id] || null);
    }
    saveRoomState();
    if (!restore) status(items.length ? `Se encontraron ${items.length} temporadas para «${series.title}».` : `Crunchyroll no devolvió temporadas para «${series.title}».`, { level: items.length ? 'SUCCESS' : 'WARNING', category: 'CATÁLOGO', event: items.length ? 'SEASONS_LOADED' : 'SEASONS_EMPTY' });
  }

  async function loadSeasonEpisodes(seasonId, restoreEpisodeId = '', quiet = false, cachedList = null) {
    let items = Array.isArray(cachedList) && cachedList.length
      ? cachedList
      : (Array.isArray(cachedEpisodesBySeason[seasonId]) && cachedEpisodesBySeason[seasonId].length ? cachedEpisodesBySeason[seasonId] : null);
    if (!items) {
      if (!(await ensureExtensionReady())) {
        seasonPicker.value = currentSeasonId || '';
        return;
      }
      const result = await bridge('CATALOG_EPISODES', { seasonId, locale: 'es-419' }, 20000);
      if (!result.ok) {
        seasonPicker.value = currentSeasonId || '';
        if (result.reason === 'extension_disabled') setExtensionAvailability(false, 'Complemento apagado. Enciéndelo desde su popup para usar el reproductor.');
        else if (!quiet) status(`No se pudieron obtener los episodios (${result.reason || result.status || 'error'}).`, { level: 'ERROR', category: 'CATÁLOGO', event: 'EPISODES_LOAD_FAILED' });
        return;
      }
      items = result.items.map((episode, index) => ({ id: episode.id, number: episode.number || index + 1 }));
    }
    cachedEpisodesBySeason[seasonId] = items;
    currentSeasonId = seasonId;
    const normalizedRestoreEpisodeId = String(restoreEpisodeId || '').toUpperCase();
    const restoredEpisode = normalizedRestoreEpisodeId
      ? items.find((episode) => String(episode.id || '').toUpperCase() === normalizedRestoreEpisodeId)
      : null;
    selectedEpisodeId = restoredEpisode ? String(restoredEpisode.id).toUpperCase() : normalizedRestoreEpisodeId;
    episodePicker.replaceChildren(new Option('Elige un episodio', ''), ...items.map((episode, index) => {
      const number = episode.number || index + 1;
      return new Option(String(number), episode.id);
    }));
    episodePicker.disabled = !extensionAvailable || items.length === 0;
    if (restoredEpisode) episodePicker.value = String(restoredEpisode.id);
    else if (normalizedRestoreEpisodeId) {
      appendLog({
        level: 'WARNING', category: 'CATÁLOGO', event: 'RESTORED_EPISODE_NOT_IN_SEASON',
        message: 'El episodio guardado no aparece en la temporada restaurada.',
        details: { seasonId, episodeId: normalizedRestoreEpisodeId, episodeCount: items.length },
      });
    }
    renderEpisodeNumbers();
    saveRoomState();
    if (!quiet) status(`${items.length} episodios disponibles en esta temporada.`, { level: 'SUCCESS', category: 'CATÁLOGO', event: 'EPISODES_LOADED' });
  }

  episodeInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    const query = episodeInput.value.trim();
    if (looksLikeEpisodeId(query)) {
      closeSearchResults();
      return;
    }
    if (!query) {
      closeSearchResults();
      return;
    }
    searchTimer = window.setTimeout(() => searchSeries(query).catch((error) => renderSearchMessage(`Falló la búsqueda: ${error.message}`)), 800);
  });
  document.querySelector('#episode-search').addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(searchTimer);
    const query = episodeInput.value.trim();
    if (looksLikeEpisodeId(query)) {
      pendingEpisodeId = query.toUpperCase();
      startButton.click();
    } else searchSeries(query).catch((error) => renderSearchMessage(`Falló la búsqueda: ${error.message}`));
  });
  seasonPicker.addEventListener('change', () => {
    if (seasonPicker.value) loadSeasonEpisodes(seasonPicker.value);
  });
  episodePicker.addEventListener('change', () => {
    if (!episodePicker.value) return;
    pendingEpisodeId = episodePicker.value;
    startButton.click();
  });
  document.addEventListener('pointerdown', (event) => {
    if (!document.querySelector('#episode-search').contains(event.target)) closeSearchResults();
  });

  async function startPlayback({ restoreOnly = false, episodeId: restoredEpisodeId = '' } = {}) {
    const requestedEpisodeId = restoredEpisodeId || pendingEpisodeId || selectedEpisodeId || episodeInput.value.trim().toUpperCase();
    pendingEpisodeId = '';
    if (!extensionAvailable && roomMediaAvailable) {
      try { await video.play(); } catch { }
      return;
    }
    if (!/^[A-Z0-9]{8,16}$/.test(requestedEpisodeId)) {
      status('El identificador de episodio no tiene un formato válido.', { level: 'WARNING', category: 'SISTEMA', event: 'INVALID_EPISODE_ID' });
      return;
    }
    if (!(await ensureExtensionReady())) {
      if (currentEpisodeId && episodePicker.value !== currentEpisodeId) {
        episodePicker.value = currentEpisodeId;
        renderEpisodeNumbers();
      }
      return;
    }
    startButton.disabled = true;
    currentPhase = 'playback de Crunchyroll';
    licenseResponses = 0;
    lastLicenseFormat = 'todavía no recibida';
    const episodeId = requestedEpisodeId;
    const reloadPosition = reloadPlayhead?.episodeId === episodeId ? reloadPlayhead.position : 0;
    try {
      status(restoreOnly
        ? 'Buscando la sesión local guardada para restaurar la reproducción.'
        : 'Solicitud de acceso al episodio enviada a la extensión.', {
        category: 'SESIÓN', event: restoreOnly ? 'ROOM_PLAYBACK_RESTORE_REQUESTED' : 'PLAYBACK_ACCESS_REQUESTED',
      });
      const playback = await bridge('ROOM_SESSION', {
        roomCode,
        episodeId,
        locale: 'es-419',
        replaceSessionKey: sessionKey || undefined,
        restoreOnly,
      }, 45000);
      if (!playback.ok) {
        if (restoreOnly && playback.reason === 'room_session_cache_miss') {
          appendLog({ level: 'INFO', category: 'SESIÓN', event: 'ROOM_PLAYBACK_CACHE_MISS', message: 'No existe una sesión local reciente para restaurar; no se solicitó un nuevo playback.', details: { episodeId } });
          return;
        }
        if (playback.reason === 'extension_disabled') setExtensionAvailability(false, 'Complemento apagado. Enciéndelo desde su popup para usar el reproductor.');
        if (currentEpisodeId && episodePicker.value !== currentEpisodeId) {
          episodePicker.value = currentEpisodeId;
          renderEpisodeNumbers();
        }
        const isPlaybackLimit = playback.status === 429 || playback.upstreamCode === '4294';
        const limitHint = isPlaybackLimit
          ? playback.localCooldown
            ? `\nBloqueo local: no se envió una nueva solicitud. Espera ${playback.retryAfter || '900'} s antes de volver a intentar.`
            : `\nCrunchyroll está limitando las solicitudes. No vuelvas a intentar login ni playback por ahora. Espera${playback.retryAfter ? ` ${playback.retryAfter} s` : ' al menos 15 minutos'}; el bridge detendrá nuevos intentos localmente durante ese intervalo. Las sesiones antiguas pueden expirar en el servidor.`
          : '';
        const authHint = playback.reason === 'auto_refresh_failed'
          ? '\nLa pestaña oficial no emitió un bearer nuevo. Verificar que la sesión de Crunchyroll siga activa en este perfil de Firefox y reiniciar la reproducción.'
          : playback.reason === 'auto_refresh_cooldown'
            ? '\nLa renovación automática falló recientemente. La extensión volverá a intentarla después de dos minutos.'
            : playback.reason === 'direct_refresh_rate_limited'
              ? '\nCrunchyroll limitó la renovación directa. La extensión no enviará más solicitudes de renovación durante 15 minutos.' : '';
        const extensionHint = playback.reason === 'extension_disabled'
          ? '\nLa extensión debe estar habilitada desde su menú para iniciar la reproducción.' : '';
        const playbackBusyHint = playback.reason === 'playback_request_in_progress'
          ? '\nYa hay una solicitud de playback en curso en otra pestaña de este perfil. Espera a que termine antes de iniciar otra.' : '';
        status(`No se pudo obtener acceso al episodio (HTTP ${playback.status ?? 'sin respuesta'}${playback.upstreamCode ? `, código ${playback.upstreamCode}` : ''}). ${playback.upstreamMessage || ''} Motivo: ${playback.reason || 'respuesta no autorizada o inesperada'}${limitHint}${authHint}${extensionHint}${playbackBusyHint}`, { level: 'ERROR', category: 'SESIÓN', event: 'PLAYBACK_ACCESS_FAILED' });
        return;
      }
      const manifest = findManifest(playback.data);
      if (!manifest) {
        if (currentEpisodeId && episodePicker.value !== currentEpisodeId) {
          episodePicker.value = currentEpisodeId;
          renderEpisodeNumbers();
        }
        status(`Crunchyroll respondió HTTP ${playback.status}, pero no entregó un manifiesto válido.`, { level: 'ERROR', category: 'MANIFIESTO', event: 'MANIFEST_MISSING' });
        return;
      }
      if (!window.shaka || !shaka.Player.isBrowserSupported()) {
        if (currentEpisodeId && episodePicker.value !== currentEpisodeId) {
          episodePicker.value = currentEpisodeId;
          renderEpisodeNumbers();
        }
        status('El navegador no expone compatibilidad con Shaka/EME.', { level: 'ERROR', category: 'REPRODUCCIÓN', event: 'BROWSER_EME_UNSUPPORTED' });
        return;
      }
      try {
        await registerRoomSession(playback.sessionKey);
      } catch (registrationError) {
        status('La sesión de playback está lista, pero el relay de sala no fue verificado: ' + registrationError.message, { level: 'WARNING', category: 'SALA', event: 'ROOM_RELAY_UNVERIFIED' });
      }
      roomManifestDescriptor = null;
      roomMediaAvailable = false;
      roomPlaybackLoaded = false;
      if (activeProgressEpisodeId && activeProgressEpisodeId !== episodeId) void saveProgressCheckpoint(true);
      selectedEpisodeId = episodeId;
      if (!selectedSeries && looksLikeEpisodeId(episodeInput.value.trim())) {
        currentTitle.textContent = `Episodio ${episodeId}`;
        seasonPicker.replaceChildren(new Option('Pegar un ID omite la temporada', ''));
        seasonPicker.disabled = true;
        episodePicker.replaceChildren(new Option('Pegar un ID omite la lista', ''));
        episodePicker.disabled = true;
        renderEpisodeNumbers();
      }
      sessionKey = playback.sessionKey;
      currentEpisodeId = episodeId;
      currentTitle.textContent = selectedSeries?.title || `Episodio ${episodeId}`;
      saveRoomState();
      audioVersions = playback.versions || [];
      subtitleCatalog = playback.subtitles || [];
      cleanupExternalTracks();
      status(playback.cached
        ? 'Sesión local restaurada desde la caché temporal de la extensión.'
        : `Manifiesto recibido correctamente (HTTP ${playback.status}).`, {
        level: 'SUCCESS', category: 'MANIFIESTO', event: playback.cached ? 'ROOM_PLAYBACK_CACHE_RESTORED' : 'MANIFEST_RECEIVED',
        details: { audioVersions: audioVersions.length, externalSubtitleTracks: subtitleCatalog.length, sessionRefreshMethod: playback.refreshMethod || 'none', cacheAgeSeconds: playback.cacheAgeSeconds || 0 },
      });

      if (qualityMonitorTimer) { clearInterval(qualityMonitorTimer); qualityMonitorTimer = 0; }
      qualityMode = 'max';
      if (player) await player.destroy();
      player = null;
      audioTracks = [];
      textTracks = [];
      audioSelect.replaceChildren(new Option('Cargando pistas…', ''));
      textSelect.replaceChildren(new Option('Cargando pistas…', ''));
      audioSelect.disabled = true;
      textSelect.disabled = true;
      trackStatus.textContent = 'Leyendo las pistas del manifiesto…';
      currentPhase = 'inicialización de Shaka';
      player = new shaka.Player();
      if (playerShell) player.setVideoContainer(playerShell);
      await player.attach(video);
      player.addEventListener('trackschanged', refreshTrackControls);
      player.addEventListener('audiotrackschanged', refreshTrackControls);
      player.addEventListener('audiotrackchanged', refreshTrackControls);
      player.addEventListener('textchanged', refreshTrackControls);
      player.configure({ abr: { enabled: false }, drm: { servers: { 'com.widevine.alpha': 'crbridge://license' } } });
      player.getNetworkingEngine().registerRequestFilter((type, request) => {
        const kind = requestKind(type);
        const originalUris = [...(request.uris || [])];
        if (type === shaka.net.NetworkingEngine.RequestType.LICENSE) {
          request.uris = ['crbridge://license'];
          request.headers['Content-Type'] = 'application/octet-stream';
          requestKinds.set('crbridge://license', { kind, target: 'cr-license-proxy.prd.crunchyrollsvc.com/v1/license/widevine' });
        } else if (type === shaka.net.NetworkingEngine.RequestType.MANIFEST ||
          type === shaka.net.NetworkingEngine.RequestType.SEGMENT) {
          request.uris = originalUris.map((uri) => {
            try {
              const url = new URL(uri);
              const episodePrefix = `/playback/v2/manifest/${currentEpisodeId}/`;


              const isEpisodePlaybackResource = url.hostname === 'www.crunchyroll.com' &&
                url.pathname.startsWith(episodePrefix);
              const isManifestListedCdnCandidate = url.hostname.endsWith('.crunchyrollcdn.com') &&
                (type === shaka.net.NetworkingEngine.RequestType.MANIFEST ||
                  type === shaka.net.NetworkingEngine.RequestType.SEGMENT);
              if (url.protocol === 'https:' && (isEpisodePlaybackResource || isManifestListedCdnCandidate)) {
                const proxied = `crbridge://resource?target=${encodeURIComponent(uri)}`;
                const mapped = { kind, target: safeRequestTarget(uri), diagnosticUri: uri };
                requestKinds.set(proxied, mapped);
                requestKinds.set(uri, mapped);
                return proxied;
              }
            } catch { }
            requestKinds.set(uri, { kind, target: safeRequestTarget(uri) });
            return uri;
          });
        }
        for (const uri of request.uris || []) {
          if (!requestKinds.has(uri)) requestKinds.set(uri, { kind, target: safeRequestTarget(uri) });
        }
      });
      player.addEventListener('error', (event) => {
        const error = event.detail || {};
        const licenseInfo = error.code === 6008 ? `\nFormato de respuesta de licencia recibido: ${lastLicenseFormat}.` : '';
        status(`Error de Shaka ${error.code ?? 'desconocido'} (categoría ${error.category ?? 'desconocida'}). ${shakaFailureDetails(error)}${licenseInfo}`, { level: 'ERROR', category: 'REPRODUCCIÓN', event: 'SHAKA_ERROR', details: { code: error.code ?? null, category: error.category ?? null } });
      });
      currentPhase = 'carga del manifiesto, segmentos o licencia inicial';
      status('Carga de los primeros fragmentos de video y audio iniciada.', { category: 'REPRODUCCIÓN', event: 'SEGMENTS_LOADING' });
      progressTrackingEnabled = false;
      await player.load(manifest, reloadPosition > 0 ? reloadPosition : undefined);
      if (reloadPosition > 0) {
        try { sessionStorage.removeItem(RELOAD_PLAYHEAD_KEY); } catch { }
        reloadPlayhead = null;
        appendLog({
          level: 'SUCCESS',
          category: 'REPRODUCCIÓN',
          event: 'PLAYHEAD_RESTORED_AFTER_RELOAD',
          message: 'Se restauró la posición de reproducción guardada antes de recargar la página.',
          details: { episodeId, positionSeconds: Math.floor(reloadPosition) },
        });
      }
      roomPlaybackLoaded = true;
      roomMediaAvailable = true;
      setExtensionAvailability(true);
      if (roomPendingPlayback) {
        const pendingPlayback = roomPendingPlayback;
        roomPendingPlayback = null;
        applyRoomPlayback(pendingPlayback.playback, pendingPlayback.serverTime);
      }
      await publishRoomCatalogUpdate();
      if (activeProgressEpisodeId !== episodeId) {
        activeProgressEpisodeId = episodeId;
        progressSubmittedPosition = 0;
        progressCompletedEpisodeId = '';
      }
      progressTrackingEnabled = true;
      restoreQualityAfterLoad();
      refreshTrackControls();
      await applySavedAudioPreference();
      await applySavedSubtitlePreference();
      refreshTrackControls();
      qualityMonitorTimer = window.setInterval(refreshQualityControls, 1000);
      status('Manifiesto cargado; medios preparados para reproducir.', { level: 'SUCCESS', category: 'MANIFIESTO', event: 'MANIFEST_READY' });
      currentPhase = 'inicio de reproducción / EME / licencia';
      try {
        await video.play();
      } catch (playError) {
        if (playError?.name !== 'NotAllowedError') throw playError;
        status('Episodio cargado; reproducción pendiente de inicio.', { level: 'SUCCESS', category: 'REPRODUCCIÓN', event: 'MEDIA_READY' });
      }
      refreshQualityControls();
      if (!video.paused) { status(`Reproducción iniciada.${video.videoWidth && video.videoHeight ? ` Resolución: ${video.videoWidth}×${video.videoHeight}.` : ''}`, { level: 'SUCCESS', category: 'REPRODUCCIÓN', event: 'PLAYBACK_STARTED' }); if (licenseResponses) status('Licencia Widevine recibida correctamente.', { level: 'SUCCESS', category: 'DRM', event: 'LICENSE_RECEIVED' }); }
    } catch (error) {
      progressTrackingEnabled = true;
      const hasShakaRequest = Number.isFinite(error?.code) || Array.isArray(error?.data);
      const requestDetails = hasShakaRequest ? `\n${shakaFailureDetails(error)}` : '';
      status(`Falló la reproducción. ${error.name || 'Error'}: ${error.message || 'sin detalle'}. Fase actual: ${currentPhase}. ${requestDetails}`, { level: 'ERROR', category: 'REPRODUCCIÓN', event: 'PLAYBACK_FAILED', details: { phase: currentPhase, errorName: error.name || 'Error' } });
    } finally {
      startButton.disabled = !extensionAvailable && !roomMediaAvailable;
    }
  }
  startButton.addEventListener('click', () => { void startPlayback(); });

  async function restoreSelectionFromRoom(savedState = null) {
    const saved = savedState || loadRoomState();
    if (!saved) return;
    if (saved.episodesBySeason && typeof saved.episodesBySeason === 'object') {
      cachedEpisodesBySeason = saved.episodesBySeason;
    }
    if (saved.series?.id && /^[\w-]{8,64}$/.test(saved.series.id)) {
      const title = saved.series.title || 'Anime';
      episodeInput.value = title;
      await selectSeries({ id: saved.series.id, title }, {
        seasonId: saved.seasonId || '',
        episodeId: /^[A-Z0-9]{8,16}$/i.test(saved.episodeId || '') ? saved.episodeId : '',
        seasons: Array.isArray(saved.seasons) ? saved.seasons : [],
        episodesBySeason: cachedEpisodesBySeason,
      });
      if (reloadPlayhead && reloadPlayhead.episodeId === String(saved.episodeId || '').toUpperCase() && !reloadPlayheadRestoreStarted) {
        reloadPlayheadRestoreStarted = true;
        void startPlayback({ restoreOnly: true });
      }
      return;
    }
    if (/^[A-Z0-9]{8,16}$/i.test(saved.episodeId || '')) {
      selectedEpisodeId = saved.episodeId.toUpperCase();
      episodeInput.value = selectedEpisodeId;
      currentTitle.textContent = `Episodio ${selectedEpisodeId}`;
      seasonPicker.replaceChildren(new Option('Pegar un ID omite la temporada', ''));
      seasonPicker.disabled = true;
      episodePicker.replaceChildren(new Option('Pegar un ID omite la lista', ''));
      episodePicker.disabled = true;
      renderEpisodeNumbers();
      if (reloadPlayhead && reloadPlayhead.episodeId === selectedEpisodeId && !reloadPlayheadRestoreStarted) {
        reloadPlayheadRestoreStarted = true;
        void startPlayback({ restoreOnly: true });
      }
    }
  }
  function primeSelectionFromRoom() {
    const saved = loadRoomState();
    if (!saved) return;
    const episodeId = saved.episodeId || '';
    if (/^[A-Z0-9]{8,16}$/i.test(episodeId)) selectedEpisodeId = episodeId.toUpperCase();
    if (saved.series?.id && /^[\w-]{8,64}$/.test(saved.series.id)) {
      selectedSeries = { id: saved.series.id, title: saved.series.title || 'Anime' };
      episodeInput.value = selectedSeries.title;
      currentTitle.textContent = selectedSeries.title;
      return;
    }
    if (selectedEpisodeId) {
      episodeInput.value = selectedEpisodeId;
      currentTitle.textContent = `Episodio ${selectedEpisodeId}`;
    }
  }

  function loadRemoteRoomMedia(state, serverTime = Date.now()) {
    const load = roomMediaLoadQueue.then(() => loadRemoteRoomMediaInternal(state, serverTime));
    roomMediaLoadQueue = load.catch(() => { });
    return load;
  }

  async function loadRemoteRoomMediaInternal(state, serverTime = Date.now()) {
    if (!hasRoom || (player && roomPlaybackLoaded)) return;
    const mediaSnapshot = state?.mediaSnapshot;
    if (!mediaSnapshot || typeof mediaSnapshot !== 'object' ||
      !Array.isArray(mediaSnapshot.audioVersions) || !Array.isArray(mediaSnapshot.subtitleCatalog)) {
      appendLog({ level: 'WARNING', category: 'SALA', event: 'ROOM_MEDIA_METADATA_MISSING', message: 'El estado recibido de la sala no contiene un catálogo multimedia válido.', details: { episodeId: typeof state?.episodeId === 'string' ? state.episodeId : '' } });
      return;
    }

    const episodeId = String(state.episodeId || '');
    const isNewEpisode = currentEpisodeId !== episodeId;
    currentEpisodeId = episodeId;
    selectedEpisodeId = episodeId;
    sessionKey = '';
    if (isNewEpisode) {
      cleanupExternalTracks();
      roomSubtitleVtts = [];
    }
    audioVersions = Array.isArray(mediaSnapshot.audioVersions) ? mediaSnapshot.audioVersions : [];
    subtitleCatalog = Array.isArray(mediaSnapshot.subtitleCatalog) ? mediaSnapshot.subtitleCatalog : [];
    const qualityLevels = Array.isArray(mediaSnapshot.qualityLevels)
      ? mediaSnapshot.qualityLevels.filter((item) =>
        Number.isInteger(item?.width) && item.width > 0 &&
        Number.isInteger(item?.height) && item.height > 0)
      : [];
    const durationSeconds = Number.isFinite(mediaSnapshot.durationSeconds) && mediaSnapshot.durationSeconds > 0
      ? mediaSnapshot.durationSeconds : 0;

    audioSelect.replaceChildren();
    if (audioVersions.length) {
      audioVersions.forEach((version) => audioSelect.add(new Option(versionLabel(version), `version:${version.id}`)));
      audioSelect.value = `version:${episodeId}`;
      audioSelect.disabled = audioVersions.length < 2;
    } else {
      audioSelect.add(new Option('Audio del episodio', ''));
      audioSelect.disabled = true;
    }

    textSelect.replaceChildren(new Option('Desactivados', ''));
    subtitleCatalog.forEach((track, index) => {
      const language = track.locale || track.language || 'und';
      const suffix = track.caption ? ' · CC' : track.forced ? ' · forzados' : '';
      textSelect.add(new Option(`${languageName(language)}${suffix}`, `external:${index}`));
    });
    textSelect.disabled = subtitleCatalog.length === 0;

    qualitySelect.replaceChildren(new Option('Automática · según conexión', 'room:auto'));
    qualityLevels.forEach((track) => {
      const rate = track.bandwidth ? ` · ${(track.bandwidth / 1_000_000).toFixed(2)} Mb/s` : '';
      qualitySelect.add(new Option(`${track.height}p (${track.width}×${track.height})${rate}`, `room:${track.height}`));
    });
    const selectedQuality = Number.isInteger(state.playback?.qualityHeight) ? state.playback.qualityHeight : 0;
    qualitySelect.value = selectedQuality > 0 && qualityLevels.some((track) => track.height === selectedQuality)
      ? `room:${selectedQuality}` : 'room:auto';
    qualitySelect.disabled = qualityLevels.length === 0;
    qualityStatus.textContent = qualityLevels.length
      ? `${qualityLevels.length} calidades publicadas por el anfitrión; la selección se aplica allí.`
      : 'El anfitrión todavía no publicó las calidades del manifiesto.';

    for (const track of (Array.isArray(mediaSnapshot.subtitleTracks) ? mediaSnapshot.subtitleTracks : [])) {
      if (Number.isInteger(track?.trackIndex) && track.trackIndex >= 0 && track.trackIndex < 80) {
        roomSubtitleVtts[track.trackIndex] = track;
      }
    }

    roomPlaybackLoaded = false;
    roomMediaAvailable = true;
    setExtensionAvailability(extensionAvailable);
    trackStatus.textContent = `${audioVersions.length} versiones de audio · ${subtitleCatalog.length} pistas de subtítulos disponibles`;
    window.dispatchEvent(new CustomEvent('watchparty:interface-ready', {
      detail: { duration: durationSeconds, episodeId, qualityLevels },
    }));
    appendLog({
      level: 'SUCCESS',
      category: 'SALA',
      event: 'ROOM_PLAYER_INTERFACE_READY',
      message: 'Catálogo y controles del reproductor cargados desde metadatos de reproducción.',
      details: { durationSeconds, audioVersions: audioVersions.length, subtitleTracks: subtitleCatalog.length, qualityLevels: qualityLevels.length },
    });
    status('Catálogo recibido. Los controles remotos se sincronizan con el reproductor del anfitrión; este participante no descarga el flujo protegido.', {
      level: 'SUCCESS', category: 'SALA', event: 'ROOM_MEDIA_METADATA_READY',
    });
    if (state.playback) applyRoomPlayback(state.playback, serverTime);
  }

  primeSelectionFromRoom();
  void restoreSelectionFromRoom();
  connectionReady.then((ready) => {
    if (ready && !cachedSeasons.length) return restoreSelectionFromRoom();
  }).catch(() => { });
  if (roomChannel) {
    roomChannel.addEventListener('message', (event) => {
      if (event.data?.type === 'ROOM_UPDATED' && event.data.payload) {
        void restoreSelectionFromRoom(event.data.payload);
      }
    });
  }
  connectRoomSocket();
  chatForm?.querySelector('button[type="submit"]')?.setAttribute('aria-label', 'Enviar mensaje a la sala');
  window.setInterval(() => {
    if (roomSocketConnected) roomSocketSend({ type: 'ROOM_PING' });
  }, 60000);
  window.addEventListener('pagehide', () => {
    saveReloadPlayhead();
    sessionKey = '';
    roomSessionToken = '';
    if (roomSocketReconnectTimer) clearTimeout(roomSocketReconnectTimer);
    if (roomSocket) roomSocket.close();
    if (qualityMonitorTimer) clearInterval(qualityMonitorTimer);
  });
})();
