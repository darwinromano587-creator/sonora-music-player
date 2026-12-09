import { getValidSpotifyToken } from '../services/spotifyAuth.js';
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
  }

  async _ensurePlayer() {
    if (this.player && this.deviceId) return this.deviceId;
    if (this.initPromise) return this.initPromise;

    const token = await getValidSpotifyToken();
    if (!token) {
      throw new Error('Conecta tu cuenta de Spotify en "Conectar Servicios" para reproducir pistas de Spotify.');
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
          this.onError?.(`Sesión de Spotify expirada o inválida: ${message}`);
          reject(new Error(message));
        });

        player.addListener('account_error', () => {
          const msg = 'La reproducción completa con el SDK oficial de Spotify requiere una cuenta Spotify Premium.';
          this.onError?.(msg);
          reject(new Error(msg));
        });

        player.addListener('playback_error', ({ message }) => {
          this.onError?.(`Error de reproducción en Spotify: ${message}`);
        });

        player.addListener('player_state_changed', (state) => {
          if (!state) return;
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
    if (!track?.spotifyUri) {
      throw new Error('Pista de Spotify sin URI válido.');
    }
    this.track = track;
    this.positionMs = 0;
    this.durationMs = (track.duration || 180) * 1000;
    this.endedEmittedForTrack = false;

    const deviceId = await this._ensurePlayer();
    await startPlaybackOnDevice(deviceId, track.spotifyUri);
    this.playing = true;
    this.lastSyncAt = Date.now();
    this._startPolling();
    this.onStateChange?.(true);
  }

  async play() {
    if (this.player) {
      await this.player.resume();
    }
  }

  pause() {
    if (this.player) {
      this.player.pause();
    }
    this._stopPolling();
  }

  seek(seconds) {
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
    if (!this.playing) return this.positionMs / 1000;
    const delta = Date.now() - this.lastSyncAt;
    return Math.min(this.getDuration(), (this.positionMs + delta) / 1000);
  }

  getDuration() {
    return this.durationMs > 0 ? this.durationMs / 1000 : this.track?.duration || 0;
  }
}
