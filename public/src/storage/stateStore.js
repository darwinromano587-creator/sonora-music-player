import { STUDIO_TRACKS } from '../data/studioTracks.js';
import { deleteAudioFile } from './localDb.js';

const STORAGE_KEY = 'sonora_state_v1';

export const EQ_PRESETS = {
  flat: { label: 'Plano', gains: [0, 0, 0, 0, 0] },
  bass: { label: 'Graves', gains: [6, 3.5, -1, 1, 2] },
  vocal: { label: 'Vocal', gains: [-2, 1.5, 4.5, 3.5, 1] },
  acoustic: { label: 'Acústico', gains: [2.5, 1, 2, 3, 2.5] },
  electronic: { label: 'Electrónica', gains: [5, 2, -1.5, 2.5, 4.5] },
  night: { label: 'Nocturno', gains: [3, 1.5, 0, -2, -3] },
};

const DEFAULT_PLAYLISTS = [
  {
    id: 'pl-sesion-limpia',
    name: 'Sesión Sin Distracciones',
    description: 'Instrumentales cálidos de estudio para trabajar sin interrupciones.',
    trackIds: ['studio-amber-vinyl', 'studio-midnight-keys', 'studio-coastal-tape'],
    createdAt: 1700000000000,
  },
  {
    id: 'pl-enfoque-nocturno',
    name: 'Enfoque Nocturno',
    description: 'Texturas analógicas, dub suave y ambient sereno.',
    trackIds: ['studio-botanical-dub', 'studio-nordic-ambient', 'studio-analog-pulse'],
    createdAt: 1700000001000,
  },
];

function createDefaultState() {
  return {
    tracks: [...STUDIO_TRACKS],
    playlists: structuredClone(DEFAULT_PLAYLISTS),
    favorites: ['studio-amber-vinyl', 'studio-midnight-keys'],
    history: [],
    theme: 'dark',
    credentials: {
      spotifyClientId: '',
      spotifyAccessToken: '',
      spotifyRefreshToken: '',
      spotifyExpiresAt: 0,
      spotifyProfile: null,
      youtubeClientId: '',
      youtubeAccessToken: '',
      youtubeExpiresAt: 0,
      youtubeProfile: null,
      youtubeApiKey: '',
    },
    eq: {
      enabled: true,
      preset: 'flat',
      gains: [0, 0, 0, 0, 0],
    },
  };
}

function loadInitialState() {
  const defaults = createDefaultState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    // Ensure studio tracks are always present and up-to-date
    const userTracks = Array.isArray(parsed.tracks)
      ? parsed.tracks.filter((t) => t && t.source !== 'studio')
      : [];

    return {
      ...defaults,
      ...parsed,
      tracks: [...STUDIO_TRACKS, ...userTracks],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : defaults.playlists,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : defaults.favorites,
      history: Array.isArray(parsed.history) ? parsed.history : [],
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      credentials: {
        ...defaults.credentials,
        ...(parsed.credentials || {}),
      },
      eq: {
        ...defaults.eq,
        ...(parsed.eq || {}),
        gains:
          Array.isArray(parsed.eq?.gains) && parsed.eq.gains.length === 5
            ? parsed.eq.gains.map((n) => Number(n) || 0)
            : defaults.eq.gains,
      },
    };
  } catch {
    return defaults;
  }
}

class StateStore {
  constructor() {
    this.state = loadInitialState();
    this.listeners = new Set();
  }

  getState() {
    return this.state;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  _commit(reason = 'update') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch (err) {
      console.warn('No se pudo persistir el estado en localStorage:', err);
    }
    for (const listener of this.listeners) {
      try {
        listener(this.state, reason);
      } catch (err) {
        console.error('Error en suscriptor de store:', err);
      }
    }
  }

  setTheme(theme) {
    this.state = {
      ...this.state,
      theme: theme === 'light' ? 'light' : 'dark',
    };
    this._commit('theme');
  }

  getTrackById(id) {
    return this.state.tracks.find((t) => t.id === id) || null;
  }

  addTracks(newTracks) {
    const incoming = Array.isArray(newTracks) ? newTracks : [newTracks];
    const map = new Map(this.state.tracks.map((t) => [t.id, t]));
    const added = [];
    for (const item of incoming) {
      if (!item || !item.id) continue;
      const existing = map.get(item.id);
      const merged = existing ? { ...existing, ...item } : item;
      map.set(item.id, merged);
      added.push(merged);
    }
    this.state = {
      ...this.state,
      tracks: Array.from(map.values()),
    };
    this._commit('tracks');
    return added;
  }

  async removeTrack(trackId) {
    const target = this.getTrackById(trackId);
    if (!target || target.source === 'studio') return false;
    if (target.source === 'local' && target.localFileId) {
      try {
        await deleteAudioFile(target.localFileId);
      } catch {
        // Ignore IndexedDB cleanup errors
      }
    }
    this.state = {
      ...this.state,
      tracks: this.state.tracks.filter((t) => t.id !== trackId),
      favorites: this.state.favorites.filter((id) => id !== trackId),
      history: this.state.history.filter((id) => id !== trackId),
      playlists: this.state.playlists.map((pl) => ({
        ...pl,
        trackIds: pl.trackIds.filter((id) => id !== trackId),
      })),
    };
    this._commit('tracks');
    return true;
  }

  toggleFavorite(trackId) {
    const exists = this.state.favorites.includes(trackId);
    const favorites = exists
      ? this.state.favorites.filter((id) => id !== trackId)
      : [trackId, ...this.state.favorites];
    this.state = { ...this.state, favorites };
    this._commit('favorites');
    return !exists;
  }

  isFavorite(trackId) {
    return this.state.favorites.includes(trackId);
  }

  recordHistory(trackId) {
    if (!trackId) return;
    const history = [trackId, ...this.state.history.filter((id) => id !== trackId)].slice(0, 30);
    this.state = { ...this.state, history };
    this._commit('history');
  }

  createPlaylist(name, description = '', initialTrackIds = []) {
    const cleanName = (name || '').trim() || 'Nueva Playlist';
    const id = `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const playlist = {
      id,
      name: cleanName,
      description: description.trim(),
      trackIds: [...new Set(initialTrackIds)],
      createdAt: Date.now(),
    };
    this.state = {
      ...this.state,
      playlists: [...this.state.playlists, playlist],
    };
    this._commit('playlists');
    return playlist;
  }

  renamePlaylist(playlistId, name, description = null) {
    const cleanName = (name || '').trim();
    if (!cleanName) return;
    this.state = {
      ...this.state,
      playlists: this.state.playlists.map((pl) =>
        pl.id === playlistId
          ? {
              ...pl,
              name: cleanName,
              description: description !== null ? description.trim() : pl.description,
            }
          : pl
      ),
    };
    this._commit('playlists');
  }

  deletePlaylist(playlistId) {
    this.state = {
      ...this.state,
      playlists: this.state.playlists.filter((pl) => pl.id !== playlistId),
    };
    this._commit('playlists');
  }

  addTrackToPlaylist(playlistId, trackId) {
    this.state = {
      ...this.state,
      playlists: this.state.playlists.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.trackIds.includes(trackId)) return pl;
        return { ...pl, trackIds: [...pl.trackIds, trackId] };
      }),
    };
    this._commit('playlists');
  }

  removeTrackFromPlaylist(playlistId, trackId) {
    this.state = {
      ...this.state,
      playlists: this.state.playlists.map((pl) =>
        pl.id === playlistId
          ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
          : pl
      ),
    };
    this._commit('playlists');
  }

  updateCredentials(patch) {
    this.state = {
      ...this.state,
      credentials: {
        ...this.state.credentials,
        ...patch,
      },
    };
    this._commit('credentials');
  }

  clearSpotifyAuth() {
    this.updateCredentials({
      spotifyAccessToken: '',
      spotifyRefreshToken: '',
      spotifyExpiresAt: 0,
      spotifyProfile: null,
    });
  }

  clearYouTubeAuth() {
    this.updateCredentials({
      youtubeAccessToken: '',
      youtubeExpiresAt: 0,
      youtubeProfile: null,
    });
  }

  updateEq(patch) {
    this.state = {
      ...this.state,
      eq: {
        ...this.state.eq,
        ...patch,
      },
    };
    this._commit('eq');
  }
}

export const store = new StateStore();
