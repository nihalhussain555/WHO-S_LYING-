import { useSettingsStore } from "../store/useSettingsStore";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.musicGain = null;
    this.musicOscs = [];
    this.isMusicPlaying = false;
  }

  getContext() {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration, type = "sine", gainPeak = 0.25, delay = 0) {
    const { soundEnabled, volume } = useSettingsStore.getState();
    if (!soundEnabled || volume <= 0) return;
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    const effective = Math.max(0.001, gainPeak * volume);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(effective, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  play(cue) {
    switch (cue) {
      case "click":
        this.playTone(540, 0.055, "triangle", 0.14);
        break;
      case "join":
        this.playTone(440, 0.12, "sine", 0.2, 0);
        this.playTone(660, 0.16, "sine", 0.22, 0.08);
        break;
      case "start":
        this.playTone(330, 0.14, "triangle", 0.22, 0);
        this.playTone(440, 0.14, "triangle", 0.22, 0.1);
        this.playTone(660, 0.25, "triangle", 0.26, 0.2);
        break;
      case "reveal":
        this.playTone(220, 0.28, "sine", 0.24, 0);
        this.playTone(329.6, 0.35, "triangle", 0.2, 0.12);
        break;
      case "tick":
        this.playTone(760, 0.045, "square", 0.09);
        break;
      case "voting":
        this.playTone(392, 0.14, "sawtooth", 0.14, 0);
        this.playTone(523.25, 0.24, "triangle", 0.2, 0.12);
        break;
      case "eliminated":
        this.playTone(293.66, 0.22, "sawtooth", 0.22, 0);
        this.playTone(196, 0.38, "sawtooth", 0.24, 0.16);
        break;
      case "victory":
        this.playTone(523.25, 0.14, "triangle", 0.24, 0);
        this.playTone(659.25, 0.14, "triangle", 0.24, 0.11);
        this.playTone(783.99, 0.18, "triangle", 0.26, 0.22);
        this.playTone(1046.5, 0.36, "sine", 0.28, 0.34);
        break;
      case "defeat":
        this.playTone(349.23, 0.22, "triangle", 0.22, 0);
        this.playTone(293.66, 0.22, "triangle", 0.22, 0.18);
        this.playTone(220, 0.42, "sawtooth", 0.18, 0.36);
        break;
    }
  }

  syncAmbientMusic() {
    const { musicEnabled, volume } = useSettingsStore.getState();
    if (!musicEnabled || volume <= 0) {
      this.stopAmbientMusic();
      return;
    }
    if (this.isMusicPlaying) {
      if (this.musicGain && this.ctx) {
        this.musicGain.gain.setTargetAtTime(0.04 * volume, this.ctx.currentTime, 0.2);
      }
      return;
    }

    const ctx = this.getContext();
    if (!ctx) return;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.035 * volume, ctx.currentTime + 1.2);
    gain.connect(ctx.destination);

    const freqs = [110, 164.81, 261.63];
    const oscs = freqs.map((f) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, ctx.currentTime);
      osc.connect(gain);
      osc.start();
      return osc;
    });

    this.musicGain = gain;
    this.musicOscs = oscs;
    this.isMusicPlaying = true;
  }

  stopAmbientMusic() {
    if (!this.isMusicPlaying) return;
    this.musicOscs.forEach((o) => {
      try {
        o.stop();
      } catch {
        // ignore
      }
    });
    this.musicOscs = [];
    this.musicGain = null;
    this.isMusicPlaying = false;
  }
}

export const soundEngine = new SoundEngine();
