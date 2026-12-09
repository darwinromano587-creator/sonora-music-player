import { store } from '../storage/stateStore.js';
import { getValidSpotifyToken, isSpotifyConnected } from '../services/spotifyAuth.js';
import { startPlaybackOnDevice } from '../services/spotifyApi.js';

let sdkLoadPromise = null;

function loadSpotifySdk() {
  if (window.Spotify && typeof window.Spotify.Player === 'function') {
    return Promise.resolve(window.Spotify);
  }
  if (sdkLoadPromise) return sdkLoadPromise;

  sdkLoadPromise = new Promise((resolve, reject) => {
    const prevReady = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve(window.Spotify);
    };

    const existing = document.querySelector('script[src="https://sdk.scdn.co/spotify-player.js"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => {
        sdkLoadPromise = null;
        reject(new Error('No se pudo cargar Spotify Web Playback SDK.'));
      };
      document.head.appendChild(script);
    }

    setTimeout(() => {
      if (!window.Spotify) {
        sdkLoadPromise = null;
        reject(new Error('Tiempo agotado cargando Spotify Web Playback SDK.'));
      }
    }, 12000);
  });

  return sdkLoadPromise;
}

export class SpotifyAdapter {
  constructor() {
    this.player = null;
    this.deviceId = null;
    this.initPromise = null;
    this.track = null;
    this.mode = 'sdk'; // 'sdk' | 'embed'
    this.embedActive = false;
    this.sdkUnsupportedForToken = null;
    this.volume = 0.8;
    this.playing = false;
    this.positionMs = 0;
    this.durationMs = 0;
    this.lastSyncAt = 0;
    this.endedEmittedForTrack = false;
    this.pollId = null;
    this.onProgress = null;
    this.onEnded = null;
    this.onStateChange = null;
    this.onError = null;
    this.onEmbedMode = null;
  }

  isEmbedActive() {
    return this.embedActive;
  }

  _shouldUseSdk(track) {
    const type = track?.spotifyType || 'track';
    if (type !== 'track') return false;
    if (!isSpotifyConnected()) return false;
    const { spotifyAccessToken, spotifyProfile } = store.getState().credentials;
    if (this.sdkUnsupportedForToken && this.sdkUnsupportedForToken === spotifyAccessToken) {
      return false;
    }
    if (spotifyProfile?.product === 'free') {
      return false;
    }
    return true;
  }

  _mountEmbed(track) {
    const slot = document.getElementById('spotify-embed-slot');
    if (!slot) {
      throw new Error('Contenedor del reproductor oficial de Spotify no encontrado.');
    }

    const type = ['track', 'album', 'playlist'].includes(track.spotifyType)
      ? track.spotifyType
      : 'track';
    const rawId = track.spotifyId || String(track.spotifyUri || '').split(':').pop();
    if (!rawId) {
      throw new Error('No se encontró un ID válido de Spotify.');
    }

    const iframe = document.createElement('iframe');
    iframe.src = `https://open.spotify.com/embed/${type}/${encodeURIComponent(rawId)}?utm_source=generator&theme=0`;
    iframe.width = '100%';
    iframe.height = '352';
    iframe.frameBorder = '0';
    iframe.allowFullscreen = true;
    iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    iframe.loading = 'lazy';
    iframe.title = `Reproductor oficial de Spotify: ${track.title || type}`;

    slot.innerHTML = '';
    slot.appendChild(iframe);

    this.mode = 'embed';
    this.embedActive = true;
    this.playing = false;
    this.onEmbedMode?.(true, track);
    this.onStateChange?.(false);
  }

  _clearEmbed() {
    const slot = document.getElementById('spotify-embed-slot');
    if (slot) {
      slot.innerHTML = '';
    }
    if (this.embedActive) {
      this.embedActive = false;
      this.onEmbedMode?.(false, null);
    }
  }

  async _ensurePlayer() {
    if (this.player && this.deviceId) return this.deviceId;
    if (this.initPromise) return this.initPromise;

    const token = await getValidSpotifyToken();
    if (!token) {
      throw new Error('No hay sesión de Spotify.');
    }

    this.initPromise = (async () => {
      const Spotify = await loadSpotifySdk();
      return await new Promise((resolve, reject) => {
        const player = new Spotify.Player({
          name: 'Sonora Web Player',
          getOAuthToken: async (cb) => {
            const fresh = await getValidSpotifyToken();
            if (fresh) cb(fresh);
          },
          volume: this.volume,
        });

        player.addListener('ready', ({ device_id }) => {
          this.player = player;
          this.deviceId = device_id;
          resolve(device_id);
        });

        player.addListener('not_ready', () => {
          this.deviceId = null;
        });

        player.addListener('initialization_error', ({ message }) => {
          reject(new Error(`Spotify SDK error de inicio: ${message}`));
        });

        player.addListener('authentication_error', ({ message }) => {
          reject(new Error(`Sesión de Spotify expirada o inválida: ${message}`));
        });

        player.addListener('account_error', () => {
          reject(new Error('SPOTIFY_PREMIUM_REQUIRED'));
        });

        player.addListener('playback_error', ({ message }) => {
          this.onError?.(`Error de reproducción en Spotify: ${message}`);
        });

        player.addListener('player_state_changed', (state) => {
          if (!state || this.mode !== 'sdk') return;
          const prevPlaying = this.playing;
          this.playing = !state.paused;
          this.positionMs = state.position || 0;
          this.durationMs = state.duration || (this.track?.duration || 0) * 1000;
          this.lastSyncAt = Date.now();

          if (this.playing) {
            this.endedEmittedForTrack = false;
            this._startPolling();
          } else {
            this._stopPolling();
            if (prevPlaying && state.position === 0 && state.track_window?.previous_tracks?.length) {
              if (!this.endedEmittedForTrack) {
                this.endedEmittedForTrack = true;
                this.onEnded?.();
              }
            }
          }

          this.onStateChange?.(this.playing);
          this.onProgress?.(this.getCurrentTime(), this.getDuration());
        });

        player.connect().then((ok) => {
          if (!ok) {
            reject(new Error('No se pudo conectar el reproductor web de Spotify.'));
          }
        });
      });
    })();

    try {
      return await this.initPromise;
    } catch (err) {
      this.initPromise = null;
      throw err;
    }
  }

  _startPolling() {
    clearInterval(this.pollId);
    this.pollId = setInterval(() => {
      this.onProgress?.(this.getCurrentTime(), this.getDuration());
    }, 500);
  }

  _stopPolling() {
    clearInterval(this.pollId);
    this.pollId = null;
  }

  async load(track) {
    if (!track?.spotifyUri && !track?.spotifyId) {
      throw new Error('Pista de Spotify sin identificador válido.');
    }
    this.track = track;
    this.positionMs = 0;
    this.durationMs = (track.duration || 180) * 1000;
    this.endedEmittedForTrack = false;

    if (this._shouldUseSdk(track)) {
      try {
        this._clearEmbed();
        this.mode = 'sdk';
        const deviceId = await this._ensurePlayer();
        await startPlaybackOnDevice(deviceId, track.spotifyUri);
        this.playing = true;
        this.lastSyncAt = Date.now();
        this._startPolling();
        this.onStateChange?.(true);
        return;
      } catch (err) {
        if (err?.message === 'SPOTIFY_PREMIUM_REQUIRED' || String(err?.message).toLowerCase().includes('premium')) {
          this.sdkUnsupportedForToken = store.getState().credentials.spotifyAccessToken || '__free__';
          this._mountEmbed(track);
          return;
        }
        // Fallback smoothly to official Spotify Free Embed if SDK cannot connect
        this._mountEmbed(track);
        return;
      }
    }

    this._mountEmbed(track);
  }

  async play() {
    if (this.mode === 'embed') {
      return;
    }
    if (this.player) {
      await this.player.resume();
    }
  }

  pause() {
    if (this.mode === 'embed') {
      return;
    }
    if (this.player) {
      this.player.pause();
    }
    this._stopPolling();
  }

  seek(seconds) {
    if (this.mode === 'embed') return;
    if (this.player) {
      const ms = Math.max(0, Math.round((Number(seconds) || 0) * 1000));
      this.positionMs = ms;
      this.lastSyncAt = Date.now();
      this.player.seek(ms);
    }
  }

  setVolume(val01) {
    this.volume = Math.max(0, Math.min(1, Number(val01) || 0));
    if (this.player) {
      this.player.setVolume(this.volume);
    }
  }

  stop(emitState = true) {
    this._stopPolling();
    this.playing = false;
    this._clearEmbed();
    if (this.player) {
      try {
        this.player.pause();
      } catch {
        // Ignore if not connected
      }
    }
    if (emitState) {
      this.onStateChange?.(false);
    }
  }

  getCurrentTime() {
    if (this.mode === 'embed') return 0;
    if (!this.playing) return this.positionMs / 1000;
    const delta = Date.now() - this.lastSyncAt;
    return Math.min(this.getDuration(), (this.positionMs + delta) / 1000);
  }

  getDuration() {
    if (this.mode === 'embed') return this.track?.duration || 0;
    return this.durationMs > 0 ? this.durationMs / 1000 : this.track?.duration || 0;
  }
}
