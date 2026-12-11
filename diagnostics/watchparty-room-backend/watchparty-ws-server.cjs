'use strict';

const crypto = require('crypto');
const http = require('http');
const { RoomStore, sanitizeRoomCode } = require('./room-store.cjs');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_FRAME_BYTES = 12 * 1024 * 1024;
const DEFAULT_ALLOWED_ORIGINS = new Set([
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:8081',
  'http://127.0.0.1:8081',
  'https://bukaii.github.io',
]);

function createAcceptValue(key) {
  return crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64');
}

function encodeFrameText(value) {
  const payload = Buffer.from(String(value), 'utf8');
  if (payload.length > MAX_FRAME_BYTES) throw new Error('frame_too_large');
  if (payload.length <= 125) return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  if (payload.length <= 65535) {
    const header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x81;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

function decodeFrame(buffer) {
  if (buffer.length < 2) return null;

  const first = buffer[0];
  const second = buffer[1];
  const fin = (first & 0x80) === 0x80;
  const opcode = first & 0x0f;
  const masked = (second & 0x80) === 0x80;
  let length = second & 0x7f;
  let offset = 2;

  if (!fin && (opcode === 0x1 || opcode === 0x2)) {
    throw new Error('fragmented_frames_not_supported');
  }

  if (length === 126) {
    if (buffer.length < offset + 2) return null;
    length = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (length === 127) {
    if (buffer.length < offset + 8) return null;
    const extendedLength = buffer.readBigUInt64BE(offset);
    if (extendedLength > BigInt(MAX_FRAME_BYTES)) throw new Error('frame_too_large');
    length = Number(extendedLength);
    offset += 8;
  }
  if (length > MAX_FRAME_BYTES) throw new Error('frame_too_large');
  if (!masked) throw new Error('client_frame_must_be_masked');
  if (buffer.length < offset + 4 + length) return null;

  const mask = buffer.subarray(offset, offset + 4);
  offset += 4;
  const payload = Buffer.alloc(length);
  for (let i = 0; i < length; i += 1) {
    payload[i] = buffer[offset + i] ^ mask[i % 4];
  }

  const consumed = offset + length;
  return { opcode, payload, consumed };
}

function json(socket, message) {
  socket.write(encodeFrameText(JSON.stringify(message)));
}

function errorMessage(code, detail) {
  return {
    type: 'ERROR',
    code,
    detail,
    serverTime: Date.now(),
  };
}

function sanitizeChatText(value) {
  return String(value || '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, 400);
}

function startWatchpartyServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = Number.isFinite(options.port) ? options.port : 8787;
  const path = options.path || '/watchparty/ws';
  const roomStore = options.roomStore || new RoomStore({ ttlMs: options.ttlMs });
  const allowedOrigins = options.allowedOrigins || DEFAULT_ALLOWED_ORIGINS;
  const now = typeof options.now === 'function' ? options.now : Date.now;

  const clients = new Map();
  const rooms = new Map();
  const pendingChallenges = new Map(); // requestId -> { requesterClientId, providerClientId, expiresAt }
  const pendingResourceChallenges = new Map(); // requestId -> { requesterClientId, providerClientId, expiresAt }
  const pendingAudioVersionRequests = new Map(); // requestId -> { requesterClientId, providerClientId, expiresAt }

  function socketByClientId(clientId) {
    for (const [socket, meta] of clients.entries()) {
      if (meta.clientId === clientId) return socket;
    }
    return null;
  }

  function registerRoomClient(roomCode, socket) {
    let sockets = rooms.get(roomCode);
    if (!sockets) {
      sockets = new Set();
      rooms.set(roomCode, sockets);
    }
    sockets.add(socket);
  }

  function unregisterRoomClient(roomCode, socket) {
    const sockets = rooms.get(roomCode);
    if (!sockets) return;
    sockets.delete(socket);
    if (sockets.size === 0) rooms.delete(roomCode);
  }

  function broadcast(roomCode, payload, skipSocket) {
    const sockets = rooms.get(roomCode);
    if (!sockets) return;

    for (const socket of sockets) {
      if (skipSocket && socket === skipSocket) continue;
      if (socket.destroyed) continue;
      json(socket, payload);
    }
  }

  function roomPresence(roomCode) {
    const sockets = rooms.get(roomCode) || new Set();
    let extensionVerifiedUsers = 0;
    for (const candidate of sockets) {
      if (clients.get(candidate)?.extensionVerified) extensionVerifiedUsers += 1;
    }
    return { connectedUsers: sockets.size, extensionVerifiedUsers };
  }

  function broadcastPresence(roomCode, skipSocket) {
    const presence = roomPresence(roomCode);
    broadcast(roomCode, {
      type: 'ROOM_PRESENCE',
      roomCode,
      ...presence,
      serverTime: now(),
    }, skipSocket);
  }

  function failPendingForClient(meta) {
    if (!meta?.clientId) return;
    for (const [requestId, pending] of pendingChallenges) {
      if (pending.requesterClientId === meta.clientId) {
        pendingChallenges.delete(requestId);
      } else if (pending.providerClientId === meta.clientId) {
        pendingChallenges.delete(requestId);
        const requester = socketByClientId(pending.requesterClientId);
        if (requester && !requester.destroyed) {
          json(requester, { type: 'LICENSE_RESPONSE', roomCode: meta.roomCode, requestId, ok: false, reason: 'extension_provider_disconnected', serverTime: now() });
        }
      }
    }
    for (const [requestId, pending] of pendingResourceChallenges) {
      if (pending.requesterClientId === meta.clientId) {
        pendingResourceChallenges.delete(requestId);
      } else if (pending.providerClientId === meta.clientId) {
        pendingResourceChallenges.delete(requestId);
        const requester = socketByClientId(pending.requesterClientId);
        if (requester && !requester.destroyed) {
          json(requester, { type: 'RESOURCE_RESPONSE', roomCode: meta.roomCode, requestId, ok: false, reason: 'extension_provider_disconnected', serverTime: now() });
        }
      }
    }
    for (const [requestId, pending] of pendingAudioVersionRequests) {
      if (pending.requesterClientId === meta.clientId) {
        pendingAudioVersionRequests.delete(requestId);
      } else if (pending.providerClientId === meta.clientId) {
        pendingAudioVersionRequests.delete(requestId);
        const requester = socketByClientId(pending.requesterClientId);
        if (requester && !requester.destroyed) {
          json(requester, { type: 'AUDIO_VERSION_RESULT', roomCode: meta.roomCode, requestId, ok: false, reason: 'extension_provider_disconnected', serverTime: now() });
        }
      }
    }
  }

  function closeClient(socket) {
    const meta = clients.get(socket);
    failPendingForClient(meta);
    if (meta && meta.roomCode) {
      const roomCode = meta.roomCode;
      roomStore.leave(roomCode, meta.clientId);
      unregisterRoomClient(roomCode, socket);
      clients.delete(socket);
      broadcastPresence(roomCode);
      return;
    }
    clients.delete(socket);
  }

  function handleMessage(socket, message) {
    if (!message || typeof message !== 'object') {
      json(socket, errorMessage('invalid_payload', 'message must be a JSON object'));
      return;
    }

    const meta = clients.get(socket);
    if (!meta) return;

    if (message.type === 'WS_JOIN') {
      const roomCode = sanitizeRoomCode(message.roomCode);
      if (!roomCode) {
        json(socket, errorMessage('invalid_room', 'roomCode must have 6 alphanumeric characters'));
        return;
      }

      if (meta.roomCode && meta.roomCode !== roomCode) {
        roomStore.leave(meta.roomCode, meta.clientId);
        unregisterRoomClient(meta.roomCode, socket);
      }

      meta.roomCode = roomCode;
      meta.extensionVerified = false;
      meta.sessionTokenDigest = '';
      meta.sessionRegisteredAt = 0;
      roomStore.join(roomCode, meta.clientId);
      registerRoomClient(roomCode, socket);

      const snapshot = roomStore.getRoomSnapshot(roomCode);
      json(socket, {
        type: 'ROOM_STATE',
        roomCode,
        clientId: meta.clientId,
        state: { ...snapshot, ...roomPresence(roomCode) },
        serverTime: now(),
      });
      broadcastPresence(roomCode, socket);
      return;
    }

    if (!meta.roomCode) {
      json(socket, errorMessage('join_required', 'send WS_JOIN before other messages'));
      return;
    }

    if (message.type === 'REGISTER_SESSION') {
      const token = typeof message.sessionToken === 'string' ? message.sessionToken.trim() : '';
      if (!token || token.length < 16) {
        json(socket, errorMessage('invalid_session_token', 'sessionToken is missing or too short'));
        return;
      }
      meta.extensionVerified = true;
      meta.sessionTokenDigest = crypto.createHash('sha256').update(token).digest('hex');
      meta.sessionRegisteredAt = now();
      json(socket, { type: 'SESSION_REGISTERED', roomCode: meta.roomCode, serverTime: now() });
      broadcastPresence(meta.roomCode, socket);
      return;
    }

    if (message.type === 'AUDIO_VERSION_REQUEST') {
      const requestId = typeof message.requestId === 'string' ? message.requestId.trim().slice(0, 120) : '';
      const versionId = typeof message.versionId === 'string' ? message.versionId.trim() : '';
      if (!requestId || !/^[A-Z0-9]{8,16}$/i.test(versionId)) {
        json(socket, errorMessage('invalid_audio_version_request', 'requestId or versionId is invalid'));
        return;
      }
      const providerSocket = [...(rooms.get(meta.roomCode) || [])]
        .filter((candidate) => {
          if (candidate === socket || candidate.destroyed) return false;
          const providerMeta = clients.get(candidate);
          return Boolean(providerMeta?.extensionVerified && providerMeta.sessionTokenDigest);
        })
        .sort((left, right) =>
          (clients.get(right)?.sessionRegisteredAt || 0) - (clients.get(left)?.sessionRegisteredAt || 0))[0] || null;
      if (!providerSocket) {
        json(socket, { type: 'AUDIO_VERSION_RESULT', roomCode: meta.roomCode, requestId, ok: false, reason: 'extension_provider_not_available', serverTime: now() });
        return;
      }
      const providerMeta = clients.get(providerSocket);
      pendingAudioVersionRequests.set(requestId, {
        requesterClientId: meta.clientId,
        providerClientId: providerMeta.clientId,
        expiresAt: now() + 75000,
      });
      json(providerSocket, {
        type: 'AUDIO_VERSION_REQUEST',
        roomCode: meta.roomCode,
        requestId,
        versionId,
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'AUDIO_VERSION_RESULT') {
      if (!meta.extensionVerified) {
        json(socket, errorMessage('extension_verification_required', 'audio version responses require a verified extension session'));
        return;
      }
      const requestId = typeof message.requestId === 'string' ? message.requestId.trim().slice(0, 120) : '';
      const targetClientId = typeof message.targetClientId === 'string' ? message.targetClientId.trim() : '';
      const pending = pendingAudioVersionRequests.get(requestId);
      if (!pending || pending.providerClientId !== meta.clientId ||
          pending.requesterClientId !== targetClientId || now() > pending.expiresAt) {
        pendingAudioVersionRequests.delete(requestId);
        json(socket, errorMessage('invalid_or_expired_audio_version_request', 'audio version response does not match a pending request'));
        return;
      }
      pendingAudioVersionRequests.delete(requestId);
      const targetSocket = socketByClientId(targetClientId);
      const targetMeta = targetSocket ? clients.get(targetSocket) : null;
      if (!targetSocket || !targetMeta || targetMeta.roomCode !== meta.roomCode) {
        json(socket, errorMessage('audio_version_target_not_found', 'target client is not available in this room'));
        return;
      }
      json(targetSocket, {
        type: 'AUDIO_VERSION_RESULT',
        roomCode: meta.roomCode,
        requestId,
        ok: Boolean(message.ok),
        reason: typeof message.reason === 'string' ? message.reason.slice(0, 200) : '',
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'PLAYER_PREFERENCES') {
      const snapshot = roomStore.applyPlayerPreferences(meta.roomCode, message);
      if (!snapshot) {
        json(socket, errorMessage('invalid_player_preferences', 'subtitleLocale or qualityHeight is invalid'));
        return;
      }
      broadcast(meta.roomCode, {
        type: 'SYNC_STATE',
        roomCode: meta.roomCode,
        sourceClientId: meta.clientId,
        action: 'preferences',
        playback: snapshot.playback,
        serverTime: now(),
      }, socket);
      return;
    }

    if (message.type === 'PLAYER_ACTION') {
      const snapshot = roomStore.applyPlayerAction(meta.roomCode, message);
      if (!snapshot) {
        json(socket, errorMessage('invalid_player_action', 'action must be play, pause or seek'));
        return;
      }

      broadcast(meta.roomCode, {
        type: 'SYNC_STATE',
        roomCode: meta.roomCode,
        sourceClientId: meta.clientId,
        action: message.action,
        playback: snapshot.playback,
        serverTime: now(),
      }, socket);
      return;
    }

    if (message.type === 'CHAT_MESSAGE') {
      const text = sanitizeChatText(message.text);
      if (!text) {
        json(socket, errorMessage('invalid_chat_message', 'text is required'));
        return;
      }
      roomStore.touch(meta.roomCode);
      broadcast(meta.roomCode, {
        type: 'CHAT_MESSAGE',
        roomCode: meta.roomCode,
        sourceClientId: meta.clientId,
        text,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'CATALOG_UPDATE') {
      if (!meta.extensionVerified) {
        json(socket, errorMessage('extension_verification_required', 'catalog changes require a verified extension session'));
        return;
      }
      const snapshot = roomStore.applyCatalogUpdate(meta.roomCode, message.state || {});
      if (!snapshot) {
        json(socket, errorMessage('invalid_catalog_update', 'invalid catalog update payload'));
        return;
      }
      broadcast(meta.roomCode, {
        type: 'ROOM_STATE',
        roomCode: meta.roomCode,
        state: { ...snapshot, ...roomPresence(meta.roomCode) },
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'LICENSE_CHALLENGE') {
      const requestId = typeof message.requestId === 'string'
        ? message.requestId.trim().slice(0, 120)
        : '';
      const challengeBase64 = typeof message.challengeBase64 === 'string'
        ? message.challengeBase64.trim()
        : '';
      if (!requestId || !challengeBase64 || challengeBase64.length > 2_800_000) {
        json(socket, errorMessage('invalid_license_challenge', 'requestId or challengeBase64 is invalid'));
        return;
      }
      const sockets = [...(rooms.get(meta.roomCode) || [])];
      const providerSocket = sockets
        .filter((candidate) => {
          if (candidate === socket || candidate.destroyed) return false;
          const providerMeta = clients.get(candidate);
          return Boolean(providerMeta?.extensionVerified && providerMeta.sessionTokenDigest);
        })
        .sort((left, right) =>
          (clients.get(right)?.sessionRegisteredAt || 0) - (clients.get(left)?.sessionRegisteredAt || 0))[0] || null;
      if (!providerSocket) {
        json(socket, {
          type: 'LICENSE_RESPONSE',
          roomCode: meta.roomCode,
          requestId,
          ok: false,
          reason: 'extension_provider_not_available',
          serverTime: now(),
        });
        return;
      }
      const providerMeta = clients.get(providerSocket);
      pendingChallenges.set(requestId, {
        requesterClientId: meta.clientId,
        providerClientId: providerMeta.clientId,
        expiresAt: now() + 75000,
      });
      json(providerSocket, {
        type: 'LICENSE_CHALLENGE',
        roomCode: meta.roomCode,
        requestId,
        challengeBase64,
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'LICENSE_RESPONSE') {
      if (!meta.extensionVerified) {
        json(socket, errorMessage('extension_verification_required', 'license responses require a verified extension session'));
        return;
      }
      const requestId = typeof message.requestId === 'string'
        ? message.requestId.trim().slice(0, 120)
        : '';
      const targetClientId = typeof message.targetClientId === 'string'
        ? message.targetClientId.trim()
        : '';
      const challenge = pendingChallenges.get(requestId);
      if (!challenge || challenge.providerClientId !== meta.clientId || challenge.requesterClientId !== targetClientId || now() > challenge.expiresAt) {
        pendingChallenges.delete(requestId);
        json(socket, errorMessage('invalid_or_expired_challenge', 'license response does not match a pending authorized challenge'));
        return;
      }
      pendingChallenges.delete(requestId);
      if (typeof message.bodyBase64 === 'string' && message.bodyBase64.length > 3_200_000) {
        json(socket, errorMessage('license_response_too_large', 'bodyBase64 exceeds allowed limit'));
        return;
      }
      const targetSocket = socketByClientId(targetClientId);
      const targetMeta = targetSocket ? clients.get(targetSocket) : null;
      if (!targetSocket || !targetMeta || targetMeta.roomCode !== meta.roomCode) {
        json(socket, errorMessage('license_target_not_found', 'target client is not available in this room'));
        return;
      }
      const relayPayload = {
        type: 'LICENSE_RESPONSE',
        roomCode: meta.roomCode,
        requestId,
        ok: Boolean(message.ok),
        status: Number.isFinite(message.status) ? message.status : undefined,
        reason: typeof message.reason === 'string' ? message.reason.slice(0, 200) : '',
        contentType: typeof message.contentType === 'string' ? message.contentType.slice(0, 120) : '',
        licenseFormat: typeof message.licenseFormat === 'string' ? message.licenseFormat.slice(0, 80) : '',
        bodyBase64: typeof message.bodyBase64 === 'string' ? message.bodyBase64 : '',
        upstreamCode: typeof message.upstreamCode === 'string' ? message.upstreamCode.slice(0, 80) : '',
        sourceClientId: meta.clientId,
        serverTime: now(),
      };
      json(targetSocket, relayPayload);
      return;
    }

        if (message.type === 'RESOURCE_CHALLENGE') {
      const requestId = typeof message.requestId === 'string'
        ? message.requestId.trim().slice(0, 120)
        : '';
      const targetUrl = typeof message.targetUrl === 'string' ? message.targetUrl.trim().slice(0, 2000) : '';
      const resourceType = typeof message.resourceType === 'string' ? message.resourceType.slice(0, 20) : '';
      const requestHeaders = message.headers && typeof message.headers === 'object' && !Array.isArray(message.headers)
        ? message.headers : {};
      if (!requestId || !targetUrl) {
        json(socket, errorMessage('invalid_resource_challenge', 'requestId or targetUrl is invalid'));
        return;
      }
      const sockets = [...(rooms.get(meta.roomCode) || [])];
      const providerSocket = sockets
        .filter((candidate) => {
          if (candidate === socket || candidate.destroyed) return false;
          const providerMeta = clients.get(candidate);
          return Boolean(providerMeta?.extensionVerified && providerMeta.sessionTokenDigest);
        })
        .sort((left, right) =>
          (clients.get(right)?.sessionRegisteredAt || 0) - (clients.get(left)?.sessionRegisteredAt || 0))[0] || null;
      if (!providerSocket) {
        json(socket, {
          type: 'RESOURCE_RESPONSE',
          roomCode: meta.roomCode,
          requestId,
          ok: false,
          reason: 'extension_provider_not_available',
          serverTime: now(),
        });
        return;
      }
      const providerMeta = clients.get(providerSocket);
      pendingResourceChallenges.set(requestId, {
        requesterClientId: meta.clientId,
        providerClientId: providerMeta.clientId,
        expiresAt: now() + 75000,
      });
      json(providerSocket, {
        type: 'RESOURCE_CHALLENGE',
        roomCode: meta.roomCode,
        requestId,
        targetUrl,
        resourceType,
        headers: requestHeaders,
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
      return;
    }

    if (message.type === 'RESOURCE_RESPONSE') {
      if (!meta.extensionVerified) {
        json(socket, errorMessage('extension_verification_required', 'resource responses require a verified extension session'));
        return;
      }
      const requestId = typeof message.requestId === 'string'
        ? message.requestId.trim().slice(0, 120)
        : '';
      const targetClientId = typeof message.targetClientId === 'string'
        ? message.targetClientId.trim()
        : '';
      const challenge = pendingResourceChallenges.get(requestId);
      if (!challenge || challenge.providerClientId !== meta.clientId || challenge.requesterClientId !== targetClientId || now() > challenge.expiresAt) {
        pendingResourceChallenges.delete(requestId);
        json(socket, errorMessage('invalid_or_expired_resource_challenge', 'resource response does not match a pending authorized challenge'));
        return;
      }
      pendingResourceChallenges.delete(requestId);
      if (typeof message.bodyBase64 === 'string' && message.bodyBase64.length > 11_000_000) {
        json(socket, errorMessage('resource_response_too_large', 'bodyBase64 exceeds allowed limit'));
        return;
      }
      const targetSocket = socketByClientId(targetClientId);
      const targetMeta = targetSocket ? clients.get(targetSocket) : null;
      if (!targetSocket || !targetMeta || targetMeta.roomCode !== meta.roomCode) {
        json(socket, errorMessage('resource_target_not_found', 'target client is not available in this room'));
        return;
      }
      const relayPayload = {
        type: 'RESOURCE_RESPONSE',
        roomCode: meta.roomCode,
        requestId,
        ok: Boolean(message.ok),
        status: Number.isFinite(message.status) ? message.status : undefined,
        reason: typeof message.reason === 'string' ? message.reason.slice(0, 200) : '',
        headers: message.headers && typeof message.headers === 'object' && !Array.isArray(message.headers) ? message.headers : {},
        finalUrl: typeof message.finalUrl === 'string' ? message.finalUrl.slice(0, 2000) : '',
        bodyBase64: typeof message.bodyBase64 === 'string' ? message.bodyBase64 : '',
        upstreamCode: typeof message.upstreamCode === 'string' ? message.upstreamCode.slice(0, 80) : '',
        sourceClientId: meta.clientId,
        serverTime: now(),
      };
      json(targetSocket, relayPayload);
      return;
    }

    if (message.type === 'ROOM_PING') {
      roomStore.touch(meta.roomCode);
      json(socket, { type: 'ROOM_PONG', roomCode: meta.roomCode, serverTime: now() });
      return;
    }

    json(socket, errorMessage('unsupported_message', `type not supported: ${String(message.type)}`));
  }

  const server = http.createServer((request, response) => {
    response.statusCode = 404;
    response.setHeader('content-type', 'application/json; charset=utf-8');
    response.end(JSON.stringify({ error: 'not_found' }));
  });

  server.on('upgrade', (request, socket) => {
    const origin = request.headers.origin || '';
    const requestPath = new URL(request.url || '/', 'http://localhost').pathname;

    if (!allowedOrigins.has(origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }

    if (requestPath !== path) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    if (request.headers.upgrade !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const key = request.headers['sec-websocket-key'];
    if (!key || typeof key !== 'string') {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = createAcceptValue(key);
    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n',
    ];
    socket.write(headers.join('\r\n'));

    const clientId = crypto.randomUUID();
    clients.set(socket, { clientId, roomCode: '', hasExtension: false, buffer: Buffer.alloc(0) });

    socket.on('data', (chunk) => {
      const meta = clients.get(socket);
      if (!meta) return;

      meta.buffer = Buffer.concat([meta.buffer, chunk]);
      if (meta.buffer.length > MAX_FRAME_BYTES + 14) {
        socket.destroy();
        closeClient(socket);
        return;
      }
      while (meta.buffer.length > 0) {
        let frame;
        try {
          frame = decodeFrame(meta.buffer);
        } catch {
          socket.destroy();
          closeClient(socket);
          return;
        }

        if (!frame) return;
        meta.buffer = meta.buffer.subarray(frame.consumed);

        if (frame.opcode === 0x8) {
          socket.end();
          closeClient(socket);
          return;
        }
        if (frame.opcode !== 0x1) continue;

        let payload;
        try {
          payload = JSON.parse(frame.payload.toString('utf8'));
        } catch {
          json(socket, errorMessage('invalid_json', 'message is not valid JSON'));
          continue;
        }

        handleMessage(socket, payload);
      }
    });

    socket.on('error', () => {
      closeClient(socket);
    });

    socket.on('close', () => {
      closeClient(socket);
    });

    socket.on('end', () => {
      closeClient(socket);
    });
  });

  return {
    roomStore,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
          server.off('error', reject);
          resolve();
        });
      });
    },
    close() {
      for (const socket of clients.keys()) {
        socket.destroy();
      }
      return new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    },
    get address() {
      return server.address();
    },
  };
}

if (require.main === module) {
  const app = startWatchpartyServer();
  app.listen()
    .then(() => {
      const address = app.address;
      console.log(`watchparty websocket server listening on ws://${address.address}:${address.port}/watchparty/ws`);
    })
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    });
}

module.exports = {
  startWatchpartyServer,
  encodeFrameText,
  decodeFrame,
};
