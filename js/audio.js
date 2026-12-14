// ---------------------------------------------------------------------------
// Qwencraft — audio: fully procedural WebAudio SFX, plus music that uses the
// generated tracks when present (audio/menu.mp3, audio/battle.mp3) and falls
// back to a small procedural score otherwise.
// ---------------------------------------------------------------------------

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.listener = { x: 96, z: 96 };
    this.currentTrack = null;
    this.audioEl = null;
    this.procedural = null;
    this._lastPlay = new Map();
  }

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.9;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.5;
      this.musicBus.connect(this.master);
    } catch (e) {
      console.warn("Audio unavailable", e);
    }
  }

  setListener(x, z) { this.listener.x = x; this.listener.z = z; }

  _attenuate(x, z) {
    const d = Math.hypot(x - this.listener.x, z - this.listener.z);
    return Math.max(0.08, 1 - d / 90);
  }

  // --- synth primitives -----------------------------------------------------
  _tone({ freq = 440, to = null, dur = 0.15, type = "sine", vol = 0.3, when = 0, bus = null }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(bus || this.sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  _noise({ dur = 0.12, vol = 0.3, type = "bandpass", freq = 800, q = 1, when = 0, bus = null, sweepTo = null }) {
    const ctx = this.ctx;
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, (dur * ctx.sampleRate) | 0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(Math.max(40, sweepTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(bus || this.sfxBus);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  // --- public sfx -------------------------------------------------------------
  play(name, volMul = 1) {
    if (!this.ctx || !this.sfxOn) return;
    // throttle identical sounds
    const last = this._lastPlay.get(name) || 0;
    const now = performance.now();
    if (now - last < 45) return;
    this._lastPlay.set(name, now);
    const v = volMul;
    switch (name) {
      case "click": this._tone({ freq: 700, to: 500, dur: 0.05, type: "square", vol: 0.12 * v }); break;
      case "select": this._tone({ freq: 520, to: 660, dur: 0.06, type: "triangle", vol: 0.14 * v }); break;
      case "deny": this._tone({ freq: 140, to: 90, dur: 0.18, type: "sawtooth", vol: 0.16 * v }); break;
      case "melee":
        this._noise({ dur: 0.09, vol: 0.3 * v, freq: 900, q: 0.8, sweepTo: 300 });
        this._tone({ freq: 110, to: 60, dur: 0.1, type: "sine", vol: 0.25 * v });
        break;
      case "bow_ash":
      case "bow_pale":
      case "tower_shot":
        this._noise({ dur: 0.14, vol: 0.2 * v, type: "highpass", freq: name === "tower_shot" ? 1400 : 900, sweepTo: 2600 });
        break;
      case "coin":
        this._tone({ freq: 1250, dur: 0.07, type: "sine", vol: 0.16 * v });
        this._tone({ freq: 1650, dur: 0.09, type: "sine", vol: 0.14 * v, when: 0.05 });
        break;
      case "death_ash":
        this._tone({ freq: 190, to: 55, dur: 0.32, type: "sawtooth", vol: 0.2 * v });
        this._noise({ dur: 0.2, vol: 0.12 * v, freq: 500, sweepTo: 150, when: 0.04 });
        break;
      case "death_pale":
        this._tone({ freq: 620, to: 180, dur: 0.36, type: "sine", vol: 0.16 * v });
        this._tone({ freq: 930, to: 260, dur: 0.3, type: "sine", vol: 0.07 * v, when: 0.03 });
        break;
      case "death_neutral":
        this._noise({ dur: 0.16, vol: 0.2 * v, freq: 700, sweepTo: 200 });
        this._tone({ freq: 150, to: 70, dur: 0.2, type: "triangle", vol: 0.16 * v });
        break;
      case "build_place":
        this._noise({ dur: 0.14, vol: 0.26 * v, type: "lowpass", freq: 480, sweepTo: 110 });
        this._tone({ freq: 95, to: 52, dur: 0.16, type: "sine", vol: 0.22 * v });
        break;
      case "build_done":
        this._tone({ freq: 240, dur: 0.1, type: "square", vol: 0.14 * v });
        this._tone({ freq: 360, dur: 0.16, type: "square", vol: 0.12 * v, when: 0.07 });
        this._noise({ dur: 0.06, vol: 0.16 * v, freq: 2400, when: 0.02 });
        break;
      case "building_down":
        this._noise({ dur: 0.6, vol: 0.34 * v, type: "lowpass", freq: 320, sweepTo: 70 });
        this._tone({ freq: 70, to: 34, dur: 0.55, type: "sine", vol: 0.3 * v });
        break;
      case "ready_ash":
        this._tone({ freq: 145, to: 195, dur: 0.26, type: "sawtooth", vol: 0.13 * v });
        break;
      case "ready_pale":
        this._tone({ freq: 523, dur: 0.3, type: "sine", vol: 0.12 * v });
        this._tone({ freq: 784, dur: 0.34, type: "sine", vol: 0.07 * v, when: 0.06 });
        break;
      case "train_ash": this._tone({ freq: 300, to: 220, dur: 0.08, type: "square", vol: 0.1 * v }); break;
      case "train_pale": this._tone({ freq: 420, to: 340, dur: 0.09, type: "sine", vol: 0.1 * v }); break;
      case "alert":
        this._tone({ freq: 311, dur: 0.22, type: "sawtooth", vol: 0.16 * v });
        this._tone({ freq: 233, dur: 0.3, type: "sawtooth", vol: 0.16 * v, when: 0.18 });
        break;
      case "levelup":
        [523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, dur: 0.14, type: "triangle", vol: 0.13 * v, when: i * 0.08 }));
        break;
      case "bloodrage":
        this._tone({ freq: 95, to: 190, dur: 0.28, type: "sawtooth", vol: 0.22 * v });
        this._tone({ freq: 190, to: 70, dur: 0.3, type: "sawtooth", vol: 0.2 * v, when: 0.26 });
        this._noise({ dur: 0.4, vol: 0.1 * v, freq: 300, sweepTo: 900 });
        break;
      case "deathcoil":
        this._tone({ freq: 880, to: 220, dur: 0.3, type: "sine", vol: 0.16 * v });
        this._noise({ dur: 0.25, vol: 0.1 * v, type: "highpass", freq: 2000, sweepTo: 600 });
        break;
      case "raise":
        for (let i = 0; i < 5; i++) this._noise({ dur: 0.04, vol: 0.12 * v, freq: 1200 + Math.random() * 800, when: i * 0.05 });
        this._tone({ freq: 80, to: 130, dur: 0.4, type: "triangle", vol: 0.14 * v, when: 0.1 });
        break;
      case "curse":
        this._tone({ freq: 330, to: 160, dur: 0.4, type: "triangle", vol: 0.13 * v });
        this._tone({ freq: 349, to: 165, dur: 0.4, type: "triangle", vol: 0.1 * v, when: 0.02 });
        break;
      case "victory":
        [392, 523, 659, 784, 1047].forEach((f, i) => this._tone({ freq: f, dur: 0.3, type: "triangle", vol: 0.16 * v, when: i * 0.13 }));
        break;
      case "defeat":
        [392, 349, 311, 262, 196].forEach((f, i) => this._tone({ freq: f, dur: 0.4, type: "triangle", vol: 0.15 * v, when: i * 0.2 }));
        break;
    }
  }

  playAt(name, x, z) {
    if (!this.ctx) return;
    const v = this._attenuate(x, z);
    if (v < 0.1) return;
    this.play(name, v);
  }

  // --- music ------------------------------------------------------------------
  startMusic(track) {
    this.init();
    if (!this.ctx) return;
    if (this.currentTrack === track && (this.audioEl || this.procedural)) return;
    this.stopMusic();
    this.currentTrack = track;
    if (!this.musicOn) { this._pendingTrack = track; return; }

    const src = track === "menu" ? "audio/menu.mp3" : "audio/battle.mp3";
    const el = new Audio(src);
    el.loop = true;
    el.volume = 0.55;
    el.addEventListener("error", () => {
      // generated track missing — procedural fallback
      this.audioEl = null;
      this._startProcedural(track);
    }, { once: true });
    el.play().then(() => { this.audioEl = el; }).catch(() => {
      this.audioEl = null;
      this._startProcedural(track);
    });
  }

  _startProcedural(track) {
    if (!this.ctx || this.procedural) return;
    const ctx = this.ctx;
    const bus = ctx.createGain();
    bus.gain.value = track === "menu" ? 0.34 : 0.42;
    bus.connect(this.musicBus);

    const st = { track, next: ctx.currentTime + 0.1, beat: 0, timer: null, nodes: [] };

    // drone
    const drone = ctx.createOscillator();
    const droneG = ctx.createGain();
    const droneF = ctx.createBiquadFilter();
    drone.type = "sawtooth"; drone.frequency.value = track === "menu" ? 55 : 65.4;
    droneF.type = "lowpass"; droneF.frequency.value = 220;
    droneG.gain.value = 0.1;
    drone.connect(droneF); droneF.connect(droneG); droneG.connect(bus);
    drone.start();
    st.nodes.push(drone, droneG, droneF);

    const schedule = () => {
      const spb = st.track === "menu" ? 0.62 : 0.34; // seconds per beat
      while (st.next < ctx.currentTime + 0.4) {
        const t = st.next - ctx.currentTime;
        const b = st.beat;
        if (st.track === "battle") {
          // war drums
          if (b % 4 === 0 || b % 8 === 6) {
            this._tone({ freq: 90, to: 45, dur: 0.16, type: "sine", vol: 0.5, when: t, bus });
            this._noise({ dur: 0.05, vol: 0.16, type: "lowpass", freq: 400, when: t, bus });
          }
          if (b % 8 === 4) this._noise({ dur: 0.1, vol: 0.12, freq: 1800, q: 2, when: t, bus });
          // bass pulse
          const bassNotes = [65.4, 65.4, 77.8, 58.3];
          if (b % 2 === 0) {
            const f = bassNotes[((b / 2) | 0) % 4];
            this._tone({ freq: f, dur: 0.3, type: "triangle", vol: 0.22, when: t, bus });
          }
          // sparse horn motif
          if (b % 32 === 0) {
            this._tone({ freq: 130.8, dur: 0.9, type: "sawtooth", vol: 0.1, when: t, bus });
            this._tone({ freq: 155.6, dur: 0.9, type: "sawtooth", vol: 0.08, when: t + 0.4, bus });
          }
        } else {
          // menu: slow, somber
          if (b % 8 === 0) this._tone({ freq: 82.4, dur: 0.5, type: "sine", vol: 0.3, when: t, bus });
          if (b % 16 === 6) {
            this._tone({ freq: 392, dur: 1.2, type: "sine", vol: 0.07, when: t, bus });
            this._tone({ freq: 466.2, dur: 1.2, type: "sine", vol: 0.05, when: t + 0.05, bus });
          }
        }
        st.beat++;
        st.next += spb;
      }
    };
    st.timer = setInterval(schedule, 120);
    schedule();
    this.procedural = st;
  }

  stopMusic() {
    this._pendingTrack = null;
    if (this.audioEl) { try { this.audioEl.pause(); } catch (e) {} this.audioEl = null; }
    if (this.procedural) {
      clearInterval(this.procedural.timer);
      for (const n of this.procedural.nodes) { try { n.stop && n.stop(); n.disconnect(); } catch (e) {} }
      this.procedural = null;
    }
    this.currentTrack = null;
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    if (this.musicOn) {
      if (this.musicBus) this.musicBus.gain.value = 0.5;
      if (this.audioEl) this.audioEl.play().catch(() => {});
      if (this._pendingTrack) this.startMusic(this._pendingTrack);
    } else {
      if (this.musicBus) this.musicBus.gain.value = 0;
      if (this.audioEl) this.audioEl.pause();
    }
    return this.musicOn;
  }
}