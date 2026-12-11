(() => {
  const params = new URLSearchParams(window.location.search);
  const testMode = params.get('mode') === 'test';

  function loadScript(source, integrity = '') {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = source;
      script.async = false;
      if (integrity) {
        script.integrity = integrity;
        script.crossOrigin = 'anonymous';
      }
      script.addEventListener('load', resolve, { once: true });
      script.addEventListener('error', () => reject(new Error(`No se pudo cargar ${source}.`)), { once: true });
      document.head.append(script);
    });
  }

  async function start() {
    try {
      if (testMode) {
        await loadScript('player-test-mode.js');
        return;
      }

      // La sala y el chat no deben depender de que Shaka esté disponible en el CDN.
      await loadScript('player.js');

      try {
        await loadScript(
          'https://cdnjs.cloudflare.com/ajax/libs/shaka-player/5.3.6/shaka-player.compiled.js',
          'sha384-jqzqM5YxxEU0mPasJt+9ftmh2tV/OXVjjuXGfFQE+yau20bBDqzIvf2cejbOf9K6'
        );
      } catch (error) {
        const status = document.querySelector('#status');
        const playbackState = document.querySelector('#playback-state');
        if (status) status.textContent = `${status.textContent}\\n${error.message} La sala y el chat siguen disponibles; la reproducción requiere Shaka.`.trim();
        if (playbackState) playbackState.textContent = 'Sala disponible; reproductor no inicializado.';
      }

      const query = params.get('q')?.slice(0, 80) || '';
      if (query) {
        const input = document.querySelector('#episode');
        input.value = query;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (error) {
      const status = document.querySelector('#status');
      const playbackState = document.querySelector('#playback-state');
      if (status) status.textContent = error.message;
      if (playbackState) playbackState.textContent = 'No se pudo iniciar el reproductor.';
    }
  }

  void start();
})();
