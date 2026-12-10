'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startWatchpartyServer } = require('../watchparty-room-backend/watchparty-ws-server.cjs');

function waitForMessage(socket, timeoutMs = 1200) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout waiting ws message')), timeoutMs);

    function onMessage(event) {
      clearTimeout(timer);
      socket.removeEventListener('message', onMessage);
      try {
        resolve(JSON.parse(event.data));
      } catch (error) {
        reject(error);
      }
    }

    socket.addEventListener('message', onMessage);
  });
}

test('flujo WS_JOIN + PLAYER_ACTION + chat + relay de licencia + bloqueo CATALOG_UPDATE sin extension', async () => {
  const app = startWatchpartyServer({ port: 8899, ttlMs: 200 });
  await app.listen();

  try {
    const a = new WebSocket('ws://127.0.0.1:8899/watchparty/ws', {
      headers: { Origin: 'http://localhost:8080' },
    });
    const b = new WebSocket('ws://127.0.0.1:8899/watchparty/ws', {
      headers: { Origin: 'http://localhost:8080' },
    });

    await Promise.all([
      new Promise((resolve) => a.addEventListener('open', resolve, { once: true })),
      new Promise((resolve) => b.addEventListener('open', resolve, { once: true })),
    ]);

    a.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'A7K9M2', hasExtension: true }));
    b.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'A7K9M2', hasExtension: false }));

    const roomStateA = await waitForMessage(a);
    const roomStateB = await waitForMessage(b);
    assert.equal(roomStateA.type, 'ROOM_STATE');
    assert.equal(roomStateB.type, 'ROOM_STATE');

    b.send(JSON.stringify({ type: 'PLAYER_ACTION', action: 'play', playhead: 120, playbackRate: 1 }));
    const syncMessage = await waitForMessage(a);
    assert.equal(syncMessage.type, 'SYNC_STATE');
    assert.equal(syncMessage.playback.state, 'playing');

    b.send(JSON.stringify({ type: 'CHAT_MESSAGE', text: 'hola sala' }));
    const chatAtA = await waitForMessage(a);
    assert.equal(chatAtA.type, 'CHAT_MESSAGE');
    assert.equal(chatAtA.text, 'hola sala');

    b.send(JSON.stringify({
      type: 'LICENSE_CHALLENGE',
      requestId: 'req-1',
      challengeBase64: 'AQID',
    }));
    const challengeAtA = await waitForMessage(a);
    assert.equal(challengeAtA.type, 'LICENSE_CHALLENGE');
    assert.equal(challengeAtA.requestId, 'req-1');
    assert.equal(challengeAtA.challengeBase64, 'AQID');

    a.send(JSON.stringify({
      type: 'LICENSE_RESPONSE',
      requestId: challengeAtA.requestId,
      targetClientId: challengeAtA.sourceClientId,
      ok: true,
      contentType: 'application/octet-stream',
      bodyBase64: 'BAUG',
    }));
    const licenseAtB = await waitForMessage(b);
    assert.equal(licenseAtB.type, 'LICENSE_RESPONSE');
    assert.equal(licenseAtB.ok, true);
    assert.equal(licenseAtB.bodyBase64, 'BAUG');

    b.send(JSON.stringify({
      type: 'CATALOG_UPDATE',
      state: { episodeId: 'EP-2' },
    }));
    const errorFromCatalog = await waitForMessage(b);
    assert.equal(errorFromCatalog.type, 'ERROR');
    assert.equal(errorFromCatalog.code, 'extension_required');

    a.close();
    b.close();
  } finally {
    await app.close();
  }
});
