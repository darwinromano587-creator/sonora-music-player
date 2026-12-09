import { audioGraph } from './audioGraph.js';

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function createNoiseBuffer(ctx) {
  const length = ctx.sampleRate * 0.25;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export class SynthAdapter {
  constructor() {
    this.track = null;
    this.playing = false;
    this.offsetSeconds = 0;
    this.startCtxTime = 0;
    this.nextStepTime = 0;
    this.currentStep = 0;
    this.timerId = null;
    this.noiseBuffer = null;
    this.activeVoices = new Set();
    this.onProgress = null;
    this.onEnded = null;
    this.onStateChange = null;
  }

  async load(track) {
    this.stop(false);
    this.track = track;
    this.offsetSeconds = 0;
    this.currentStep = 0;
  }

  async play() {
    if (!this.track) return;
    const ctx = await audioGraph.ensureResumed();
    if (!ctx) return;

    if (!this.noiseBuffer) {
      this.noiseBuffer = createNoiseBuffer(ctx);
    }

    if (this.offsetSeconds >= this.getDuration()) {
      this.offsetSeconds = 0;
    }

    const stepSec = this._stepDuration();
    this.currentStep = Math.floor(this.offsetSeconds / stepSec);
    this.startCtxTime = ctx.currentTime;
    this.nextStepTime = ctx.currentTime + 0.04;
    this.playing = true;
    this.onStateChange?.(true);

    clearInterval(this.timerId);
    this.timerId = setInterval(() => this._tick(), 55);
  }

  pause() {
    if (!this.playing) return;
    const ctx = audioGraph.getContext();
    if (ctx) {
      this.offsetSeconds = Math.min(
        this.getDuration(),
        this.offsetSeconds + (ctx.currentTime - this.startCtxTime)
      );
    }
    this.playing = false;
    clearInterval(this.timerId);
    this.timerId = null;
    this._silenceVoices();
    this.onStateChange?.(false);
  }

  seek(seconds) {
    const dur = this.getDuration();
    const clamped = Math.max(0, Math.min(dur, Number(seconds) || 0));
    const wasPlaying = this.playing;
    if (wasPlaying) {
      clearInterval(this.timerId);
      this.timerId = null;
      this._silenceVoices();
    }
    this.offsetSeconds = clamped;
    const stepSec = this._stepDuration();
    this.currentStep = Math.floor(clamped / stepSec);

    if (wasPlaying) {
      const ctx = audioGraph.getContext();
      if (ctx) {
        this.startCtxTime = ctx.currentTime;
        this.nextStepTime = ctx.currentTime + 0.04;
        this.timerId = setInterval(() => this._tick(), 55);
      }
    }
    this.onProgress?.(clamped, dur);
  }

  stop(emitState = true) {
    this.playing = false;
    clearInterval(this.timerId);
    this.timerId = null;
    this._silenceVoices();
    this.offsetSeconds = 0;
    this.currentStep = 0;
    if (emitState) {
      this.onStateChange?.(false);
    }
  }

  getCurrentTime() {
    if (!this.track) return 0;
    if (!this.playing) return this.offsetSeconds;
    const ctx = audioGraph.getContext();
    if (!ctx) return this.offsetSeconds;
    return Math.min(
      this.getDuration(),
      this.offsetSeconds + Math.max(0, ctx.currentTime - this.startCtxTime)
    );
  }

  getDuration() {
    return this.track?.duration || 168;
  }

  _stepDuration() {
    const bpm = this.track?.bpm || 78;
    // 16th/8th step = half-beat (8th note)
    return 60 / bpm / 2;
  }

  _tick() {
    if (!this.playing || !this.track) return;
    const ctx = audioGraph.getContext();
    if (!ctx) return;

    const elapsed = this.getCurrentTime();
    const dur = this.getDuration();
    this.onProgress?.(elapsed, dur);

    if (elapsed >= dur) {
      this.stop(true);
      this.onEnded?.();
      return;
    }

    const stepSec = this._stepDuration();
    const lookahead = ctx.currentTime + 0.18;
    while (this.nextStepTime < lookahead) {
      this._scheduleStep(this.currentStep, this.nextStepTime, stepSec, ctx);
      this.nextStepTime += stepSec;
      this.currentStep += 1;
    }
  }

  _scheduleStep(step, when, stepSec, ctx) {
    const input = audioGraph.getInputNode();
    if (!input || !this.track) return;

    const preset = this.track.preset || 'rhodes-lofi';
    const barSteps = 16;
    const stepInBar = step % barSteps;
    const barIdx = Math.floor(step / barSteps);
    const chords = this.track.chords || [[53, 57, 60, 64]];
    const chord = chords[barIdx % chords.length];
    const bassNotes = this.track.bass || [41];
    const bassMidi = bassNotes[barIdx % bassNotes.length];

    // Chord hit at start of bar (and softer syncopated re-voicing at step 8 for groove presets)
    if (stepInBar === 0) {
      const chordDur = preset === 'nordic-drone' ? stepSec * 15.5 : stepSec * 13.5;
      chord.forEach((midi, idx) => {
        this._triggerPadVoice(ctx, input, midiToFreq(midi), when + idx * 0.018, chordDur, preset);
      });
      this._triggerBassVoice(ctx, input, midiToFreq(bassMidi), when, stepSec * 7.5);
    } else if (stepInBar === 8 && (preset === 'rhodes-lofi' || preset === 'analog-groove' || preset === 'dub-chill')) {
      chord.slice(1).forEach((midi, idx) => {
        this._triggerPadVoice(ctx, input, midiToFreq(midi), when + idx * 0.012, stepSec * 6.5, preset, 0.55);
      });
      this._triggerBassVoice(ctx, input, midiToFreq(bassMidi), when, stepSec * 5.5, 0.78);
    }

    // Gentle arpeggio shimmer on coastal-arp / analog-groove
    if (preset === 'coastal-arp' && stepInBar % 2 === 0) {
      const arpNote = chord[(stepInBar / 2) % chord.length] + 12;
      this._triggerMelodyVoice(ctx, input, midiToFreq(arpNote), when, stepSec * 1.6, 0.055);
    }

    // Melody motifs
    const melody = this.track.melody || [];
    for (const ev of melody) {
      if (Math.round(ev.step) === stepInBar) {
        // Subtle octave shift every 4 bars to keep arrangement alive
        const octaveOffset = barIdx % 8 === 7 ? 12 : 0;
        this._triggerMelodyVoice(
          ctx,
          input,
          midiToFreq(ev.note + octaveOffset),
          when,
          stepSec * (ev.len || 1.5),
          preset === 'nordic-drone' ? 0.075 : 0.095
        );
      }
    }

    // Soft analog brush percussion (skip on nordic-drone for pure ambient serenity)
    if (preset !== 'nordic-drone') {
      if (stepInBar === 0 || stepInBar === 10) {
        this._triggerSoftKick(ctx, input, when);
      }
      if (stepInBar === 4 || stepInBar === 12) {
        this._triggerBrushSnare(ctx, input, when, 0.038);
      }
      if (stepInBar % 2 === 1) {
        this._triggerBrushHat(ctx, input, when, 0.016);
      }
    }
  }

  _trackVoice(node) {
    this.activeVoices.add(node);
    node.onended = () => {
      this.activeVoices.delete(node);
    };
  }

  _silenceVoices() {
    for (const node of this.activeVoices) {
      try {
        node.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeVoices.clear();
  }

  _triggerPadVoice(ctx, dest, freq, when, dur, preset, ampScale = 1) {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = preset === 'analog-groove' ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, when);
    osc2.frequency.setValueAtTime(freq * 1.003, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(preset === 'rhodes-lofi' ? 1150 : 1450, when);
    filter.frequency.exponentialRampToValueAtTime(620, when + dur);

    const peak = 0.055 * ampScale;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.06);
    gain.gain.exponentialRampToValueAtTime(peak * 0.48, when + dur * 0.55);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this._trackVoice(osc1);
    this._trackVoice(osc2);
    osc1.start(when);
    osc2.start(when);
    osc1.stop(when + dur + 0.04);
    osc2.stop(when + dur + 0.04);
  }

  _triggerBassVoice(ctx, dest, freq, when, dur, ampScale = 1) {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(320, when);

    const peak = 0.14 * ampScale;
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);

    this._trackVoice(osc);
    osc.start(when);
    osc.stop(when + dur + 0.04);
  }

  _triggerMelodyVoice(ctx, dest, freq, when, dur, peak = 0.09) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.18);

    osc.connect(gain);
    gain.connect(dest);

    this._trackVoice(osc);
    osc.start(when);
    osc.stop(when + dur + 0.22);
  }

  _triggerSoftKick(ctx, dest, when) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(108, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.14);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(0.18, when + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);

    osc.connect(gain);
    gain.connect(dest);
    this._trackVoice(osc);
    osc.start(when);
    osc.stop(when + 0.25);
  }

  _triggerBrushSnare(ctx, dest, when, peak = 0.038) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, when);
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.13);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    this._trackVoice(src);
    src.start(when);
    src.stop(when + 0.15);
  }

  _triggerBrushHat(ctx, dest, when, peak = 0.016) {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, when);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(peak, when + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    this._trackVoice(src);
    src.start(when);
    src.stop(when + 0.06);
  }
}
