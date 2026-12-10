'use strict';

const crypto = require('crypto');
const http = require('http');
const { RoomStore, sanitizeRoomCode } = require('./room-store.cjs');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const DEFAULT_ALLOWED_ORIGINS = new Set([
  'http://localhost:8080',
  'http://127.0.0.1:8080',
  'http://localhost:8081',
  'http://127.0.0.1:8081',
]);

function createAcceptValue(key) {
  return crypto.createHash('sha1').update(`${key}${WS_GUID}`).digest('base64');
}

function encodeFrameText(value) {
  const payload = Buffer.from(String(value), 'utf8');
  if (payload.length > 65535) throw new Error('frame_too_large');

  if (payload.length <= 125) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }

  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(payload.length, 2);
  return Buffer.concat([header, payload]);
}

function decodeFrame(buffer) {
  if (buffer.length < 2) return null;

  const first = buffer[0];
  const second = buffer[1];
  const opcode = first & 0x0f;
  const masked = (second & 0x80) === 0x80;
  let length = second & 0x7f;
  let offset = 2;

  if (length === 126) {
    if (buffer.length < offset + 2) return null;
    length = buffer.readUInt16BE(offset);
    offset += 2;
  } else if (length === 127) {
    throw new Error('unsupported_frame_length');
  }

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

function startWatchpartyServer(options = {}) {
  const host = options.host || '127.0.0.1';
  const port = Number.isFinite(options.port) ? options.port : 8787;
  const path = options.path || '/watchparty/ws';
  const roomStore = options.roomStore || new RoomStore({ ttlMs: options.ttlMs });
  const allowedOrigins = options.allowedOrigins || DEFAULT_ALLOWED_ORIGINS;
  const now = typeof options.now === 'function' ? options.now : Date.now;

  const clients = new Map();
  const rooms = new Map();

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

  function closeClient(socket) {
    const meta = clients.get(socket);
    if (meta && meta.roomCode) {
      roomStore.leave(meta.roomCode, meta.clientId);
      unregisterRoomClient(meta.roomCode, socket);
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
      meta.hasExtension = Boolean(message.hasExtension);
      roomStore.join(roomCode, meta.clientId);
      registerRoomClient(roomCode, socket);

      const snapshot = roomStore.getRoomSnapshot(roomCode);
      json(socket, {
        type: 'ROOM_STATE',
        roomCode,
        state: snapshot,
        serverTime: now(),
      });

      broadcast(roomCode, {
        type: 'ROOM_PRESENCE',
        roomCode,
        connectedUsers: snapshot.connectedUsers,
        serverTime: now(),
      }, socket);
      return;
    }

    if (!meta.roomCode) {
      json(socket, errorMessage('join_required', 'send WS_JOIN before other messages'));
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

    if (message.type === 'CATALOG_UPDATE') {
      if (!meta.hasExtension) {
        json(socket, errorMessage('extension_required', 'catalog changes require an active extension'));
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
        state: snapshot,
        sourceClientId: meta.clientId,
        serverTime: now(),
      });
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
