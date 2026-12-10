'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { RoomStore } = require('../watchparty-room-backend/room-store.cjs');

test('calcula playhead vivo en ROOM_STATE al reproducir', () => {
  let nowMs = 10_000;
  const store = new RoomStore({ now: () => nowMs, ttlMs: 200 });

  store.join('A7K9M2', 'client-1');
  store.applyPlayerAction('A7K9M2', { action: 'play', playhead: 40, playbackRate: 1 });

  nowMs = 13_500;
  const snapshot = store.getRoomSnapshot('A7K9M2');
  assert.equal(snapshot.playback.state, 'playing');
  assert.equal(snapshot.playback.playhead, 43.5);
});

test('elimina la sala tras TTL cuando queda vacia', async () => {
  const deleted = [];
  const store = new RoomStore({
    ttlMs: 40,
    onRoomDeleted: (roomCode) => deleted.push(roomCode),
  });

  store.join('B8P1Q4', 'client-1');
  store.leave('B8P1Q4', 'client-1');
  await new Promise((resolve) => setTimeout(resolve, 70));

  assert.equal(store.getRoomState('B8P1Q4'), null);
  assert.deepEqual(deleted, ['B8P1Q4']);
});

test('conserva cache y cancela purga si alguien vuelve antes del TTL', async () => {
  const store = new RoomStore({ ttlMs: 90 });

  store.join('C3D4E5', 'client-1');
  store.applyCatalogUpdate('C3D4E5', {
    series: { id: 'SERIE1', title: 'Serie test' },
    seasonId: 'S1',
    episodeId: 'E1',
    seasonsCache: [{ id: 'S1', title: 'Temporada 1' }],
    episodesCache: { S1: [{ id: 'E1', number: 1 }] },
    mediaSnapshot: {
      manifestUrlOrDescriptor: 'https://example.test/manifest.mpd',
      subtitleTracks: [{ locale: 'es-419', vtt: 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nHola' }],
    },
  });

  store.leave('C3D4E5', 'client-1');
  await new Promise((resolve) => setTimeout(resolve, 40));
  store.join('C3D4E5', 'client-2');
  await new Promise((resolve) => setTimeout(resolve, 70));

  const state = store.getRoomState('C3D4E5');
  assert.ok(state);
  assert.equal(state.series.id, 'SERIE1');
  assert.equal(state.episodeId, 'E1');
  assert.equal(state.mediaSnapshot.subtitleTracks.length, 1);
});
