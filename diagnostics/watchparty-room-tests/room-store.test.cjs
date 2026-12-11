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
      durationSeconds: 1200,
      qualityLevels: [{ width: 1280, height: 720, bandwidth: 2800000 }],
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
  assert.equal(state.mediaSnapshot.durationSeconds, 1200);
  assert.deepEqual(state.mediaSnapshot.qualityLevels, [
    { width: 1280, height: 720, bandwidth: 2800000 },
  ]);
});

test('acepta sincronizaciones periódicas sin cambiar el estado playing', () => {
  let nowMs = 10_000;
  const store = new RoomStore({ now: () => nowMs });
  store.join('D4E5F6', 'provider');
  store.applyPlayerAction('D4E5F6', { action: 'play', playhead: 12, playbackRate: 1 });
  nowMs = 12_000;
  const snapshot = store.applyPlayerAction('D4E5F6', { action: 'sync', playhead: 14, playbackRate: 1 });
  assert.equal(snapshot.playback.state, 'playing');
  assert.equal(snapshot.playback.playhead, 14);
  nowMs = 13_500;
  assert.equal(store.getRoomSnapshot('D4E5F6').playback.playhead, 15.5);
});

test('limpia calidades y metadatos del episodio anterior al cambiar de episodio', () => {
  const store = new RoomStore();
  store.join('J9K2L3', 'provider');
  store.applyCatalogUpdate('J9K2L3', {
    episodeId: 'EPISODE01',
    mediaSnapshot: {
      durationSeconds: 1440,
      qualityLevels: [{ width: 1920, height: 1080, bandwidth: 5000000 }],
      audioVersions: [{ id: 'EPISODE01' }],
    },
  });
  store.applyCatalogUpdate('J9K2L3', {
    episodeId: 'EPISODE02',
    mediaSnapshot: { durationSeconds: 0, qualityLevels: [], audioVersions: [] },
  });
  const snapshot = store.getRoomState('J9K2L3');
  assert.equal(snapshot.episodeId, 'EPISODE02');
  assert.equal(snapshot.mediaSnapshot.durationSeconds, 0);
  assert.deepEqual(snapshot.mediaSnapshot.qualityLevels, []);
  assert.deepEqual(snapshot.mediaSnapshot.audioVersions, []);
});

test('conserva el catálogo completo de audio y subtítulos compartidos', () => {
  const store = new RoomStore();
  store.join('E5F6G7', 'provider');
  store.applyCatalogUpdate('E5F6G7', {
    episodeId: 'EPISODE01',
    mediaSnapshot: {
      manifestUrlOrDescriptor: '{"version":1}',
      audioVersions: [{ id: 'EPISODE02', audioLocale: 'ja-JP' }],
      subtitleCatalog: [{ locale: 'es-419', format: 'ass' }],
      subtitleTracks: [{ trackIndex: 3, vtt: 'WEBVTT' }],
    },
  });
  const snapshot = store.getRoomSnapshot('E5F6G7');
  assert.deepEqual(snapshot.mediaSnapshot.audioVersions, [{ id: 'EPISODE02', audioLocale: 'ja-JP' }]);
  assert.deepEqual(snapshot.mediaSnapshot.subtitleCatalog, [{ locale: 'es-419', format: 'ass' }]);
  assert.deepEqual(snapshot.mediaSnapshot.subtitleTracks, [{ trackIndex: 3, vtt: 'WEBVTT' }]);
});


test('conserva duración y calidades publicadas por el proveedor', () => {
  const store = new RoomStore();
  store.join('F6G7H8', 'provider');
  store.applyCatalogUpdate('F6G7H8', {
    episodeId: 'EPISODE01',
    mediaSnapshot: {
      durationSeconds: 1440.5,
      qualityLevels: [
        { width: 854, height: 480, bandwidth: 900000 },
        { width: 1920, height: 1080, bandwidth: 5000000 },
        { width: -1, height: 9000, bandwidth: -5 },
      ],
    },
  });
  const snapshot = store.getRoomState('F6G7H8');
  assert.equal(snapshot.mediaSnapshot.durationSeconds, 1440.5);
  assert.deepEqual(snapshot.mediaSnapshot.qualityLevels, [
    { width: 854, height: 480, bandwidth: 900000 },
    { width: 1920, height: 1080, bandwidth: 5000000 },
  ]);
});

test('aplica preferencias remotas sin modificar playhead ni estado de reproducción', () => {
  let nowMs = 10_000;
  const store = new RoomStore({ now: () => nowMs });
  store.join('G7H8J9', 'provider');
  store.applyPlayerAction('G7H8J9', { action: 'play', playhead: 25 });
  nowMs = 12_000;
  const snapshot = store.applyPlayerPreferences('G7H8J9', {
    subtitleLocale: 'es-419',
    qualityHeight: 1080,
  });
  assert.equal(snapshot.playback.state, 'playing');
  assert.equal(snapshot.playback.playhead, 27);
  assert.equal(snapshot.playback.subtitleLocale, 'es-419');
  assert.equal(snapshot.playback.qualityHeight, 1080);
});


test('rechaza preferencias vacías o con valores fuera de rango', () => {
  const store = new RoomStore();
  store.join('H8J9K2', 'provider');
  assert.equal(store.applyPlayerPreferences('H8J9K2', {}), null);
  assert.equal(store.applyPlayerPreferences('H8J9K2', { qualityHeight: 9000 }), null);
  assert.equal(store.getRoomState('H8J9K2').playback.qualityHeight, -1);
});
