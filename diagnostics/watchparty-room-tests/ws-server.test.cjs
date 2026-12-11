'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { startWatchpartyServer, encodeFrameText, decodeFrame } = require('../watchparty-room-backend/watchparty-ws-server.cjs');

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
    const roomStateAtBJoin = await waitForMessage(b); // ROOM_STATE
    assert.equal(roomStateAtBJoin.state.extensionVerifiedUsers, 1);
    const presenceAtA = await waitForMessage(a); // ROOM_PRESENCE broadcasted to A
    assert.equal(presenceAtA.type, 'ROOM_PRESENCE');
    assert.equal(presenceAtA.extensionVerifiedUsers, 1);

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
    const sharedMediaMetadata = {
      manifestUrlOrDescriptor: JSON.stringify({
        version: 1,
        manifestUrl: 'https://media.example.test/manifest.mpd',
        bodyBase64: 'AQID',
      }),
      audioVersions: [{ id: 'EPISODE02', audioLocale: 'ja-JP', original: true }],
      subtitleCatalog: [{ locale: 'es-419', format: 'vtt' }],
      subtitleTracks: [{ trackIndex: 0, vtt: 'WEBVTT\\n' }],
      durationSeconds: 1440,
      qualityLevels: [{ width: 1920, height: 1080, bandwidth: 5000000 }],
    };
    a.send(JSON.stringify({
      type: 'CATALOG_UPDATE',
      state: { episodeId: 'EP-2', mediaSnapshot: sharedMediaMetadata },
    }));
    const roomStateAtB = await waitForMessage(b);
    assert.equal(roomStateAtB.type, 'ROOM_STATE');
    assert.equal(roomStateAtB.state.episodeId, 'EP-2');
    assert.deepEqual(roomStateAtB.state.mediaSnapshot, sharedMediaMetadata);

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

test('el relay elige al proveedor de extensión registrado más recientemente', async () => {
  let clock = 1000;
  const app = startWatchpartyServer({ port: 8897, ttlMs: 200, now: () => clock });
  await app.listen();
  try {
    const waitForType = (socket, expectedType) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${expectedType}`)), 1200);
      const onMessage = (event) => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type !== expectedType) return;
        clearTimeout(timer);
        socket.removeEventListener('message', onMessage);
        resolve(message);
      };
      socket.addEventListener('message', onMessage);
    });
    const connect = async () => {
      const socket = new WebSocket('ws://127.0.0.1:8897/watchparty/ws', {
        headers: { Origin: 'http://localhost:8080' },
      });
      await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
      socket.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'R3L4Y9' }));
      await waitForType(socket, 'ROOM_STATE');
      return socket;
    };
    const oldProvider = await connect();
    const requester = await connect();
    const newProvider = await connect();
    clock = 2000;
    const oldRegistered = waitForType(oldProvider, 'SESSION_REGISTERED');
    oldProvider.send(JSON.stringify({ type: 'REGISTER_SESSION', sessionToken: 'older-provider-session-token' }));
    await oldRegistered;
    clock = 3000;
    const newRegistered = waitForType(newProvider, 'SESSION_REGISTERED');
    newProvider.send(JSON.stringify({ type: 'REGISTER_SESSION', sessionToken: 'newer-provider-session-token' }));
    await newRegistered;

    const challengeReceived = waitForType(newProvider, 'LICENSE_CHALLENGE');
    requester.send(JSON.stringify({ type: 'LICENSE_CHALLENGE', requestId: 'latest-provider', challengeBase64: 'AQID' }));
    const challenge = await challengeReceived;
    assert.equal(challenge.type, 'LICENSE_CHALLENGE');
    assert.equal(challenge.requestId, 'latest-provider');
    const responseReceived = waitForType(requester, 'LICENSE_RESPONSE');
    newProvider.send(JSON.stringify({
      type: 'LICENSE_RESPONSE',
      requestId: 'latest-provider',
      targetClientId: challenge.sourceClientId,
      ok: true,
      bodyBase64: 'BAUG',
    }));
    const response = await responseReceived;
    assert.equal(response.type, 'LICENSE_RESPONSE');
    assert.equal(response.ok, true);
    oldProvider.close();
    requester.close();
    newProvider.close();
  } finally {
    await app.close();
  }
});


test('el proveedor de extensión procesa solicitudes de cambio de audio de otro participante', async () => {
  const app = startWatchpartyServer({ port: 8896, ttlMs: 200 });
  await app.listen();
  try {
    const waitForType = (socket, type) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${type}`)), 1200);
      const listener = (event) => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type !== type) return;
        clearTimeout(timer);
        socket.removeEventListener('message', listener);
        resolve(message);
      };
      socket.addEventListener('message', listener);
    });
    const connect = async () => {
      const socket = new WebSocket('ws://127.0.0.1:8896/watchparty/ws', {
        headers: { Origin: 'http://localhost:8080' },
      });
      await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
      const joined = waitForType(socket, 'ROOM_STATE');
      socket.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'AUDI07' }));
      await joined;
      return socket;
    };
    const provider = await connect();
    const requester = await connect();
    const registered = waitForType(provider, 'SESSION_REGISTERED');
    provider.send(JSON.stringify({ type: 'REGISTER_SESSION', sessionToken: 'audio-provider-session-token' }));
    await registered;

    const forwarded = waitForType(provider, 'AUDIO_VERSION_REQUEST');
    requester.send(JSON.stringify({
      type: 'AUDIO_VERSION_REQUEST',
      requestId: 'audio-request-1',
      versionId: 'EPISODE02',
    }));
    const request = await forwarded;
    assert.equal(request.versionId, 'EPISODE02');
    assert.equal(request.sourceClientId.length > 0, true);

    const resultAtRequester = waitForType(requester, 'AUDIO_VERSION_RESULT');
    provider.send(JSON.stringify({
      type: 'AUDIO_VERSION_RESULT',
      requestId: request.requestId,
      targetClientId: request.sourceClientId,
      ok: true,
    }));
    const result = await resultAtRequester;
    assert.equal(result.ok, true);
    provider.close();
    requester.close();
  } finally {
    await app.close();
  }
});

test('reenvía RESOURCE_CHALLENGE al proveedor y RESOURCE_RESPONSE al solicitante', async () => {
  const app = startWatchpartyServer({ port: 8895, ttlMs: 200 });
  await app.listen();
  try {
    const waitForType = (socket, type) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout waiting for ' + type)), 1200);
      const listener = (event) => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type !== type) return;
        clearTimeout(timer);
        socket.removeEventListener('message', listener);
        resolve(message);
      };
      socket.addEventListener('message', listener);
    });
    const connect = async () => {
      const socket = new WebSocket('ws://127.0.0.1:8895/watchparty/ws', { headers: { Origin: 'http://localhost:8080' } });
      await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
      const joined = waitForType(socket, 'ROOM_STATE');
      socket.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'RES0UR' }));
      await joined;
      return socket;
    };
    const provider = await connect();
    const requester = await connect();
    const registered = waitForType(provider, 'SESSION_REGISTERED');
    provider.send(JSON.stringify({ type: 'REGISTER_SESSION', sessionToken: 'resource-provider-session-token' }));
    await registered;
    const forwarded = waitForType(provider, 'RESOURCE_CHALLENGE');
    requester.send(JSON.stringify({ type: 'RESOURCE_CHALLENGE', requestId: 'resource-request-1', targetUrl: 'https://static.crunchyrollcdn.com/segment.m4s', resourceType: 'SEGMENT', headers: { range: 'bytes=0-1023' } }));
    const challenge = await forwarded;
    assert.equal(challenge.type, 'RESOURCE_CHALLENGE');
    assert.equal(challenge.requestId, 'resource-request-1');
    assert.equal(challenge.resourceType, 'SEGMENT');
    assert.equal(challenge.headers.range, 'bytes=0-1023');
    const responseAtRequester = waitForType(requester, 'RESOURCE_RESPONSE');
    provider.send(JSON.stringify({ type: 'RESOURCE_RESPONSE', requestId: challenge.requestId, targetClientId: challenge.sourceClientId, ok: true, status: 206, headers: { 'content-type': 'video/mp4' }, bodyBase64: 'AQIDBA==' }));
    const response = await responseAtRequester;
    assert.equal(response.ok, true);
    assert.equal(response.status, 206);
    assert.equal(response.bodyBase64, 'AQIDBA==');
    provider.close();
    requester.close();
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


test('acepta y codifica frames WebSocket extendidos mayores de 64 KiB', () => {
  const payload = Buffer.alloc(70 * 1024, 0x61);
  const mask = Buffer.from([0x12, 0x34, 0x56, 0x78]);
  const frame = Buffer.alloc(14 + payload.length);
  frame[0] = 0x81;
  frame[1] = 0xff;
  frame.writeBigUInt64BE(BigInt(payload.length), 2);
  mask.copy(frame, 10);
  for (let index = 0; index < payload.length; index += 1) {
    frame[14 + index] = payload[index] ^ mask[index % 4];
  }
  const decoded = decodeFrame(frame);
  assert.equal(decoded.payload.length, payload.length);
  assert.deepEqual(decoded.payload, payload);

  const encoded = encodeFrameText(payload.toString('utf8'));
  assert.equal(encoded[1], 127);
  assert.equal(Number(encoded.readBigUInt64BE(2)), payload.length);
});


test('reenvía preferencias de subtítulos y calidad a los demás participantes', async () => {
  const app = startWatchpartyServer({ port: 8894, ttlMs: 200 });
  await app.listen();
  try {
    const waitForType = (socket, type) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout waiting for ' + type)), 1200);
      const listener = (event) => {
        let message;
        try { message = JSON.parse(event.data); } catch { return; }
        if (message.type !== type) return;
        clearTimeout(timer);
        socket.removeEventListener('message', listener);
        resolve(message);
      };
      socket.addEventListener('message', listener);
    });
    const connect = async () => {
      const socket = new WebSocket('ws://127.0.0.1:8894/watchparty/ws', {
        headers: { Origin: 'http://localhost:8080' },
      });
      await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
      const joined = waitForType(socket, 'ROOM_STATE');
      socket.send(JSON.stringify({ type: 'WS_JOIN', roomCode: 'PREF01' }));
      await joined;
      return socket;
    };
    const host = await connect();
    const viewer = await connect();
    const updateAtHost = waitForType(host, 'SYNC_STATE');
    viewer.send(JSON.stringify({
      type: 'PLAYER_PREFERENCES',
      subtitleLocale: 'es-419',
      qualityHeight: 1080,
    }));
    const update = await updateAtHost;
    assert.equal(update.action, 'preferences');
    assert.equal(update.playback.subtitleLocale, 'es-419');
    assert.equal(update.playback.qualityHeight, 1080);
    host.close();
    viewer.close();
  } finally {
    await app.close();
  }
});
