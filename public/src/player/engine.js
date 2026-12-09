import { store } from '../storage/stateStore.js';
import { audioGraph } from './audioGraph.js';
import { SynthAdapter } from './synthAdapter.js';
import { LocalAdapter } from './localAdapter.js';
import { StreamAdapter } from './streamAdapter.js';
import { YouTubeAdapter } from './youtubeAdapter.js';
import { SpotifyAdapter } from './spotifyAdapter.js';

class PlayerEngine {
  constructor() {
    this.adapters = {
      studio: new SynthAdapter(),
      local: new LocalAdapter(),
      audius: new StreamAdapter(),
      radio: new StreamAdapter(),
      youtube: new YouTubeAdapter(),
      spotify: new SpotifyAdapter(),
    };

    this.activeSource = null;
    this.currentTrack = null;
    this.spotifyEmbedActive = false;
    this.queue = [...store.getState().tracks];
    this.queueIndex = 0;
    this.isPlaying = false;
    this.isLoading = false;
    this.currentTime = 0;
    this.duration = 0;
    this.shuffle = false;
    this.repeat = 'off'; // 'off' | 'all' | 'one'
    this.volume = 0.8;
    this.muted = false;
    this.sleepRemainingSec = 0;
    this.sleepIntervalId = null;

    this.listeners = new Set();

    Object.entries(this.adapters).forEach(([source, adapter]) => {
      adapter.onProgress = (time, dur) => {
        if (this.activeSource !== source) return;
        this.currentTime = time;
        if (dur > 0) this.duration = dur;
        this._emit('progress');
      };
      adapter.onStateChange = (playing) => {
        if (this.activeSource !== source) return;
        this.isPlaying = playing;
        this._updateMediaSessionPlayback();
        this._emit('state');
      };
      adapter.onEnded = () => {
        if (this.activeSource !== source) return;
        this._handleTrackEnded();
      };
      adapter.onError = (message) => {
        if (this.activeSource !== source) return;
        this.isLoading = false;
        this.isPlaying = false;
        this._emit('error', { message, source });
        this._emit('state');
      };
    });

    this.adapters.spotify.onEmbedMode = (active, track) => {
      this.spotifyEmbedActive = Boolean(active);
      this._emit('embedMode', { active: this.spotifyEmbedActive, track });
    };

    this._syncAudioVolume();
    this._setupMediaSessionHandlers();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  _emit(type = 'state', detail = {}) {
    for (const fn of this.listeners) {
      try {
        fn(this, type, detail);
      } catch (err) {
        console.error('Error en suscriptor del reproductor:', err);
      }
    }
  }

  _getAdapter(source) {
    return this.adapters[source] || this.adapters.local;
  }

  _stopActiveAdapter() {
    if (this.activeSource) {
      this._getAdapter(this.activeSource).stop(false);
    }
    this.spotifyEmbedActive = false;
    this.isPlaying = false;
  }

  _syncAudioVolume() {
    const effective = this.muted ? 0 : this.volume;
    audioGraph.setVolume(effective);
    this.adapters.audius.setVolume(effective);
    this.adapters.radio.setVolume(effective);
    this.adapters.youtube.setVolume(effective);
    this.adapters.spotify.setVolume(effective);
  }

  setQueueAndPlay(tracks, startIndex = 0) {
    const list = (Array.isArray(tracks) ? tracks : [tracks]).filter(Boolean);
    if (!list.length) return;
    this.queue = [...list];
    this.queueIndex = Math.max(0, Math.min(list.length - 1, startIndex));
    this.playTrack(this.queue[this.queueIndex]);
  }

  addToQueue(track) {
    if (!track) return;
    const existsAt = this.queue.findIndex((t) => t.id === track.id);
    if (existsAt === -1) {
      this.queue = [...this.queue, track];
    }
    this._emit('queue');
  }

  removeFromQueue(index) {
    if (index < 0 || index >= this.queue.length) return;
    const removingCurrent = index === this.queueIndex;
    this.queue = this.queue.filter((_, idx) => idx !== index);
    if (!this.queue.length) {
      this._stopActiveAdapter();
      this.currentTrack = null;
      this.queueIndex = 0;
      this.currentTime = 0;
      this.duration = 0;
      this._emit('state');
      return;
    }
    if (index < this.queueIndex) {
      this.queueIndex -= 1;
    } else if (removingCurrent) {
      this.queueIndex = Math.min(this.queueIndex, this.queue.length - 1);
      this.playTrack(this.queue[this.queueIndex]);
      return;
    }
    this._emit('queue');
  }

  moveQueueItem(fromIndex, toIndex) {
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.queue.length ||
      toIndex >= this.queue.length ||
      fromIndex === toIndex
    ) {
      return;
    }
    const next = [...this.queue];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    if (this.currentTrack) {
      const idx = next.findIndex((t) => t.id === this.currentTrack.id);
      if (idx !== -1) this.queueIndex = idx;
    }
    this.queue = next;
    this._emit('queue');
  }

  clearQueueExceptCurrent() {
    if (this.currentTrack) {
      this.queue = [this.currentTrack];
      this.queueIndex = 0;
    } else {
      this.queue = [];
      this.queueIndex = 0;
    }
    this._emit('queue');
  }

  async playTrack(track) {
    if (!track) return;

    // Ensure track exists in queue
    const idx = this.queue.findIndex((t) => t.id === track.id);
    if (idx === -1) {
      this.queue = [...this.queue, track];
      this.queueIndex = this.queue.length - 1;
    } else {
      this.queueIndex = idx;
    }

    this._stopActiveAdapter();

    const source = track.source || 'local';
    this.activeSource = source;
    this.currentTrack = track;
    this.currentTime = 0;
    this.duration = track.duration || 0;
    this.isLoading = true;
    this._emit('trackChange', { track });

    const adapter = this._getAdapter(source);
    try {
      await adapter.load(track);
      this._syncAudioVolume();
      const isEmbed = source === 'spotify' && adapter.isEmbedActive?.();
      if (!isEmbed) {
        await adapter.play();
      }
      this.isLoading = false;
      this.isPlaying = !isEmbed;
      store.recordHistory(track.id);
      this._updateMediaSessionMetadata(track);
      this._emit('state');
    } catch (err) {
      this.isLoading = false;
      this.isPlaying = false;
      this._emit('error', {
        message: err instanceof Error ? err.message : 'No se pudo iniciar la reproducción.',
        source,
      });
      this._emit('state');
    }
  }

  async togglePlay() {
    if (!this.currentTrack) {
      const first = this.queue[0] || store.getState().tracks[0];
      if (first) {
        await this.playTrack(first);
      }
      return;
    }

    if (this.activeSource === 'spotify' && this.spotifyEmbedActive) {
      this._emit('embedHint');
      return;
    }

    const adapter = this._getAdapter(this.activeSource);
    if (this.isPlaying) {
      adapter.pause();
    } else {
      await adapter.play();
    }
  }

  seek(seconds) {
    if (!this.currentTrack || !this.activeSource) return;
    this._getAdapter(this.activeSource).seek(seconds);
    this.currentTime = Math.max(0, Math.min(this.duration || seconds, seconds));
    this._emit('progress');
  }

  next() {
    if (!this.queue.length) return;
    if (this.shuffle && this.queue.length > 1) {
      let rand = this.queueIndex;
      while (rand === this.queueIndex) {
        rand = Math.floor(Math.random() * this.queue.length);
      }
      this.queueIndex = rand;
      this.playTrack(this.queue[this.queueIndex]);
      return;
    }

    if (this.queueIndex < this.queue.length - 1) {
      this.queueIndex += 1;
      this.playTrack(this.queue[this.queueIndex]);
    } else if (this.repeat === 'all') {
      this.queueIndex = 0;
      this.playTrack(this.queue[0]);
    } else {
      this._stopActiveAdapter();
      this.currentTime = 0;
      this._emit('state');
    }
  }

  prev() {
    if (!this.queue.length) return;
    if (this.currentTime > 3) {
      this.seek(0);
      return;
    }
    if (this.queueIndex > 0) {
      this.queueIndex -= 1;
    } else {
      this.queueIndex = this.queue.length - 1;
    }
    this.playTrack(this.queue[this.queueIndex]);
  }

  _handleTrackEnded() {
    if (this.repeat === 'one' && this.currentTrack) {
      this.playTrack(this.currentTrack);
      return;
    }
    this.next();
  }

  toggleShuffle() {
    this.shuffle = !this.shuffle;
    this._emit('state');
  }

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    const nextIdx = (order.indexOf(this.repeat) + 1) % order.length;
    this.repeat = order[nextIdx];
    this._emit('state');
  }

  setVolume(val01) {
    this.volume = Math.max(0, Math.min(1, Number(val01) || 0));
    if (this.volume > 0 && this.muted) this.muted = false;
    this._syncAudioVolume();
    this._emit('state');
  }

  toggleMute() {
    this.muted = !this.muted;
    this._syncAudioVolume();
    this._emit('state');
  }

  setSleepTimer(minutes) {
    clearInterval(this.sleepIntervalId);
    this.sleepIntervalId = null;
    const mins = Number(minutes) || 0;
    if (mins <= 0) {
      this.sleepRemainingSec = 0;
      this._emit('sleepTimer');
      return;
    }
    this.sleepRemainingSec = mins * 60;
    this._emit('sleepTimer');
    this.sleepIntervalId = setInterval(() => {
      this.sleepRemainingSec -= 1;
      if (this.sleepRemainingSec <= 0) {
        clearInterval(this.sleepIntervalId);
        this.sleepIntervalId = null;
        this.sleepRemainingSec = 0;
        if (this.isPlaying && this.activeSource) {
          this._getAdapter(this.activeSource).pause();
        }
        this._emit('sleepExpired');
      }
      this._emit('sleepTimer');
    }, 1000);
  }

  _setupMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => this.togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => this.prev());
      navigator.mediaSession.setActionHandler('nexttrack', () => this.next());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (details && typeof details.seekTime === 'number') {
          this.seek(details.seekTime);
        }
      });
    } catch {
      // MediaSession handlers may vary by browser
    }
  }

  _updateMediaSessionMetadata(track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || 'Sonora',
        artist: track.artist || 'Sonora',
        album: track.album || 'Sonora',
        artwork: track.cover ? [{ src: track.cover, sizes: '512x512', type: 'image/png' }] : [],
      });
    } catch {
      // Ignore metadata errors
    }
  }

  _updateMediaSessionPlayback() {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = this.isPlaying ? 'playing' : 'paused';
    } catch {
      // Ignore
    }
  }
}

export const engine = new PlayerEngine();
