import { rand } from "./util.js";

// Sample-based sounds (processed by tools/audio/process.sh).
const SAMPLES = {
  shoot: { file: "shoot", volume: 0.35, voices: 6, pitchJitter: 0.06 },
  explode: { file: "explode", volume: 0.55, voices: 4, pitchJitter: 0.08 },
  explodeBig: { file: "explode_big", volume: 0.6, voices: 3, pitchJitter: 0.05 },
};

// Voice limits for synthesized sounds.
const SYNTH_VOICES = { hit: 4, uiHover: 2, uiClick: 2 };

/**
 * Web Audio engine: buses (master -> music/sfx/ui), decoded samples that can
 * overlap, small synthesized effects for events that have no sample, voice
 * limits, music ducking and a muffled "menu" filter on the music.
 */
export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.buffers = {};
    this.voices = {};
    this.ready = null;
    this.ext = new Audio().canPlayType('audio/ogg; codecs="vorbis"') ? "ogg" : "mp3";
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock() {
    if (this.ready) {
      this.ctx.resume();
      return this.ready;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return (this.ready = Promise.resolve());
    const ctx = (this.ctx = new Ctx());
    this.master = ctx.createGain();
    this.music = ctx.createGain();
    this.musicDuck = ctx.createGain();
    this.musicFilter = ctx.createBiquadFilter();
    this.sfx = ctx.createGain();
    this.ui = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;

    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 900;
    this.music.connect(this.musicDuck).connect(this.musicFilter).connect(this.master);
    this.sfx.connect(this.master);
    this.ui.connect(this.master);
    this.master.connect(limiter).connect(ctx.destination);
    this.noise = this.makeNoise();
    this.applySettings(this.settings);

    // Music streams from an <audio> element so the 4-minute track is not decoded into memory.
    this.musicEl = new Audio(`assets/audio/music.${this.ext}`);
    this.musicEl.loop = true;
    this.musicEl.preload = "auto";
    ctx.createMediaElementSource(this.musicEl).connect(this.music);

    this.ready = Promise.all(
      Object.entries(SAMPLES).map(async ([name, def]) => {
        try {
          const res = await fetch(`assets/audio/${def.file}.${this.ext}`);
          this.buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
        } catch {
          // Missing sample: that sound is silently skipped.
        }
      }),
    );
    return this.ready;
  }

  applySettings(s) {
    this.settings = s;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.02);
    this.music.gain.setTargetAtTime(s.music, t, 0.05);
    this.sfx.gain.setTargetAtTime(s.sfx, t, 0.02);
    this.ui.gain.setTargetAtTime(s.ui, t, 0.02);
  }

  // ---------- music ----------

  playMusic() {
    if (!this.musicEl) return;
    this.musicEl.play().catch(() => {});
  }

  /** Open filter during play, muffled in menus and pause. */
  setMusicMood(mood) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const freq = mood === "play" ? 18000 : mood === "over" ? 500 : 900;
    this.musicFilter.frequency.cancelScheduledValues(t);
    this.musicFilter.frequency.setTargetAtTime(freq, t, 0.25);
  }

  duck(amount = 0.5, time = 0.3) {
    if (!this.ctx) return;
    const g = this.musicDuck.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(amount, t);
    g.setTargetAtTime(1, t + time, 0.15);
  }

  // ---------- voices ----------

  track(name, limit, source, end) {
    const list = (this.voices[name] ??= []);
    if (list.length >= limit) {
      const oldest = list.shift();
      try {
        oldest.stop();
      } catch {}
    }
    list.push(source);
    source.onended = () => {
      const i = list.indexOf(source);
      if (i >= 0) list.splice(i, 1);
      end?.();
    };
  }

  /** Play a sound by name. opts: { pitch, volume } */
  play(name, opts = {}) {
    if (!this.ctx || this.ctx.state !== "running") return;
    const def = SAMPLES[name];
    if (def) return this.playSample(name, def, opts);
    const synth = this[`synth_${name}`];
    if (synth) synth.call(this, opts);
  }

  playSample(name, def, { pitch = 1, volume = 1 }) {
    const buffer = this.buffers[name];
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = pitch * (1 + rand(-def.pitchJitter, def.pitchJitter));
    gain.gain.value = def.volume * volume;
    src.connect(gain).connect(this.sfx);
    this.track(name, def.voices, src);
    src.start();
  }

  // ---------- synth helpers ----------

  makeNoise() {
    const len = this.ctx.sampleRate * 1;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** One oscillator note with an attack/decay envelope and optional pitch sweep. */
  tone({ type = "sine", from, to = from, at = 0, dur, vol = 0.3, bus = this.sfx, name, limit }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(bus);
    if (name) this.track(name, limit ?? 4, osc);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst({ at = 0, dur, vol = 0.3, filter = "lowpass", from = 2000, to = from, q = 1, bus = this.sfx }) {
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = this.noise;
    f.type = filter;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (to !== from) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(bus);
    src.start(t, rand(0, 0.5));
    src.stop(t + dur + 0.02);
  }

  // ---------- synthesized events ----------

  synth_hit() {
    this.tone({ type: "square", from: 900, to: 420, dur: 0.05, vol: 0.06, name: "hit", limit: SYNTH_VOICES.hit });
  }

  synth_hurt() {
    this.noiseBurst({ dur: 0.25, vol: 0.35, from: 1800, to: 200 });
    this.tone({ type: "sawtooth", from: 220, to: 55, dur: 0.3, vol: 0.18 });
  }

  synth_shieldHit() {
    this.tone({ type: "sine", from: 700, to: 320, dur: 0.14, vol: 0.18 });
    this.tone({ type: "triangle", from: 1400, to: 900, dur: 0.08, vol: 0.06 });
  }

  synth_shieldBreak() {
    this.noiseBurst({ dur: 0.45, vol: 0.25, filter: "highpass", from: 6000, to: 600 });
    this.tone({ type: "triangle", from: 900, to: 120, dur: 0.45, vol: 0.16 });
  }

  /** Each power-up type has its own rising arpeggio so players learn them by ear. */
  synth_pickup({ type = 1 } = {}) {
    const roots = { 1: 392, 2: 523.25, 3: 329.63, 4: 440 };
    const shapes = { 1: "sawtooth", 2: "square", 3: "sine", 4: "triangle" };
    const root = roots[type] ?? 440;
    [1, 1.25, 1.5, 2].forEach((m, i) =>
      this.tone({ type: shapes[type], from: root * m, dur: 0.12, at: i * 0.055, vol: type === 3 ? 0.16 : 0.08 }),
    );
  }

  synth_expire() {
    this.tone({ type: "triangle", from: 660, to: 600, dur: 0.1, vol: 0.12 });
    this.tone({ type: "triangle", from: 440, to: 400, dur: 0.14, at: 0.12, vol: 0.12 });
  }

  synth_heartbeat() {
    this.tone({ type: "sine", from: 70, to: 45, dur: 0.14, vol: 0.35 });
    this.tone({ type: "sine", from: 65, to: 40, dur: 0.16, at: 0.18, vol: 0.25 });
  }

  synth_gameOver() {
    [392, 329.63, 261.63, 196].forEach((f, i) =>
      this.tone({ type: "triangle", from: f, to: f * 0.97, dur: 0.35, at: i * 0.18, vol: 0.2 }),
    );
    this.noiseBurst({ dur: 0.8, vol: 0.12, from: 800, to: 80 });
  }

  synth_uiHover() {
    this.tone({ type: "sine", from: 1300, dur: 0.035, vol: 0.05, bus: this.ui, name: "uiHover", limit: SYNTH_VOICES.uiHover });
  }

  synth_uiClick() {
    this.tone({ type: "triangle", from: 620, to: 1040, dur: 0.07, vol: 0.14, bus: this.ui, name: "uiClick", limit: SYNTH_VOICES.uiClick });
  }

  synth_uiBack() {
    this.tone({ type: "triangle", from: 900, to: 520, dur: 0.07, vol: 0.12, bus: this.ui });
  }
}
