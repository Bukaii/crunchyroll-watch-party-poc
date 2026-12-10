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

test('flujo WS_JOIN + REGISTER_SESSION + PLAYER_ACTION + chat + relay de licencia verificado', async () => {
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

    // Cliente A se une y registra sesión de extensión
    a.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'A7K9M2' }));
    await waitForMessage(a); // ROOM_STATE
    a.send(JSON.stringify({ type: 'REGISTER_SESSION', sessionToken: 'valid-token-at-least-16-chars' }));
    const regA = await waitForMessage(a);
    assert.equal(regA.type, 'SESSION_REGISTERED');

    // Cliente B se une sin extensión verificada
    b.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'A7K9M2' }));
    await waitForMessage(b); // ROOM_STATE
    const presenceAtA = await waitForMessage(a); // ROOM_PRESENCE broadcasted to A
    assert.equal(presenceAtA.type, 'ROOM_PRESENCE');

    // PLAYER_ACTION funciona para todos
    b.send(JSON.stringify({ type: 'PLAYER_ACTION', action: 'play', playhead: 120, playbackRate: 1 }));
    const syncMessage = await waitForMessage(a);
    assert.equal(syncMessage.type, 'SYNC_STATE');
    assert.equal(syncMessage.playback.state, 'playing');

    // Chat funciona para todos
    b.send(JSON.stringify({ type: 'CHAT_MESSAGE', text: 'hola sala' }));
    const chatAtA = await waitForMessage(a);
    assert.equal(chatAtA.type, 'CHAT_MESSAGE');
    assert.equal(chatAtA.text, 'hola sala');
    const chatAtB = await waitForMessage(b);
    assert.equal(chatAtB.type, 'CHAT_MESSAGE');
    assert.equal(chatAtB.text, 'hola sala');

    // CATALOG_UPDATE falla para B (sin extensión)
    b.send(JSON.stringify({
      type: 'CATALOG_UPDATE',
      state: { episodeId: 'EP-2' },
    }));
    const errorFromCatalog = await waitForMessage(b);
    assert.equal(errorFromCatalog.type, 'ERROR');
    assert.equal(errorFromCatalog.code, 'extension_verification_required');

    // CATALOG_UPDATE funciona para A (verificado)
    a.send(JSON.stringify({
      type: 'CATALOG_UPDATE',
      state: { episodeId: 'EP-2' },
    }));
    const roomStateAtB = await waitForMessage(b);
    assert.equal(roomStateAtB.type, 'ROOM_STATE');
    assert.equal(roomStateAtB.state.episodeId, 'EP-2');

    // Reto de licencia: B pide a A
    b.send(JSON.stringify({
      type: 'LICENSE_CHALLENGE',
      requestId: 'req-1',
      challengeBase64: 'AQID',
    }));
    const challengeAtA = await waitForMessage(a);
    assert.equal(challengeAtA.type, 'LICENSE_CHALLENGE');
    assert.equal(challengeAtA.requestId, 'req-1');

    // Respuesta de licencia: A responde a B (autorizado por el reto previo)
    a.send(JSON.stringify({
      type: 'LICENSE_RESPONSE',
      requestId: 'req-1',
      targetClientId: challengeAtA.sourceClientId,
      ok: true,
      bodyBase64: 'BAUG',
    }));
    const licenseAtB = await waitForMessage(b);
    assert.equal(licenseAtB.type, 'LICENSE_RESPONSE');
    assert.equal(licenseAtB.ok, true);
    assert.equal(licenseAtB.bodyBase64, 'BAUG');

    // Respuesta de licencia falsa o sin reto previo falla
    a.send(JSON.stringify({
      type: 'LICENSE_RESPONSE',
      requestId: 'req-fake',
      targetClientId: challengeAtA.sourceClientId,
      ok: true,
      bodyBase64: 'BAUG',
    }));
    const errorLicense = await waitForMessage(a);
    assert.equal(errorLicense.type, 'ERROR');
    assert.equal(errorLicense.code, 'invalid_or_expired_challenge');

    a.close();
    b.close();
  } finally {
    await app.close();
  }
});

test('rechazo de frames fragmentados', async () => {
  const app = startWatchpartyServer({ port: 8898 });
  await app.listen();

  try {
    const socket = new require('net').Socket();
    await new Promise((resolve) => socket.connect(8898, '127.0.0.1', resolve));

    // Handshake manual simplificado
    socket.write(
      'GET /watchparty/ws HTTP/1.1\r\n' +
      'Host: 127.0.0.1:8898\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n' +
      'Origin: http://localhost:8080\r\n' +
      'Sec-WebSocket-Version: 13\r\n\r\n'
    );

    await new Promise((resolve) => socket.once('data', resolve));

    // Enviar un frame con FIN=0 (fragmentado)
    // opcode=1 (text), masked=1, length=1
    const frame = Buffer.from([0x01, 0x81, 0x00, 0x00, 0x00, 0x00, 0x7b]); // "{" con máscara 0
    socket.write(frame);

    await new Promise((resolve) => {
      socket.on('close', resolve);
      setTimeout(resolve, 500); // Fail safe
    });

    assert.ok(socket.destroyed, 'el socket debe cerrarse al recibir un frame fragmentado');
  } finally {
    await app.close();
  }
});
