import { store } from '../storage/stateStore.js';

const BAND_CONFIG = [
  { freq: 60, type: 'lowshelf', label: '60Hz' },
  { freq: 230, type: 'peaking', q: 1.1, label: '230Hz' },
  { freq: 910, type: 'peaking', q: 1.1, label: '910Hz' },
  { freq: 3600, type: 'peaking', q: 1.1, label: '3.6kHz' },
  { freq: 14000, type: 'highshelf', label: '14kHz' },
];

class AudioGraph {
  constructor() {
    this.ctx = null;
    this.inputNode = null;
    this.filters = [];
    this.analyser = null;
    this.masterGain = null;
    this.freqData = null;
    this.volume = 0.8;
    this.eqEnabled = store.getState().eq.enabled;
    this.eqGains = [...store.getState().eq.gains];
  }

  init() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const input = ctx.createGain();
    input.gain.value = 1;

    let prev = input;
    const filters = BAND_CONFIG.map((cfg, idx) => {
      const biquad = ctx.createBiquadFilter();
      biquad.type = cfg.type;
      biquad.frequency.value = cfg.freq;
      if (cfg.q) biquad.Q.value = cfg.q;
      biquad.gain.value = this.eqEnabled ? (this.eqGains[idx] || 0) : 0;
      prev.connect(biquad);
      prev = biquad;
      return biquad;
    });

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.volume;

    prev.connect(analyser);
    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.inputNode = input;
    this.filters = filters;
    this.analyser = analyser;
    this.masterGain = masterGain;
    this.freqData = new Uint8Array(analyser.frequencyBinCount);
    return ctx;
  }

  async ensureResumed() {
    const ctx = this.init();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }

  getContext() {
    return this.init();
  }

  getInputNode() {
    this.init();
    return this.inputNode;
  }

  getAnalyser() {
    return this.analyser;
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, Number(val) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setEqEnabled(enabled) {
    this.eqEnabled = Boolean(enabled);
    this._applyFilterGains();
  }

  setEqBands(gains) {
    this.eqGains = gains.slice(0, 5).map((g) => Math.max(-12, Math.min(12, Number(g) || 0)));
    this._applyFilterGains();
  }

  _applyFilterGains() {
    if (!this.ctx || !this.filters.length) return;
    const now = this.ctx.currentTime;
    this.filters.forEach((filter, i) => {
      const target = this.eqEnabled ? (this.eqGains[i] || 0) : 0;
      filter.gain.setTargetAtTime(target, now, 0.025);
    });
  }

  getFrequencyData() {
    if (!this.analyser || !this.freqData) {
      return null;
    }
    this.analyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }
}

export const EQ_BANDS = BAND_CONFIG;
export const audioGraph = new AudioGraph();
