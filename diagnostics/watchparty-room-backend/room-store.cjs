'use strict';

const ROOM_CODE_REGEX = /^[A-Z0-9]{6}$/;
const DEFAULT_TTL_MS = 10 * 60 * 1000;

function sanitizeRoomCode(value) {
	const normalized = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
	return ROOM_CODE_REGEX.test(normalized) ? normalized : '';
}

function createPlayback(nowMs) {
	return {
		state: 'paused',
		playhead: 0,
		updatedAt: nowMs,
		playbackRate: 1,
		audioLocale: '',
		subtitleLocale: '',
		qualityHeight: -1,
	};
}

function createRoomState(roomCode, nowMs) {
	return {
		roomCode,
		series: null,
		seasonId: '',
		episodeId: '',
		seasonsCache: [],
		episodesCache: {},
		playback: createPlayback(nowMs),
		mediaSnapshot: {
			manifestUrlOrDescriptor: '',
			audioVersions: [],
			subtitleCatalog: [],
			subtitleTracks: [],
			durationSeconds: 0,
			qualityLevels: [],
		},
		lastActivityAt: nowMs,
	};
}

function computeLivePlayhead(playback, nowMs) {
	const base = Number.isFinite(playback.playhead) ? playback.playhead : 0;
	if (playback.state !== 'playing') return Math.max(0, base);
	const updatedAt = Number.isFinite(playback.updatedAt) ? playback.updatedAt : nowMs;
	const elapsedSec = Math.max(0, (nowMs - updatedAt) / 1000);
	const rate = Number.isFinite(playback.playbackRate) && playback.playbackRate > 0 ? playback.playbackRate : 1;
	return Math.max(0, base + elapsedSec * rate);
}

function toFiniteNumber(value, fallback = 0) {
	return Number.isFinite(value) ? value : fallback;
}

class RoomStore {
	constructor(options = {}) {
		this.ttlMs = Number.isFinite(options.ttlMs) ? options.ttlMs : DEFAULT_TTL_MS;
		this.now = typeof options.now === 'function' ? options.now : Date.now;
		this.onRoomDeleted = typeof options.onRoomDeleted === 'function' ? options.onRoomDeleted : () => {};
		this.rooms = new Map();
	}

	ensureRoom(rawRoomCode) {
		const roomCode = sanitizeRoomCode(rawRoomCode);
		if (!roomCode) return null;

		const existing = this.rooms.get(roomCode);
		if (existing) {
			if (existing.deletionTimer) {
				clearTimeout(existing.deletionTimer);
				existing.deletionTimer = null;
			}
			return existing;
		}

		const nowMs = this.now();
		const room = {
			state: createRoomState(roomCode, nowMs),
			members: new Set(),
			deletionTimer: null,
		};
		this.rooms.set(roomCode, room);
		return room;
	}

	join(rawRoomCode, clientId) {
		const room = this.ensureRoom(rawRoomCode);
		if (!room) return null;

		room.members.add(clientId);
		room.state.lastActivityAt = this.now();
		return room.state;
	}

	leave(rawRoomCode, clientId) {
		const roomCode = sanitizeRoomCode(rawRoomCode);
		if (!roomCode) return;

		const room = this.rooms.get(roomCode);
		if (!room) return;

		room.members.delete(clientId);
		room.state.lastActivityAt = this.now();

		if (room.members.size === 0 && !room.deletionTimer) {
			room.deletionTimer = setTimeout(() => {
				const candidate = this.rooms.get(roomCode);
				if (!candidate) return;
				if (candidate.members.size > 0) {
					candidate.deletionTimer = null;
					return;
				}
				this.rooms.delete(roomCode);
				this.onRoomDeleted(roomCode);
			}, this.ttlMs);
		}
	}

	touch(rawRoomCode) {
		const roomCode = sanitizeRoomCode(rawRoomCode);
		if (!roomCode) return;
		const room = this.rooms.get(roomCode);
		if (!room) return;
		room.state.lastActivityAt = this.now();
	}

	getRoomState(rawRoomCode) {
		const roomCode = sanitizeRoomCode(rawRoomCode);
		if (!roomCode) return null;

		const room = this.rooms.get(roomCode);
		if (!room) return null;

		return room.state;
	}

	getRoomSnapshot(rawRoomCode) {
		const roomCode = sanitizeRoomCode(rawRoomCode);
		if (!roomCode) return null;

		const room = this.rooms.get(roomCode);
		if (!room) return null;

		const nowMs = this.now();
		const state = room.state;
		return {
			...state,
			connectedUsers: room.members.size,
			playback: {
				...state.playback,
				playhead: computeLivePlayhead(state.playback, nowMs),
				updatedAt: nowMs,
			},
		};
	}

	applyPlayerAction(rawRoomCode, payload = {}) {
		const state = this.getRoomState(rawRoomCode);
		if (!state) return null;

		const nowMs = this.now();
		const action = payload.action;
		const incomingPlayhead = toFiniteNumber(payload.playhead, state.playback.playhead);
		const nextPlayhead = Math.max(0, incomingPlayhead);

		if (action === 'play') {
			state.playback.state = 'playing';
			state.playback.playhead = nextPlayhead;
			state.playback.updatedAt = nowMs;
		} else if (action === 'pause') {
			state.playback.state = 'paused';
			state.playback.playhead = nextPlayhead;
			state.playback.updatedAt = nowMs;
		} else if (action === 'seek') {
			state.playback.playhead = nextPlayhead;
			state.playback.updatedAt = nowMs;
		} else if (action === 'sync') {
			if (state.playback.state !== 'playing') return null;
			state.playback.playhead = nextPlayhead;
			state.playback.updatedAt = nowMs;
		} else {
			return null;
		}

		if (Number.isFinite(payload.playbackRate) && payload.playbackRate > 0) {
			state.playback.playbackRate = payload.playbackRate;
		}
		if (typeof payload.audioLocale === 'string') {
			state.playback.audioLocale = payload.audioLocale;
		}
		if (typeof payload.subtitleLocale === 'string') {
			state.playback.subtitleLocale = payload.subtitleLocale;
		}

		state.lastActivityAt = nowMs;
		return this.getRoomSnapshot(rawRoomCode);
	}

	applyPlayerPreferences(rawRoomCode, payload = {}) {
		const state = this.getRoomState(rawRoomCode);
		if (!state) return null;
		const hasSubtitlePreference = typeof payload.subtitleLocale === 'string';
		const hasQualityPreference = Number.isInteger(payload.qualityHeight) &&
			payload.qualityHeight >= 0 && payload.qualityHeight <= 4320;
		if (!hasSubtitlePreference && !hasQualityPreference) return null;

		const nowMs = this.now();
		state.playback.playhead = computeLivePlayhead(state.playback, nowMs);
		if (hasSubtitlePreference) state.playback.subtitleLocale = payload.subtitleLocale.slice(0, 32);
		if (hasQualityPreference) state.playback.qualityHeight = payload.qualityHeight;
		state.playback.updatedAt = nowMs;
		state.lastActivityAt = nowMs;
		return this.getRoomSnapshot(rawRoomCode);
	}

	applyCatalogUpdate(rawRoomCode, payload = {}) {
		const state = this.getRoomState(rawRoomCode);
		if (!state) return null;

		if (payload.series && typeof payload.series === 'object') {
			const id = typeof payload.series.id === 'string' ? payload.series.id : '';
			const title = typeof payload.series.title === 'string' ? payload.series.title : '';
			state.series = id || title ? { id, title } : null;
		}

		if (typeof payload.seasonId === 'string') state.seasonId = payload.seasonId;
		if (typeof payload.episodeId === 'string' && payload.episodeId !== state.episodeId) {
			if (state.episodeId) {
				state.mediaSnapshot = {
					manifestUrlOrDescriptor: '',
					audioVersions: [],
					subtitleCatalog: [],
					subtitleTracks: [],
					durationSeconds: 0,
					qualityLevels: [],
				};
				state.playback = createPlayback(this.now());
			}
			state.episodeId = payload.episodeId;
		}

		if (Array.isArray(payload.seasonsCache)) {
			state.seasonsCache = payload.seasonsCache;
		}

		if (payload.episodesCache && typeof payload.episodesCache === 'object' && !Array.isArray(payload.episodesCache)) {
			state.episodesCache = payload.episodesCache;
		}

		if (payload.mediaSnapshot && typeof payload.mediaSnapshot === 'object') {
			const mediaSnapshot = {
				manifestUrlOrDescriptor: typeof payload.mediaSnapshot.manifestUrlOrDescriptor === 'string'
					? payload.mediaSnapshot.manifestUrlOrDescriptor
					: state.mediaSnapshot.manifestUrlOrDescriptor,
				audioVersions: Array.isArray(payload.mediaSnapshot.audioVersions)
					? payload.mediaSnapshot.audioVersions.slice(0, 40)
					: state.mediaSnapshot.audioVersions,
				subtitleCatalog: Array.isArray(payload.mediaSnapshot.subtitleCatalog)
					? payload.mediaSnapshot.subtitleCatalog.slice(0, 80)
					: state.mediaSnapshot.subtitleCatalog,
				subtitleTracks: Array.isArray(payload.mediaSnapshot.subtitleTracks)
					? payload.mediaSnapshot.subtitleTracks.slice(0, 80)
					: state.mediaSnapshot.subtitleTracks,
				durationSeconds: Number.isFinite(payload.mediaSnapshot.durationSeconds) &&
					payload.mediaSnapshot.durationSeconds > 0 && payload.mediaSnapshot.durationSeconds <= 86400
					? payload.mediaSnapshot.durationSeconds
					: state.mediaSnapshot.durationSeconds,
				qualityLevels: Array.isArray(payload.mediaSnapshot.qualityLevels) && payload.mediaSnapshot.qualityLevels.length
					? payload.mediaSnapshot.qualityLevels.slice(0, 40).filter((item) =>
						Number.isInteger(item?.width) && item.width > 0 && item.width <= 16384 &&
						Number.isInteger(item?.height) && item.height > 0 && item.height <= 4320 &&
						(!Number.isFinite(item.bandwidth) || item.bandwidth >= 0)
					).map((item) => ({
						width: item.width,
						height: item.height,
						bandwidth: Number.isFinite(item.bandwidth) ? Math.min(item.bandwidth, 1_000_000_000) : 0,
					}))
					: state.mediaSnapshot.qualityLevels,
			};
			state.mediaSnapshot = mediaSnapshot;
		}

		state.lastActivityAt = this.now();
		return this.getRoomSnapshot(rawRoomCode);
	}
}

module.exports = {
	DEFAULT_TTL_MS,
	ROOM_CODE_REGEX,
	sanitizeRoomCode,
	createRoomState,
	computeLivePlayhead,
	RoomStore,
};