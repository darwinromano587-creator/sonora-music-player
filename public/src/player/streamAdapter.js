export class StreamAdapter {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'none';
    this.track = null;
    this.volume = 0.8;
    this.onProgress = null;
    this.onEnded = null;
    this.onStateChange = null;
    this.onError = null;

    this.audio.addEventListener('timeupdate', () => {
      this.onProgress?.(this.getCurrentTime(), this.getDuration());
    });
    this.audio.addEventListener('loadedmetadata', () => {
      this.onProgress?.(this.getCurrentTime(), this.getDuration());
    });
    this.audio.addEventListener('play', () => {
      this.onStateChange?.(true);
    });
    this.audio.addEventListener('pause', () => {
      this.onStateChange?.(false);
    });
    this.audio.addEventListener('ended', () => {
      this.onStateChange?.(false);
      this.onEnded?.();
    });
    this.audio.addEventListener('error', () => {
      this.onStateChange?.(false);
      this.onError?.('No se pudo cargar este flujo de audio remoto. Intenta con otra pista o emisora.');
    });
  }

  async load(track) {
    this.stop(false);
    if (!track?.streamUrl) {
      throw new Error('La pista remota no tiene URL de audio válida.');
    }
    this.track = track;
    this.audio.volume = this.volume;
    this.audio.src = track.streamUrl;
    this.audio.load();
  }

  async play() {
    this.audio.volume = this.volume;
    await this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  seek(seconds) {
    if (this.track?.isLive) return;
    const dur = this.getDuration();
    if (dur > 0) {
      this.audio.currentTime = Math.max(0, Math.min(dur, Number(seconds) || 0));
    }
  }

  setVolume(val01) {
    this.volume = Math.max(0, Math.min(1, Number(val01) || 0));
    this.audio.volume = this.volume;
  }

  stop(emitState = true) {
    this.audio.pause();
    try {
      this.audio.currentTime = 0;
    } catch {
      // Ignore before metadata loads
    }
    this.audio.removeAttribute('src');
    this.audio.load();
    if (emitState) {
      this.onStateChange?.(false);
    }
  }

  getCurrentTime() {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  getDuration() {
    if (this.track?.isLive) return 0;
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    return this.track?.duration || 0;
  }
}
