(() => {
  const video = document.querySelector('#video');
  const status = document.querySelector('#status');
  const playbackState = document.querySelector('#playback-state');
  const diagnosticState = document.querySelector('#diagnostic-state');
  const search = document.querySelector('#episode-search');
  const searchInput = document.querySelector('#episode');
  const searchResults = document.querySelector('#search-results');
  const title = document.querySelector('#current-title');
  const seasonSelect = document.querySelector('#season-picker');
  const seasonTrigger = document.querySelector('#season-picker-trigger');
  const seasonOptions = document.querySelector('#season-picker-options');
  const episodeSelect = document.querySelector('#episode-picker');
  const episodeTrigger = document.querySelector('#episode-picker-trigger');
  const episodeOptions = document.querySelector('#episode-picker-options');
  const startButton = document.querySelector('#start');
  const textSelect = document.querySelector('#text-track');
  const audioSelect = document.querySelector('#audio-track');
  const qualityStatus = document.querySelector('#quality-status');
  const trackStatus = document.querySelector('#track-status');
  const timeLabel = document.querySelector('#time-display');
  const subtitleTracks = [...video.querySelectorAll('track')];

  // Each collection acts as a season in this local catalogue. All video files
  // are bundled here; the test page does not fetch playback from a streaming site.
  const collections = [
    {
      title: 'Sita Sings the Blues · 2008',
      displayTitle: 'Sita Sings the Blues',
      episodes: [
        {
          title: 'Fragmento · 04:30–04:55',
          src: 'assets/lab/sita-sings-the-blues-clip.mp4',
          spanishTrack: 'assets/lab/sita-test-es.vtt',
          englishTrack: 'assets/lab/sita-test-en.vtt',
          hasAudio: false,
          details: 'recorte local de 25 s · copia sin banda sonora · CC0',
        },
      ],
    },
    {
      title: 'Morevna · anime independiente',
      displayTitle: 'Morevna',
      episodes: [
        {
          title: 'Episodio 3 · Fragmento 02:00–02:25',
          src: 'assets/lab/morevna-episode3-clip.mp4',
          spanishTrack: 'assets/lab/morevna-episode3-es.vtt',
          englishTrack: 'assets/lab/morevna-episode3-en.vtt',
          hasAudio: true,
          details: 'recorte local de 25 s · CC BY-SA 4.0',
        },
        {
          title: 'Episodio 4 · Fragmento 01:57–02:19',
          src: 'assets/lab/morevna-episode4-clip.mp4',
          spanishTrack: 'assets/lab/sample-es.vtt',
          englishTrack: 'assets/lab/sample-en.vtt',
          hasAudio: true,
          details: 'recorte local · CC BY-SA 4.0',
        },
      ],
    },
  ];

  let collectionIndex = 0;
  let episodeIndex = 0;
  let activeEpisode = collections[0].episodes[0];

  function log(message) {
    status.textContent = message;
  }

  function setStage(name, state, label) {
    const step = document.querySelector(`[data-flow-stage="${name}"]`);
    if (!step) return;
    step.dataset.state = state;
    step.setAttribute('aria-label', `${label}: ${state === 'done' ? 'listo' : state === 'error' ? 'error' : 'en espera'}`);
    const mark = step.querySelector('.flow-state');
    if (mark) mark.textContent = state === 'done' ? '✓' : state === 'error' ? '!' : '○';
  }

  function setMenuOpen(trigger, list, open) {
    trigger.setAttribute('aria-expanded', String(open));
    list.hidden = !open;
  }

  function renderCollectionOptions() {
    seasonSelect.replaceChildren(...collections.map((collection, index) => new Option(collection.title, String(index))));
    seasonOptions.replaceChildren(...collections.map((collection, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'catalog-picker-option';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === collectionIndex));
      button.textContent = collection.title;
      button.addEventListener('click', () => selectCollection(index));
      return button;
    }));
    seasonSelect.value = String(collectionIndex);
    seasonTrigger.querySelector('span').textContent = collections[collectionIndex].title;
  }

  function renderEpisodeOptions() {
    const episodes = collections[collectionIndex].episodes;
    episodeSelect.replaceChildren(...episodes.map((episode, index) => new Option(episode.title, String(index))));
    episodeSelect.value = String(episodeIndex);
    episodeOptions.replaceChildren(...episodes.map((episode, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'catalog-picker-option';
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(index === episodeIndex));
      button.textContent = episode.title;
      button.addEventListener('click', () => selectEpisode(index));
      return button;
    }));
    episodeTrigger.querySelector('span').textContent = episodes[episodeIndex].title;
  }

  function selectCollection(index) {
    collectionIndex = index;
    episodeIndex = 0;
    renderCollectionOptions();
    setMenuOpen(seasonTrigger, seasonOptions, false);
    title.textContent = collections[collectionIndex].displayTitle;
    renderEpisodeOptions();
    selectEpisode(0);
  }

  function selectEpisode(index) {
    episodeIndex = index;
    activeEpisode = collections[collectionIndex].episodes[episodeIndex];
    episodeSelect.value = String(episodeIndex);
    episodeTrigger.querySelector('span').textContent = activeEpisode.title;
    setMenuOpen(episodeTrigger, episodeOptions, false);
    episodeOptions.querySelectorAll('[role="option"]').forEach((button, itemIndex) => {
      button.setAttribute('aria-selected', String(itemIndex === episodeIndex));
    });
    loadSample();
  }

  function applyTextTrack() {
    const language = textSelect.value;
    for (const track of video.textTracks) {
      track.mode = language === 'off' ? 'disabled' : track.language === language ? 'showing' : 'disabled';
    }
  }

  function loadSample() {
    video.pause();
    video.removeAttribute('src');
    video.src = activeEpisode.src;
    if (subtitleTracks[0]) subtitleTracks[0].src = activeEpisode.spanishTrack;
    if (subtitleTracks[1]) subtitleTracks[1].src = activeEpisode.englishTrack;

    const audioOption = new Option(activeEpisode.hasAudio ? 'Audio original' : 'Esta copia no incluye audio', activeEpisode.hasAudio ? 'original' : 'none');
    audioOption.disabled = !activeEpisode.hasAudio;
    audioSelect.replaceChildren(audioOption);
    audioSelect.disabled = !activeEpisode.hasAudio;
    trackStatus.textContent = activeEpisode.hasAudio
      ? 'Audio del fragmento local; subtítulos de prueba o sincronizados según la pista.'
      : 'La copia de Sita disponible para esta prueba no incluye banda sonora. Los subtítulos son de muestra visual.';

    video.currentTime = 0;
    video.load();
    playbackState.textContent = 'Cargando archivo local…';
    diagnosticState.textContent = 'Abriendo archivo local';
    setStage('media', 'pending', 'Pistas');
    setStage('render', 'pending', 'Reproducción');
    log(`Abriendo ${activeEpisode.src} (${activeEpisode.details}). No se envían solicitudes externas.`);
  }

  seasonTrigger.addEventListener('click', () => setMenuOpen(seasonTrigger, seasonOptions, seasonTrigger.getAttribute('aria-expanded') !== 'true'));
  episodeTrigger.addEventListener('click', () => setMenuOpen(episodeTrigger, episodeOptions, episodeTrigger.getAttribute('aria-expanded') !== 'true'));
  document.addEventListener('pointerdown', (event) => {
    if (!event.target.closest('#season-picker-trigger, #season-picker-options')) setMenuOpen(seasonTrigger, seasonOptions, false);
    if (!event.target.closest('#episode-picker-trigger, #episode-picker-options')) setMenuOpen(episodeTrigger, episodeOptions, false);
    if (!event.target.closest('#episode-search')) {
      searchResults.hidden = true;
      searchInput.setAttribute('aria-expanded', 'false');
    }
  });

  function showSearchResults() {
    const query = searchInput.value.trim().toLocaleLowerCase();
    const matches = collections
      .map((collection, index) => ({ collection, index }))
      .filter(({ collection }) => !query || `${collection.title} ${collection.displayTitle}`.toLocaleLowerCase().includes(query));
    searchResults.replaceChildren(...matches.map(({ collection, index }) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'search-result';
      button.setAttribute('role', 'option');
      const label = document.createElement('span');
      label.textContent = collection.title;
      button.append(label);
      button.addEventListener('click', () => {
        searchResults.hidden = true;
        searchInput.setAttribute('aria-expanded', 'false');
        searchInput.value = collection.displayTitle;
        selectCollection(index);
      });
      return button;
    }));
    if (!matches.length) {
      const empty = document.createElement('div');
      empty.className = 'search-empty';
      empty.textContent = 'No hay una muestra local con ese título.';
      searchResults.replaceChildren(empty);
    }
    searchResults.hidden = false;
    searchInput.setAttribute('aria-expanded', 'true');
  }

  searchInput.addEventListener('input', () => {
    if (searchInput.value.trim()) showSearchResults();
    else {
      searchResults.hidden = true;
      searchInput.setAttribute('aria-expanded', 'false');
    }
  });
  search.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!searchInput.value.trim()) return;
    showSearchResults();
    searchResults.querySelector('button')?.click();
  });

  startButton.addEventListener('click', async () => {
    try { await video.play(); }
    catch (error) { log(`El navegador no pudo iniciar el video: ${error.message}`); }
  });

  audioSelect.addEventListener('change', () => {
    playbackState.textContent = activeEpisode.hasAudio ? 'Audio original del archivo local' : 'Esta copia no incluye audio';
  });
  textSelect.addEventListener('change', () => {
    applyTextTrack();
    playbackState.textContent = textSelect.value === 'off' ? 'Subtítulos desactivados' : `Subtítulos: ${textSelect.selectedOptions[0]?.textContent}`;
  });
  video.addEventListener('loadedmetadata', () => {
    applyTextTrack();
    playbackState.textContent = `Video local listo · ${video.videoWidth} × ${video.videoHeight}`;
    diagnosticState.textContent = 'Archivo local preparado';
    qualityStatus.textContent = `Archivo único · ${video.videoWidth} × ${video.videoHeight}; selector de calidad no aplica a esta muestra.`;
    setStage('media', 'done', 'Pistas');
    const duration = Number.isFinite(video.duration) ? `${video.duration.toFixed(1)} s` : 'duración desconocida';
    log(`${collections[collectionIndex].displayTitle}: ${activeEpisode.details}, ${video.videoWidth} × ${video.videoHeight}, ${duration}. Reproducción local, sin conexión externa.`);
  });
  video.addEventListener('error', () => {
    playbackState.textContent = 'No se pudo leer el video local';
    diagnosticState.textContent = 'Error al leer el archivo';
    setStage('media', 'error', 'Archivo local');
    log(`No se pudo cargar ${activeEpisode.src} (código ${video.error?.code ?? 'desconocido'}).`);
  });
  video.addEventListener('play', () => {
    playbackState.textContent = 'Reproduciendo muestra local';
    diagnosticState.textContent = 'Reproducción activa';
    setStage('render', 'done', 'Reproducción');
    log(`Reproducción local activa: ${collections[collectionIndex].displayTitle} · ${activeEpisode.title}. Sin llamadas a Crunchyroll ni a otro servicio de video.`);
  });
  video.addEventListener('pause', () => {
    if (!video.ended) playbackState.textContent = 'Video local en pausa';
  });
  video.addEventListener('ended', () => {
    playbackState.textContent = 'Muestra finalizada';
    diagnosticState.textContent = 'Muestra finalizada';
  });
  video.addEventListener('loadeddata', () => { timeLabel.textContent = `0:00 / ${Number.isFinite(video.duration) ? `${Math.floor(video.duration / 60)}:${String(Math.floor(video.duration % 60)).padStart(2, '0')}` : '0:00'}`; });

  renderCollectionOptions();
  renderEpisodeOptions();
  title.textContent = collections[collectionIndex].displayTitle;
  loadSample();
})();
