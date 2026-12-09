import { audioGraph } from './audioGraph.js';
import { getAudioFile } from '../storage/localDb.js';

export class LocalAdapter {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.audio.crossOrigin = 'anonymous';
    this.mediaSourceConnected = false;
    this.currentObjectUrl = null;
    this.track = null;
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
      this.onError?.('No se pudo reproducir este archivo o flujo de audio.');
    });
  }

  _ensureGraphConnection() {
    const ctx = audioGraph.getContext();
    const input = audioGraph.getInputNode();
    if (!ctx || !input || this.mediaSourceConnected) return;
    try {
      const sourceNode = ctx.createMediaElementSource(this.audio);
      sourceNode.connect(input);
      this.mediaSourceConnected = true;
    } catch {
      // Fallback: audio element still plays directly if already connected
    }
  }

  _revokeObjectUrl() {
    if (this.currentObjectUrl) {
      URL.revokeObjectURL(this.currentObjectUrl);
      this.currentObjectUrl = null;
    }
  }

  async load(track) {
    this.stop(false);
    this.track = track;
    this._ensureGraphConnection();

    if (track.localFileId) {
      const record = await getAudioFile(track.localFileId);
      if (!record || !record.blob) {
        throw new Error('Archivo local no encontrado en el almacenamiento del navegador.');
      }
      this._revokeObjectUrl();
      this.currentObjectUrl = URL.createObjectURL(record.blob);
      this.audio.src = this.currentObjectUrl;
    } else if (track.streamUrl) {
      this.audio.src = track.streamUrl;
    } else {
      throw new Error('La pista local no tiene origen de audio válido.');
    }

    this.audio.load();
  }

  async play() {
    await audioGraph.ensureResumed();
    this._ensureGraphConnection();
    await this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  seek(seconds) {
    const dur = this.getDuration();
    if (dur > 0) {
      this.audio.currentTime = Math.max(0, Math.min(dur, Number(seconds) || 0));
    }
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
    this._revokeObjectUrl();
    if (emitState) {
      this.onStateChange?.(false);
    }
  }

  getCurrentTime() {
    return Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
  }

  getDuration() {
    if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
      return this.audio.duration;
    }
    return this.track?.duration || 0;
  }
}
