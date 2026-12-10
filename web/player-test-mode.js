(() => {
  const video = document.querySelector('#video');
  const statusBox = document.querySelector('#status');
  const playbackState = document.querySelector('#playback-state');
  const diagnosticState = document.querySelector('#diagnostic-state');
  const currentTitle = document.querySelector('#current-title');
  const searchForm = document.querySelector('#episode-search');
  const searchInput = document.querySelector('#episode');
  const searchResults = document.querySelector('#search-results');
  const seasonPicker = document.querySelector('#season-picker');
  const seasonTrigger = document.querySelector('#season-picker-trigger');
  const seasonOptions = document.querySelector('#season-picker-options');
  const episodePicker = document.querySelector('#episode-picker');
  const episodeOptions = document.querySelector('#episode-picker-options');
  const episodeCurrent = document.querySelector('#episode-current');
  const episodeListCount = document.querySelector('#episode-list-count');
  const audioSelect = document.querySelector('#audio-track');
  const textSelect = document.querySelector('#text-track');
  const qualitySelect = document.querySelector('#quality-track');
  const trackStatus = document.querySelector('#track-status');
  const qualityStatus = document.querySelector('#quality-status');
  const testLink = document.querySelector('#test-mode-link');
  const attributionLink = document.querySelector('#test-attribution-link');

  const collections = [
    {
      title: 'Sita Sings the Blues · 2008',
      displayTitle: 'Sita Sings the Blues',
      episodes: [
        {
          number: 1,
          title: 'Fragmento · 04:30–04:55',
          src: 'assets/lab/sita-sings-the-blues-clip.mp4',
          subtitles: { es: 'assets/lab/sita-test-es.vtt', en: 'assets/lab/sita-test-en.vtt' },
          hasAudio: false,
          details: 'fragmento sin banda sonora',
        },
      ],
    },
    {
      title: 'Morevna · anime independiente',
      displayTitle: 'Morevna',
      episodes: [
        {
          number: 3,
          title: 'Episodio 3 · Fragmento 02:00–02:25',
          src: 'assets/lab/morevna-episode3-clip.mp4',
          subtitles: { es: 'assets/lab/morevna-episode3-es.vtt', en: 'assets/lab/morevna-episode3-en.vtt' },
          hasAudio: true,
          details: 'fragmento del episodio 3',
        },
        {
          number: 4,
          title: 'Episodio 4 · Fragmento 01:57–02:19',
          src: 'assets/lab/morevna-episode4-clip.mp4',
          subtitles: { es: 'assets/lab/sample-es.vtt', en: 'assets/lab/sample-en.vtt' },
          hasAudio: true,
          details: 'fragmento del episodio 4',
        },
      ],
    },
  ];

  let leavingTestMode = false;
  let searchExitTimer = 0;
  const params = new URLSearchParams(window.location.search);
  const parsedSeason = params.has('season') ? Number(params.get('season')) : 1;
  const parsedEpisode = params.has('episode') ? Number(params.get('episode')) : 0;
  let seasonIndex = Number.isInteger(parsedSeason) && collections[parsedSeason] ? parsedSeason : 1;
  let episodeIndex = Number.isInteger(parsedEpisode) && collections[seasonIndex].episodes[parsedEpisode] ? parsedEpisode : 0;
  let activeEpisode = collections[seasonIndex].episodes[episodeIndex];

  function setFlow(name, state, label) {
    const step = document.querySelector(`[data-flow-stage="${name}"]`);
    if (!step) return;
    step.dataset.state = state;
    step.setAttribute('aria-label', `${label}: ${state === 'done' ? 'listo' : state === 'error' ? 'error' : 'en espera'}`);
    const mark = step.querySelector('.flow-state');
    if (mark) mark.textContent = state === 'done' ? '✓' : state === 'error' ? '!' : '○';
  }

  function closeMenus() {
    seasonOptions.hidden = true;
    seasonTrigger.setAttribute('aria-expanded', 'false');
  }

  function updatePicker(select, trigger, list, onChoose) {
    const selected = [...select.options].find((option) => option.value === select.value);
    trigger.querySelector('span').textContent = selected?.textContent || '';
    trigger.disabled = select.disabled;
    list.replaceChildren(...[...select.options].map((option) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'catalog-picker-option';
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(option.value === select.value));
      item.textContent = option.textContent;
      item.addEventListener('click', () => {
        select.value = option.value;
        updatePicker(select, trigger, list, onChoose);
        closeMenus();
        trigger.focus();
        onChoose();
      });
      return item;
    }));
  }

  function updateTestUrl() {
    const next = new URL(window.location.href);
    next.search = '';
    next.searchParams.set('mode', 'test');
    next.searchParams.set('season', String(seasonIndex));
    next.searchParams.set('episode', String(episodeIndex));
    window.history.replaceState(null, '', next);
  }

  function readTrackPreference() {
    try { return JSON.parse(localStorage.getItem('watchparty.track-preferences.v1') || 'null') || {}; }
    catch { return {}; }
  }

  function saveSubtitlePreference() {
    const previous = readTrackPreference();
    const enabled = textSelect.value !== 'off';
    try {
      localStorage.setItem('watchparty.track-preferences.v1', JSON.stringify({
        ...previous,
        subtitlesEnabled: enabled,
        subtitleLocale: enabled ? textSelect.value : previous.subtitleLocale || 'es',
      }));
    } catch { /* La reproducción funciona aunque el almacenamiento local esté bloqueado. */ }
  }

  function applySubtitleTrack() {
    const selectedLanguage = textSelect.value;
    for (const track of video.textTracks) {
      track.mode = selectedLanguage !== 'off' && track.language === selectedLanguage ? 'showing' : 'disabled';
    }
    saveSubtitlePreference();
  }

  function renderEpisodes() {
    const episodes = collections[seasonIndex].episodes;
    episodePicker.replaceChildren(...episodes.map((episode, index) => new Option(String(episode.number), String(index))));
    episodePicker.disabled = false;
    episodePicker.value = String(episodeIndex);
    renderEpisodeNumbers();
  }

  function renderEpisodeNumbers() {
    const episodes = [...episodePicker.options];
    episodeOptions.replaceChildren(...episodes.map((option) => {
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
      return button;
    }));
    episodeOptions.setAttribute('aria-disabled', String(episodePicker.disabled || episodes.length === 0));
    episodeListCount.textContent = episodes.length ? `${episodes.length} episodios` : '';
    const selected = episodes.find((option) => option.value === episodePicker.value);
    episodeCurrent.textContent = selected ? `Episodio ${selected.textContent}` : 'Elige un episodio';
  }

  function selectSeason() {
    seasonIndex = Number(seasonPicker.value);
    episodeIndex = 0;
    currentTitle.textContent = collections[seasonIndex].displayTitle;
    renderEpisodes();
    updatePicker(seasonPicker, seasonTrigger, seasonOptions, selectSeason);
    updateUrlAndLoad();
  }

  function selectEpisode() {
    episodeIndex = Number(episodePicker.value);
    currentTitle.textContent = collections[seasonIndex].displayTitle;
    renderEpisodeNumbers();
    updateUrlAndLoad();
  }

  function updateUrlAndLoad() {
    activeEpisode = collections[seasonIndex].episodes[episodeIndex];
    updateTestUrl();
    loadEpisode();
  }

  function loadEpisode() {
    video.pause();
    video.removeAttribute('src');
    video.replaceChildren();
    for (const [language, source] of Object.entries(activeEpisode.subtitles)) {
      const track = document.createElement('track');
      track.kind = 'subtitles';
      track.srclang = language;
      track.label = language === 'es' ? 'Español' : 'English';
      track.addEventListener('load', () => {
        for (const cue of track.track.cues || []) {
          if (!('line' in cue) || !('snapToLines' in cue) || !('lineAlign' in cue)) continue;
          cue.snapToLines = false;
          cue.line = 90;
          cue.lineAlign = 'end';
        }
      });
      track.src = source;
      video.append(track);
    }
    video.src = activeEpisode.src;

    const audioOption = new Option(activeEpisode.hasAudio ? 'Audio original' : 'Sin pista de audio', activeEpisode.hasAudio ? 'original' : 'none');
    audioSelect.replaceChildren(audioOption);
    audioSelect.value = audioOption.value;
    audioSelect.disabled = true;
    qualitySelect.replaceChildren(new Option('Máxima disponible', 'max'));
    qualitySelect.value = 'max';
    qualitySelect.disabled = true;
    textSelect.replaceChildren(new Option('Desactivados', 'off'), new Option('Español', 'es'), new Option('English', 'en'));
    const preference = readTrackPreference();
    const preferredLanguage = ['es', 'en'].includes(preference.subtitleLocale) ? preference.subtitleLocale : 'es';
    textSelect.value = preference.subtitlesEnabled === false ? 'off' : preferredLanguage;
    textSelect.disabled = false;

    video.load();
    playbackState.textContent = 'Preparado para reproducir';
    diagnosticState.textContent = 'Preparado';
    trackStatus.textContent = activeEpisode.hasAudio ? 'Audio original · Español · English' : 'Español · English';
    qualityStatus.textContent = 'Máxima disponible';
    statusBox.textContent = `Preparando ${activeEpisode.title}.`;
    setFlow('media', 'active', 'Cargando el video');
    setFlow('render', 'pending', 'Esperando reproducción');
    window.setTimeout(applySubtitleTrack, 0);
  }

  function updateUrlForSearch(query) {
    if (leavingTestMode || !query) return;
    leavingTestMode = true;
    const next = new URL(window.location.href);
    next.search = '';
    next.searchParams.set('q', query.slice(0, 80));
    window.location.replace(next);
  }

  seasonPicker.replaceChildren(...collections.map((collection, index) => new Option(collection.title, String(index))));
  seasonPicker.disabled = false;
  seasonPicker.value = String(seasonIndex);
  updatePicker(seasonPicker, seasonTrigger, seasonOptions, selectSeason);
  currentTitle.textContent = collections[seasonIndex].displayTitle;
  renderEpisodes();

  seasonTrigger.addEventListener('click', () => {
    const open = seasonOptions.hidden;
    closeMenus();
    seasonOptions.hidden = !open;
    seasonTrigger.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('#season-picker-trigger, #season-picker-options')) closeMenus();
    if (!event.target.closest('#episode-search')) searchResults.hidden = true;
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMenus();
  });

  seasonPicker.addEventListener('change', selectSeason);
  episodePicker.addEventListener('change', selectEpisode);
  textSelect.addEventListener('change', applySubtitleTrack);
  video.addEventListener('loadedmetadata', () => {
    applySubtitleTrack();
    playbackState.textContent = `${video.videoWidth} × ${video.videoHeight}`;
    diagnosticState.textContent = 'Video listo';
    qualityStatus.textContent = `Máxima disponible · ${video.videoWidth} × ${video.videoHeight}`;
    const duration = Number.isFinite(video.duration) ? `${video.duration.toFixed(1)} s` : 'duración desconocida';
    statusBox.textContent = `${collections[seasonIndex].displayTitle}: ${activeEpisode.details}, ${video.videoWidth} × ${video.videoHeight}, ${duration}.`;
    setFlow('media', 'done', `${video.videoWidth}×${video.videoHeight}`);
  });
  video.addEventListener('play', () => {
    playbackState.textContent = 'Reproduciendo';
    diagnosticState.textContent = 'Reproduciendo';
    setFlow('render', 'done', 'Reproduciendo');
  });
  video.addEventListener('pause', () => {
    if (!video.ended) playbackState.textContent = 'En pausa';
  });
  video.addEventListener('error', () => {
    playbackState.textContent = 'No se pudo cargar el video.';
    diagnosticState.textContent = 'Revisar incidencia';
    statusBox.textContent = `No se pudo cargar ${activeEpisode.src}.`;
    setFlow('media', 'error', 'No se pudo cargar el video');
  });

  searchInput.addEventListener('input', (event) => {
    window.clearTimeout(searchExitTimer);
    if (event.isComposing) return;
    const query = searchInput.value.trim();
    if (query) searchExitTimer = window.setTimeout(() => updateUrlForSearch(query), 700);
  });
  searchInput.addEventListener('compositionend', () => {
    window.clearTimeout(searchExitTimer);
    const query = searchInput.value.trim();
    if (query) searchExitTimer = window.setTimeout(() => updateUrlForSearch(query), 700);
  });
  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    window.clearTimeout(searchExitTimer);
    updateUrlForSearch(searchInput.value.trim());
  });
  testLink.href = 'player.html';
  testLink.textContent = 'Volver';
  attributionLink.hidden = false;
  playbackState.textContent = 'Preparado para reproducir';
  loadEpisode();
})();
