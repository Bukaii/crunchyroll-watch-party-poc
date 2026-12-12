(() => {
  const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ROOM_PREFIX = 'watchparty.room.';
  const ROOM_TTL_MS = 10 * 60 * 1000;
  const createButton = document.querySelector('#create-room');
  const joinForm = document.querySelector('#join-room-form');
  const codeInput = document.querySelector('#room-code');
  const errorBox = document.querySelector('#room-error');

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
    } catch {}
  }

  purgeExpiredRooms();

  function generateRoomCode() {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return [...bytes].map((value) => ROOM_ALPHABET[value % ROOM_ALPHABET.length]).join('');
  }

  function normalizeRoomCode(value) {
    return String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function roomUrl(code) {
    return `player.html?room=${encodeURIComponent(code)}`;
  }

  createButton.addEventListener('click', () => {
    const target = roomUrl(generateRoomCode());
    const opened = window.open(target, '_blank');
    if (opened) {
      opened.opener = null;
      return;
    }
    errorBox.textContent = 'El navegador bloqueó la ventana de la sala. Permití las ventanas emergentes para este sitio e intentá nuevamente.';
    errorBox.hidden = false;
  });

  codeInput.addEventListener('input', () => {
    codeInput.value = normalizeRoomCode(codeInput.value);
    errorBox.hidden = true;
  });

  joinForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = normalizeRoomCode(codeInput.value);
    if (code.length !== 6) {
      errorBox.textContent = 'Introduce un código válido de 6 caracteres.';
      errorBox.hidden = false;
      codeInput.focus();
      return;
    }
    window.location.assign(roomUrl(code));
  });
})();
