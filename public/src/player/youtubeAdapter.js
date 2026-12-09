let ytApiPromise = null;

function loadYouTubeIframeApi() {
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT);
    };

    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        ytApiPromise = null;
        reject(new Error('No se pudo cargar la API oficial de YouTube IFrame Player.'));
      };
      document.head.appendChild(script);
    }

    setTimeout(() => {
      if (!window.YT || typeof window.YT.Player !== 'function') {
        ytApiPromise = null;
        reject(new Error('Tiempo agotado cargando el reproductor oficial de YouTube.'));
      }
    }, 12000);
  });

  return ytApiPromise;
}

export class YouTubeAdapter {
  constructor() {
    this.player = null;
    this.readyPromise = null;
    this.track = null;
    this.volume = 80;
    this.pollId = null;
    this.onProgress = null;
    this.onEnded = null;
    this.onStateChange = null;
    this.onError = null;
  }

  async _ensurePlayer(initialVideoId) {
    if (this.player) return this.player;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = (async () => {
      const YT = await loadYouTubeIframeApi();
      return await new Promise((resolve, reject) => {
        const slot = document.getElementById('yt-player-slot');
        if (!slot) {
          reject(new Error('Contenedor del reproductor de YouTube no encontrado.'));
          return;
        }

        const player = new YT.Player('yt-player-slot', {
          width: '100%',
          height: '100%',
          videoId: initialVideoId,
          playerVars: {
            autoplay: 1,
            controls: 1,
            modestbranding: 1,
            rel: 0,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              player.setVolume(this.volume);
              this.player = player;
              resolve(player);
            },
            onStateChange: (event) => {
              const state = event.data;
              if (state === YT.PlayerState.PLAYING) {
                this._startPolling();
                this.onStateChange?.(true);
              } else if (state === YT.PlayerState.PAUSED) {
                this._stopPolling();
                this.onStateChange?.(false);
              } else if (state === YT.PlayerState.ENDED) {
                this._stopPolling();
                this.onStateChange?.(false);
                this.onEnded?.();
              }
            },
            onError: (event) => {
              this._stopPolling();
              this.onStateChange?.(false);
              const code = event.data;
              if (code === 101 || code === 150) {
                this.onError?.('El propietario de este video de YouTube desactivó la reproducción embebida.');
              } else if (code === 100) {
                this.onError?.('Video de YouTube no encontrado o privado.');
              } else {
                this.onError?.(`Error de reproducción en YouTube (código ${code}).`);
              }
            },
          },
        });
      });
    })();

    try {
      return await this.readyPromise;
    } catch (err) {
      this.readyPromise = null;
      throw err;
    }
  }

  _startPolling() {
    clearInterval(this.pollId);
    this.pollId = setInterval(() => {
      this.onProgress?.(this.getCurrentTime(), this.getDuration());
    }, 400);
  }

  _stopPolling() {
    clearInterval(this.pollId);
    this.pollId = null;
  }

  async load(track) {
    if (!track?.youtubeId) {
      throw new Error('Pista de YouTube sin ID de video.');
    }
    this.track = track;
    const hadPlayer = Boolean(this.player);
    const player = await this._ensurePlayer(track.youtubeId);
    player.setVolume(this.volume);
    if (hadPlayer) {
      player.loadVideoById(track.youtubeId);
    }
    this._startPolling();
  }

  async play() {
    if (this.player && typeof this.player.playVideo === 'function') {
      this.player.playVideo();
      this._startPolling();
    }
  }

  pause() {
    if (this.player && typeof this.player.pauseVideo === 'function') {
      this.player.pauseVideo();
      this._stopPolling();
    }
  }

  seek(seconds) {
    if (this.player && typeof this.player.seekTo === 'function') {
      this.player.seekTo(Math.max(0, Number(seconds) || 0), true);
      this.onProgress?.(seconds, this.getDuration());
    }
  }

  setVolume(val01) {
    this.volume = Math.round(Math.max(0, Math.min(1, Number(val01) || 0)) * 100);
    if (this.player && typeof this.player.setVolume === 'function') {
      this.player.setVolume(this.volume);
    }
  }

  stop(emitState = true) {
    this._stopPolling();
    if (this.player && typeof this.player.stopVideo === 'function') {
      try {
        this.player.stopVideo();
      } catch {
        // Ignore if iframe is transitioning
      }
    }
    if (emitState) {
      this.onStateChange?.(false);
    }
  }

  getCurrentTime() {
    if (this.player && typeof this.player.getCurrentTime === 'function') {
      return Number(this.player.getCurrentTime()) || 0;
    }
    return 0;
  }

  getDuration() {
    if (this.player && typeof this.player.getDuration === 'function') {
      const d = Number(this.player.getDuration());
      if (d > 0) return d;
    }
    return this.track?.duration || 0;
  }
}
