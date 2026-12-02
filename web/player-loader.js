(() => {
  const params = new URLSearchParams(window.location.search);
  const testMode = params.get('mode') === 'test';

  function loadScript(source) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = source;
      script.async = false;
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

      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/shaka-player/5.3.6/shaka-player.compiled.js');
      await loadScript('player.js');

      const query = params.get('q')?.slice(0, 80) || '';
      if (query) {
        const input = document.querySelector('#episode');
        input.value = query;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (error) {
      document.querySelector('#status').textContent = error.message;
      document.querySelector('#playback-state').textContent = 'No se pudo iniciar el reproductor.';
    }
  }

  void start();
})();
