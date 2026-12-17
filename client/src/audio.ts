// Procedural WebAudio sounds — no files, everything synthesized softly.
// The context only starts after the first user touch (autoplay rules).

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private lastBelt = 0;
  private lastStore = 0;
  private lastRobot = 0;
  enabled = true;
  volume = 0.7;

  /** Call from any pointer/key handler; safe to call repeatedly. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return;
    }
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? this.volume * 0.5 : 0;
      this.master.connect(this.ctx.destination);
      // gentle factory hum: low sine + a soft fifth, gain follows activity
      this.humOsc = this.ctx.createOscillator();
      this.humOsc.type = "sine";
      this.humOsc.frequency.value = 55;
      const humOsc2 = this.ctx.createOscillator();
      humOsc2.type = "sine";
      humOsc2.frequency.value = 82.5;
      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0;
      const g2 = this.ctx.createGain();
      g2.gain.value = 0.4;
      this.humOsc.connect(this.humGain);
      humOsc2.connect(g2);
      g2.connect(this.humGain);
      this.humGain.connect(this.master);
      this.humOsc.start();
      humOsc2.start();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(on ? this.volume * 0.5 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.master && this.enabled) {
      this.master.gain.setTargetAtTime(this.volume * 0.5, this.ctx.currentTime, 0.05);
    }
  }

  /** activeMachines 0..many, powered 0..1 */
  setHum(activeMachines: number, powered: number) {
    if (!this.ctx || !this.humGain) return;
    const level = Math.min(0.05, activeMachines * 0.006) * powered;
    this.humGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.4);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType = "sine", slideTo?: number, delay = 0) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, gain: number, freq: number) {
    if (!this.ctx || !this.master || !this.enabled) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  place() {
    this.noise(0.07, 0.25, 900);
    this.tone(180, 0.12, 0.18, "triangle", 120);
  }
  beltCell() {
    const now = performance.now();
    if (now - this.lastBelt < 70) return;
    this.lastBelt = now;
    this.tone(520 + Math.random() * 80, 0.05, 0.05, "triangle");
  }
  demolish() {
    this.noise(0.14, 0.3, 500);
    this.tone(110, 0.18, 0.15, "triangle", 70);
  }
  error() {
    this.tone(220, 0.16, 0.08, "sine", 185);
  }
  mission() {
    this.tone(880, 0.35, 0.12);
    this.tone(1318, 0.45, 0.1, "sine", undefined, 0.12);
  }
  store() {
    const now = performance.now();
    if (now - this.lastStore < 450) return;
    this.lastStore = now;
    this.tone(1560, 0.08, 0.035);
  }
  paste() {
    this.tone(660, 0.18, 0.1, "triangle");
    this.tone(990, 0.24, 0.09, "triangle", undefined, 0.08);
  }
  select() {
    this.tone(740, 0.06, 0.05, "triangle");
  }
  /** D-pad cursor step: tiny tick, throttled like belt cells. */
  cursor() {
    const now = performance.now();
    if (now - this.lastBelt < 60) return;
    this.lastBelt = now;
    this.tone(980, 0.035, 0.03, "triangle");
  }
  /** Advanced machines (montadora, reatores, vazio): deeper chime. */
  advanced() {
    this.noise(0.08, 0.2, 700);
    this.tone(330, 0.3, 0.14, "triangle", 220);
    this.tone(660, 0.35, 0.1, "sine", undefined, 0.09);
    this.tone(990, 0.4, 0.08, "sine", undefined, 0.18);
  }
  /** Helper robot delivery: soft two-note blip, throttled. */
  robot() {
    const now = performance.now();
    if (now - this.lastRobot < 900) return;
    this.lastRobot = now;
    this.tone(1046, 0.09, 0.045, "sine");
    this.tone(1568, 0.12, 0.04, "sine", undefined, 0.08);
  }
  /** Level up / core delivered: calm rising arpeggio. */
  levelUp() {
    for (const [i, f] of [523, 659, 784, 1046].entries()) {
      this.tone(f, 0.45, 0.11, "sine", undefined, i * 0.13);
    }
  }
}

export const gameAudio = new GameAudio();
