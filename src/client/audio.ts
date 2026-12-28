import { getSettings, onSettings } from "./settings";

type Bus = "music" | "sfx" | "character" | "whistle";

/** Procedural audio: every sound and the music loop are synthesised at runtime. */
class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses = {} as Record<Bus, GainNode>;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;

  unlock() {
    if (typeof window === "undefined") return;
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    for (const b of ["music", "sfx", "character", "whistle"] as Bus[]) {
      this.buses[b] = this.ctx.createGain();
      this.buses[b].connect(this.master);
    }
    this.apply();
    onSettings(() => this.apply());
    this.startMusic();
  }

  private apply() {
    const s = getSettings();
    this.master.gain.value = s.master;
    for (const b of Object.keys(this.buses) as Bus[]) this.buses[b].gain.value = s[b];
  }

  private tone(bus: Bus, freq: number, dur: number, o: { type?: OscillatorType; to?: number; gain?: number; delay?: number; pan?: number; vib?: number } = {}) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.vib) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = o.vib;
      depth.gain.value = freq * 0.12;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur);
    }
    const peak = o.gain ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc.connect(g);
    if (o.pan !== undefined && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, o.pan));
      node = node.connect(p);
    }
    node.connect(this.buses[bus]);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  play(kind: string, gain = 1, pan = 0) {
    const g = (v: number) => Math.max(0.0002, v * gain);
    switch (kind) {
      case "whistle":
        this.tone("whistle", 1300, 0.22, { to: 2100, gain: g(0.35), pan });
        this.tone("whistle", 2000, 0.45, { to: 1100, gain: g(0.35), pan, delay: 0.25 });
        break;
      case "boing":
        this.tone("whistle", 180, 0.6, { to: 520, gain: g(0.45), pan, vib: 14, type: "triangle" });
        break;
      case "giggle":
        [0, 1, 2, 3, 4].forEach((i) => this.tone("whistle", 700 + (i % 2) * 220, 0.09, { gain: g(0.22), pan, delay: i * 0.1, to: 950, type: "triangle" }));
        break;
      case "raspberry":
        this.tone("whistle", 90, 0.6, { to: 60, gain: g(0.35), pan, vib: 30, type: "sawtooth" });
        break;
      case "honk":
        this.tone("whistle", 310, 0.18, { gain: g(0.22), pan, type: "square" });
        this.tone("whistle", 260, 0.35, { gain: g(0.22), pan, type: "square", delay: 0.22 });
        break;
      case "meow":
        this.tone("whistle", 620, 0.25, { to: 930, gain: g(0.25), pan, type: "triangle" });
        this.tone("whistle", 930, 0.4, { to: 430, gain: g(0.25), pan, type: "triangle", delay: 0.22 });
        break;
      case "caught":
        [660, 520, 390].forEach((f, i) => this.tone("character", f, 0.2, { gain: g(0.3), pan, delay: i * 0.12, type: "square" }));
        break;
      case "shot":
        this.tone("sfx", 500, 0.12, { to: 140, gain: g(0.25), pan, type: "triangle" });
        break;
      case "hit":
        this.tone("sfx", 300, 0.18, { to: 900, gain: g(0.35), pan });
        break;
      case "miss":
        this.tone("sfx", 150, 0.2, { to: 70, gain: g(0.3), pan, type: "sawtooth" });
        break;
      case "paint":
        this.tone("sfx", 240 + Math.random() * 180, 0.05, { gain: g(0.05), type: "triangle" });
        break;
      case "pop":
        this.tone("character", 420, 0.1, { to: 760, gain: g(0.2) });
        break;
      case "step":
        this.tone("character", 110 + Math.random() * 30, 0.06, { to: 60, gain: g(0.09) });
        break;
      case "jump":
        this.tone("character", 260, 0.18, { to: 620, gain: g(0.15) });
        break;
      case "click":
        this.tone("sfx", 620, 0.07, { to: 880, gain: g(0.12), type: "triangle" });
        break;
      case "tick":
        this.tone("sfx", 1000, 0.08, { gain: g(0.15), type: "square" });
        break;
      case "phase":
        [392, 523, 659].forEach((f, i) => this.tone("sfx", f, 0.25, { gain: g(0.2), delay: i * 0.09, type: "triangle" }));
        break;
      case "win":
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone("sfx", f, 0.3, { gain: g(0.22), delay: i * 0.13, type: "triangle" }));
        break;
    }
  }

  private startMusic() {
    if (this.musicTimer) return;
    const scale = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
    const chords = [0, 3, 4, 2];
    this.musicTimer = setInterval(() => {
      if (!this.ctx || getSettings().music <= 0) return;
      const i = this.step++;
      const root = chords[Math.floor(i / 8) % 4];
      if (i % 8 === 0) this.tone("music", scale[root] / 2, 1.4, { gain: 0.14, type: "triangle" });
      if (i % 4 === 2) this.tone("music", scale[(root + 2) % 7], 0.5, { gain: 0.06 });
      const melody = [0, 2, 4, 2, 5, 4, 2, 1, 0, 4, 3, 2, 4, 6, 5, 4];
      if (i % 2 === 0 && (i >> 4) % 2 === 0) this.tone("music", scale[(melody[(i / 2) % 16] + root) % 7], 0.32, { gain: 0.08, type: "triangle" });
    }, 260);
  }
}

export const sound = new Sound();
