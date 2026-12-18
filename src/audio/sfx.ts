/**
 * Procedural SFX (D29): tiny WebAudio synths, no assets, no licensing.
 * The context is created lazily on the first user gesture (browser autoplay rules).
 */
type Wave = OscillatorType;

export class Sfx {
  volume = 0.5;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private last: Record<string, number> = {};

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
  }

  private ready(name: string, minGap: number): AudioContext | null {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.volume <= 0) return null;
    const now = ctx.currentTime;
    if (now - (this.last[name] ?? -99) < minGap) return null;
    this.last[name] = now;
    this.master.gain.value = this.volume * 0.35;
    return ctx;
  }

  private tone(ctx: AudioContext, wave: Wave, f0: number, f1: number, start: number, dur: number, gain = 0.5): void {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f0, start);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g).connect(this.master!);
    o.start(start);
    o.stop(start + dur + 0.02);
  }

  private noise(ctx: AudioContext, start: number, dur: number, gain = 0.3, hp = 1000): void {
    const len = Math.ceil(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = hp;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master!);
    src.start(start);
  }

  click(): void {
    const c = this.ready('click', 0.03);
    if (c) this.tone(c, 'square', 1400, 900, c.currentTime, 0.035, 0.15);
  }

  ticket(): void {
    const c = this.ready('ticket', 1.4);
    if (c) this.tone(c, 'sine', 880, 1320, c.currentTime, 0.12, 0.18);
  }

  resolved(): void {
    const c = this.ready('resolved', 0.9);
    if (c) this.tone(c, 'triangle', 660, 990, c.currentTime, 0.09, 0.14);
  }

  personalFix(): void {
    const c = this.ready('pfix', 0.05);
    if (!c) return;
    const t = c.currentTime;
    this.tone(c, 'square', 523, 523, t, 0.06, 0.18);
    this.tone(c, 'square', 784, 784, t + 0.06, 0.1, 0.18);
  }

  outage(): void {
    const c = this.ready('outage', 2);
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 3; i++) {
      this.tone(c, 'sawtooth', 220, 180, t + i * 0.32, 0.28, 0.22);
    }
  }

  card(): void {
    const c = this.ready('card', 0.5);
    if (!c) return;
    const t = c.currentTime;
    [659, 880, 1175].forEach((f, i) => this.tone(c, 'triangle', f, f, t + i * 0.07, 0.12, 0.2));
  }

  cash(): void {
    const c = this.ready('cash', 0.5);
    if (!c) return;
    const t = c.currentTime;
    this.noise(c, t, 0.08, 0.25, 2500);
    this.tone(c, 'sine', 1568, 1568, t + 0.06, 0.45, 0.25);
    this.tone(c, 'sine', 2093, 2093, t + 0.06, 0.35, 0.12);
  }

  hire(): void {
    const c = this.ready('hire', 0.3);
    if (!c) return;
    const t = c.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => this.tone(c, 'triangle', f, f, t + i * 0.08, 0.16, 0.2));
  }

  error(): void {
    const c = this.ready('error', 0.25);
    if (c) this.tone(c, 'square', 160, 120, c.currentTime, 0.16, 0.16);
  }

  milestone(): void {
    const c = this.ready('milestone', 1);
    if (!c) return;
    const t = c.currentTime;
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(c, 'square', f, f, t + i * 0.11, 0.2, 0.16));
  }

  printer(): void {
    const c = this.ready('printer', 1);
    if (!c) return;
    const t = c.currentTime;
    for (let i = 0; i < 4; i++) this.noise(c, t + i * 0.09, 0.07, 0.15, 400 + i * 200);
  }
}
