import { rand } from "./util.js";

// Sample-based sounds (processed by tools/audio/process.sh).
const SAMPLES = {
  shoot: { file: "shoot", volume: 0.35, voices: 6, pitchJitter: 0.06 },
};

// Voice limits for synthesized sounds.
const SYNTH_VOICES = { hit: 4, uiHover: 2, uiClick: 2 };

// Shortest time (seconds) between two plays of a sound that can fire many
// times in one frame. Keeps the mix clean and the node count low.
const MIN_GAP = {
  hit: 0.03,
  bossHit: 0.05,
  xp: 0.035,
  ricochet: 0.05,
  enemyShoot: 0.06,
  droneShoot: 0.07,
  dasherWind: 0.12,
  split: 0.08,
  explode: 0.04,
  explodeBig: 0.08,
  eliteSpawn: 0.5,
  crit: 0.06,
  deflect: 0.06,
  bomb: 0.06,
  fuse: 0.15,
  mortar: 0.1,
  blink: 0.1,
  sniperShot: 0.08,
  bossShoot: 0.08,
};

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
    this.lastPlayed = {};
    this.intensity = 0;
    this.mood = "menu";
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
    this.musicDrive = ctx.createGain();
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
    this.music.connect(this.musicDuck).connect(this.musicDrive).connect(this.musicFilter).connect(this.master);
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
    this.mood = mood;
    this.applyMusic();
  }

  /**
   * 0..1, how heated the fight is. During play the music opens up and gets
   * louder as it rises, so quiet moments and boss fights sound different.
   */
  setIntensity(value) {
    if (Math.abs(value - this.intensity) < 0.03) return;
    this.intensity = value;
    if (this.mood === "play") this.applyMusic();
  }

  applyMusic() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const play = this.mood === "play";
    const freq = play ? 3200 + 14800 * this.intensity : this.mood === "over" ? 500 : 900;
    this.musicFilter.frequency.cancelScheduledValues(t);
    this.musicFilter.frequency.setTargetAtTime(freq, t, 0.3);
    this.musicDrive.gain.setTargetAtTime(play ? 0.8 + 0.4 * this.intensity : 0.85, t, 0.3);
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
    const gap = MIN_GAP[name];
    if (gap) {
      const now = this.ctx.currentTime;
      if (now - (this.lastPlayed[name] ?? -1) < gap) return;
      this.lastPlayed[name] = now;
    }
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

  /** A bullet landing: a dry tick with a little body, never the same pitch twice. */
  synth_hit() {
    const k = rand(0.85, 1.2);
    this.noiseBurst({ dur: 0.035, vol: 0.11, filter: "bandpass", from: 3400 * k, to: 1500 * k, q: 1.2 });
    this.tone({ type: "sine", from: 260 * k, to: 110 * k, dur: 0.05, vol: 0.1, name: "hit", limit: SYNTH_VOICES.hit });
  }

  /** The player's hull taking a hit: a heavy thud, a crunch and a short falling alarm. */
  synth_hurt() {
    this.tone({ type: "sine", from: 150, to: 42, dur: 0.26, vol: 0.5 });
    this.noiseBurst({ dur: 0.2, vol: 0.3, from: 1100, to: 140, q: 0.7 });
    this.noiseBurst({ dur: 0.05, vol: 0.18, filter: "highpass", from: 3500 });
    this.tone({ type: "triangle", from: 587.33, to: 554, dur: 0.09, at: 0.03, vol: 0.12 });
    this.tone({ type: "triangle", from: 392, to: 349, dur: 0.16, at: 0.13, vol: 0.12 });
  }

  /**
   * An enemy bursting: a punchy pop with a bright ping on top. Small enemies
   * pop higher than big ones, and the ping climbs with the combo multiplier.
   */
  synth_explode({ size = 24, combo = 1 } = {}) {
    const k = Math.min(1.5, Math.max(0.7, 28 / size)) * rand(0.94, 1.06);
    this.tone({ type: "sine", from: 230 * k, to: 46, dur: 0.17, vol: 0.34, name: "explode", limit: 5 });
    this.noiseBurst({ dur: 0.16, vol: 0.2, from: 5200 * k, to: 260 });
    this.noiseBurst({ dur: 0.05, vol: 0.1, filter: "highpass", from: 5000 });
    const note = 783.99 * Math.pow(2, (Math.min(8, combo) - 1) / 12);
    this.tone({ type: "triangle", from: note, to: note * 1.5, dur: 0.09, at: 0.015, vol: 0.06 });
  }

  /** A big one going up: a deep boom, a rumble and a crackling tail. */
  synth_explodeBig({ combo = 1 } = {}) {
    this.tone({ type: "sine", from: 150, to: 30, dur: 0.55, vol: 0.5, name: "explodeBig", limit: 3 });
    this.tone({ type: "triangle", from: 90, to: 36, dur: 0.4, vol: 0.2 });
    this.noiseBurst({ dur: 0.5, vol: 0.3, from: 3200, to: 90 });
    for (let i = 0; i < 4; i++) {
      this.noiseBurst({ dur: 0.07, vol: 0.09, filter: "bandpass", from: rand(1800, 5200), q: 2.5, at: 0.1 + i * rand(0.05, 0.09) });
    }
    const note = 392 * Math.pow(2, (Math.min(8, combo) - 1) / 12);
    this.tone({ type: "triangle", from: note, to: note * 2, dur: 0.16, at: 0.02, vol: 0.07 });
  }

  /** A bomber, a mine or a mortar shell. */
  synth_bomb({ volume = 1 } = {}) {
    this.tone({ type: "sine", from: 190, to: 34, dur: 0.4, vol: 0.5 * volume });
    this.noiseBurst({ dur: 0.38, vol: 0.34 * volume, from: 4200, to: 120 });
    this.noiseBurst({ dur: 0.06, vol: 0.16 * volume, filter: "highpass", from: 4500 });
  }

  /** Beeps that speed up: get away from it. */
  synth_fuse() {
    [880, 1046.5, 1318.5].forEach((f, i) => this.tone({ type: "square", from: f, dur: 0.05, at: i * 0.11, vol: 0.06 }));
  }

  synth_nuke() {
    this.noiseBurst({ dur: 0.3, vol: 0.2, filter: "bandpass", from: 300, to: 5000, q: 1.2 });
    this.tone({ type: "sine", from: 120, to: 26, dur: 1.1, at: 0.12, vol: 0.6 });
    this.noiseBurst({ dur: 1, vol: 0.4, from: 6000, to: 70, at: 0.12 });
    this.tone({ type: "sawtooth", from: 1400, to: 90, dur: 0.6, at: 0.12, vol: 0.06 });
  }

  synth_crit() {
    this.tone({ type: "triangle", from: 1568, to: 2637, dur: 0.07, vol: 0.09, name: "crit", limit: 2 });
    this.tone({ type: "sine", from: 3136, dur: 0.1, at: 0.03, vol: 0.035 });
  }

  /** A shot glancing off a guardian's shield. */
  synth_deflect() {
    this.tone({ type: "triangle", from: 2500, to: 1700, dur: 0.06, vol: 0.06, name: "deflect", limit: 2 });
    this.noiseBurst({ dur: 0.025, vol: 0.07, filter: "highpass", from: 6000 });
  }

  synth_sniperShot() {
    this.noiseBurst({ dur: 0.07, vol: 0.22, filter: "highpass", from: 3000 });
    this.tone({ type: "sawtooth", from: 2200, to: 160, dur: 0.16, vol: 0.1 });
    this.tone({ type: "sine", from: 140, to: 50, dur: 0.14, vol: 0.2 });
  }

  synth_mortar() {
    this.tone({ type: "sine", from: 230, to: 62, dur: 0.2, vol: 0.3 });
    this.noiseBurst({ dur: 0.16, vol: 0.14, from: 900, to: 200 });
    this.tone({ type: "sine", from: 1500, to: 500, dur: 0.9, at: 0.15, vol: 0.03 }); // the shell whistling down
  }

  synth_blink() {
    this.tone({ type: "sine", from: 300, to: 1600, dur: 0.07, vol: 0.08 });
    this.tone({ type: "sine", from: 1600, to: 260, dur: 0.12, at: 0.07, vol: 0.08 });
  }

  synth_buy() {
    this.tone({ type: "triangle", from: 987.77, dur: 0.09, vol: 0.14, bus: this.ui });
    this.tone({ type: "triangle", from: 1318.5, dur: 0.3, at: 0.08, vol: 0.14, bus: this.ui });
    this.tone({ type: "sine", from: 2637, dur: 0.25, at: 0.08, vol: 0.05, bus: this.ui });
  }

  synth_denied() {
    this.tone({ type: "square", from: 196, to: 164, dur: 0.12, vol: 0.07, bus: this.ui });
    this.tone({ type: "square", from: 164, to: 130, dur: 0.16, at: 0.11, vol: 0.07, bus: this.ui });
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
    const roots = { 1: 392, 2: 523.25, 3: 329.63, 4: 440, 5: 293.66, 6: 587.33, 7: 659.25, 8: 493.88 };
    const shapes = { 1: "sawtooth", 2: "square", 3: "sine", 4: "triangle", 5: "sawtooth", 6: "sine", 7: "triangle", 8: "square" };
    const root = roots[type] ?? 440;
    [1, 1.25, 1.5, 2].forEach((m, i) =>
      this.tone({ type: shapes[type], from: root * m, dur: 0.12, at: i * 0.055, vol: shapes[type] === "sine" ? 0.16 : 0.08 }),
    );
    // Stasis: everything winds down.
    if (type === 7) this.tone({ type: "sine", from: 1800, to: 120, dur: 0.6, vol: 0.1 });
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

  // ---------- new gameplay sounds ----------

  synth_dash() {
    this.noiseBurst({ dur: 0.22, vol: 0.3, filter: "bandpass", from: 500, to: 4200, q: 1.4 });
    this.tone({ type: "sine", from: 520, to: 140, dur: 0.18, vol: 0.14 });
  }

  synth_nova() {
    this.tone({ type: "sine", from: 160, to: 38, dur: 0.45, vol: 0.4 });
    this.noiseBurst({ dur: 0.4, vol: 0.28, from: 3200, to: 180 });
    this.tone({ type: "sawtooth", from: 880, to: 220, dur: 0.2, vol: 0.06 });
  }

  /** Each orb in a quick chain plays a step higher. */
  synth_xp({ step = 1 } = {}) {
    const f = 660 * Math.pow(2, Math.min(12, step) / 12);
    this.tone({ type: "sine", from: f, to: f * 1.5, dur: 0.07, vol: 0.09 });
    this.tone({ type: "triangle", from: f * 2, dur: 0.05, at: 0.02, vol: 0.03 });
  }

  synth_levelUp() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.tone({ type: "triangle", from: f, dur: 0.22, at: i * 0.06, vol: 0.14 });
      this.tone({ type: "sine", from: f * 2, dur: 0.18, at: i * 0.06, vol: 0.04 });
    });
    this.noiseBurst({ dur: 0.5, vol: 0.06, filter: "highpass", from: 5000, to: 9000, at: 0.1 });
  }

  synth_upgrade() {
    [392, 587.33, 783.99].forEach((f) => this.tone({ type: "triangle", from: f, dur: 0.3, vol: 0.1 }));
    this.tone({ type: "sine", from: 1568, to: 2093, dur: 0.18, at: 0.05, vol: 0.06 });
    this.noiseBurst({ dur: 0.12, vol: 0.08, filter: "highpass", from: 4000 });
  }

  /** Higher multiplier, higher note. */
  synth_comboUp({ level = 2 } = {}) {
    const f = 440 * Math.pow(2, (level - 2) / 6);
    this.tone({ type: "square", from: f, dur: 0.08, vol: 0.07 });
    this.tone({ type: "square", from: f * 1.5, dur: 0.12, at: 0.07, vol: 0.07 });
    this.tone({ type: "sine", from: f * 3, dur: 0.16, at: 0.07, vol: 0.04 });
  }

  synth_comboBreak() {
    this.tone({ type: "sawtooth", from: 330, to: 110, dur: 0.25, vol: 0.09 });
    this.tone({ type: "sine", from: 220, to: 70, dur: 0.3, vol: 0.12 });
  }

  synth_waveStart() {
    this.tone({ type: "sawtooth", from: 196, dur: 0.22, vol: 0.07 });
    this.tone({ type: "sawtooth", from: 293.66, dur: 0.4, at: 0.2, vol: 0.08 });
    this.tone({ type: "sine", from: 98, dur: 0.6, vol: 0.14 });
  }

  synth_bossWarn() {
    for (let i = 0; i < 3; i++) {
      this.tone({ type: "sawtooth", from: 440, to: 660, dur: 0.38, at: i * 0.8, vol: 0.1 });
      this.tone({ type: "square", from: 220, to: 330, dur: 0.38, at: i * 0.8, vol: 0.05 });
    }
  }

  synth_bossSpawn() {
    this.tone({ type: "sine", from: 90, to: 30, dur: 1.2, vol: 0.5 });
    this.tone({ type: "sawtooth", from: 55, to: 41, dur: 1.1, vol: 0.12 });
    this.noiseBurst({ dur: 1.1, vol: 0.2, from: 1200, to: 60 });
  }

  synth_bossPulse() {
    this.tone({ type: "sine", from: 62, to: 40, dur: 0.2, vol: 0.2 });
  }

  synth_bossHit() {
    this.tone({ type: "sine", from: 190, to: 80, dur: 0.07, vol: 0.14, name: "hit", limit: SYNTH_VOICES.hit });
    this.noiseBurst({ dur: 0.05, vol: 0.1, filter: "bandpass", from: 2200, to: 900, q: 1.5 });
  }

  synth_bossShoot() {
    this.tone({ type: "sawtooth", from: 420, to: 90, dur: 0.3, vol: 0.12 });
    this.noiseBurst({ dur: 0.2, vol: 0.12, filter: "bandpass", from: 1800, to: 500, q: 1.5 });
  }

  synth_bossDie() {
    for (let i = 0; i < 6; i++) {
      this.noiseBurst({ dur: 0.5, vol: 0.3, from: 2600 - i * 300, to: 90, at: i * 0.13 });
      this.tone({ type: "sine", from: 150 - i * 12, to: 32, dur: 0.5, at: i * 0.13, vol: 0.3 });
    }
    [1046.5, 783.99, 523.25, 392].forEach((f, i) =>
      this.tone({ type: "triangle", from: f, to: f * 0.5, dur: 0.5, at: 0.2 + i * 0.12, vol: 0.08 }),
    );
    this.noiseBurst({ dur: 1.6, vol: 0.14, filter: "highpass", from: 7000, to: 1500, at: 0.3 });
  }

  synth_enemyShoot({ pitch = 1 } = {}) {
    this.tone({ type: "sawtooth", from: 620 * pitch, to: 180 * pitch, dur: 0.14, vol: 0.07, name: "enemyShoot", limit: 3 });
  }

  synth_dasherWind({ pitch = 1 } = {}) {
    this.tone({ type: "square", from: 240 * pitch, to: 960 * pitch, dur: 0.5, vol: 0.045, name: "dasherWind", limit: 2 });
  }

  synth_eliteSpawn() {
    [880, 1174.7, 1568].forEach((f, i) => this.tone({ type: "sine", from: f, dur: 0.25, at: i * 0.07, vol: 0.06 }));
  }

  synth_split() {
    this.tone({ type: "sine", from: 300, to: 900, dur: 0.09, vol: 0.12 });
    this.noiseBurst({ dur: 0.1, vol: 0.1, filter: "bandpass", from: 1400, to: 3000, q: 2 });
  }

  synth_ricochet() {
    this.tone({ type: "triangle", from: 2100, to: 1300, dur: 0.07, vol: 0.05, name: "ricochet", limit: 3 });
  }

  synth_droneShoot() {
    this.tone({ type: "triangle", from: 1500, to: 700, dur: 0.06, vol: 0.045, name: "droneShoot", limit: 3 });
  }

  synth_achievement() {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) =>
      this.tone({ type: "triangle", from: f, dur: 0.3, at: i * 0.09, vol: 0.13, bus: this.ui }),
    );
    this.tone({ type: "sine", from: 2637, dur: 0.5, at: 0.36, vol: 0.05, bus: this.ui });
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
