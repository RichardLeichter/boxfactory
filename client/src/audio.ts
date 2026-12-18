// Procedural WebAudio sounds — no files, everything synthesized softly.
// Soft-mix design: every voice runs through a gentle lowpass + compressor
// bus, ambient beds are dark filtered noise at low ceilings (only the 2
// nearest sources per voice), LFOs are sine swells instead of square
// thumps, and one-shots use slow attacks — a big factory nearby should
// sound like a calm hum, never a harsh clatter.
// The context only starts after the first user touch (autoplay rules).
// Ambient machine/train/weather voices are positional: their gain falls
// with the camera distance to the source, capped so a big factory never
// turns into noise. Mute and the master volume govern everything.

/** Positional attenuation: 1 at the source, ~0.5 at `radius` cells,
 *  effectively silent beyond 4× radius. Pure, so it is unit-testable. */
export function distanceGain(dist: number, radius: number): number {
  if (dist > radius * 4) return 0;
  const r = dist / radius;
  return 1 / (1 + r * r);
}

export interface AmbientMachine {
  kind: string;
  /** distance from the camera centre, in cells */
  dist: number;
}
export interface AmbientInput {
  machines: AmbientMachine[];
  trains: Array<{ dist: number; speed: number }>;
  weather: { kind: "clear" | "rain" | "wind"; intensity: number };
}

/** Which ambient voice each machine kind feeds, how far it carries and
 *  its ceiling gain. */
const MACHINE_VOICE: Record<string, { voice: string; radius: number; base: number }> = {
  furnace: { voice: "furnace", radius: 7, base: 0.030 },
  miner: { voice: "miner", radius: 8, base: 0.032 },
  constructor: { voice: "constructor", radius: 7, base: 0.022 },
  assembler: { voice: "assembler", radius: 7, base: 0.019 },
  advancedAssembler: { voice: "assembler", radius: 8, base: 0.022 },
  generator: { voice: "generator", radius: 9, base: 0.028 },
  fuelGenerator: { voice: "generator", radius: 9, base: 0.028 },
  hydroGenerator: { voice: "generator", radius: 8, base: 0.019 },
  oilGenerator: { voice: "generator", radius: 9, base: 0.028 },
  refinery: { voice: "refinery", radius: 8, base: 0.025 },
  extractor: { voice: "extractor", radius: 8, base: 0.027 },
  waterPump: { voice: "extractor", radius: 7, base: 0.019 },
  nuclearReactor: { voice: "reactor", radius: 11, base: 0.028 },
  fusionReactor: { voice: "reactor", radius: 11, base: 0.030 },
  voidGenerator: { voice: "reactor", radius: 12, base: 0.032 },
  dronePad: { voice: "assembler", radius: 7, base: 0.014 },
  crusher: { voice: "miner", radius: 7, base: 0.024 },
  arcFurnace: { voice: "furnace", radius: 7, base: 0.026 },
  particleAccelerator: { voice: "reactor", radius: 12, base: 0.030 },
};

class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private humOsc: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private lastBelt = 0;
  private lastStore = 0;
  private lastRobot = 0;
  /** persistent ambient voices by name, created on unlock */
  private voices = new Map<string, { gain: GainNode; lfoDepth?: GainNode; lfo?: OscillatorNode }>();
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
      this.master.gain.value = this.enabled ? this.volume * 0.42 : 0;
      // soft bus: tame harsh highs, then glue peaks with a slow compressor
      // so many machines nearby swell instead of stacking into noise
      const softFilter = this.ctx.createBiquadFilter();
      softFilter.type = "lowpass";
      softFilter.frequency.value = 5200;
      softFilter.Q.value = 0.4;
      const glue = this.ctx.createDynamicsCompressor();
      glue.threshold.value = -24;
      glue.knee.value = 18;
      glue.ratio.value = 4;
      glue.attack.value = 0.04;
      glue.release.value = 0.35;
      this.master.connect(softFilter);
      softFilter.connect(glue);
      glue.connect(this.ctx.destination);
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
      this.buildAmbient();
    } catch {
      this.ctx = null;
    }
  }

  /** Looping filtered-noise source feeding a gain node (ambient bed). */
  private noiseBed(type: BiquadFilterType, freq: number, q = 0.8): GainNode {
    const ctx = this.ctx!;
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      // deep brown noise: dark and soft, like distant machinery/rain
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      data[i] = last * 2.6;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    src.start();
    return gain;
  }

  private oscBed(type: OscillatorType, freq: number, filterFreq: number): GainNode {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master!);
    osc.start();
    return gain;
  }

  /** Amplitude LFO on a voice gain (thumps, clanks, clickety-clack). */
  private addLfo(gain: GainNode, rate: number, type: OscillatorType = "sine") {
    const ctx = this.ctx!;
    const lfo = ctx.createOscillator();
    lfo.type = type;
    lfo.frequency.value = rate;
    const depth = ctx.createGain();
    depth.gain.value = 0;
    lfo.connect(depth);
    depth.connect(gain.gain);
    lfo.start();
    return { lfo, depth };
  }

  private buildAmbient() {
    if (!this.ctx || !this.master || this.voices.size) return;
    const add = (name: string, gain: GainNode, lfoRate?: number, lfoType: OscillatorType = "sine") => {
      const entry: { gain: GainNode; lfoDepth?: GainNode; lfo?: OscillatorNode } = { gain };
      if (lfoRate) {
        const { lfo, depth } = this.addLfo(gain, lfoRate, lfoType);
        entry.lfo = lfo;
        entry.lfoDepth = depth;
      }
      this.voices.set(name, entry);
    };
    add("furnace", this.noiseBed("bandpass", 360, 0.5)); // warm fire bed
    add("miner", this.noiseBed("lowpass", 150), 1.9); // slow drill swell
    add("constructor", this.noiseBed("bandpass", 760, 1.1), 2.6); // soft mechanical pulse
    add("assembler", this.oscBed("sine", 164, 520), 4.2); // gentle servo hum
    add("generator", this.oscBed("triangle", 50, 170)); // round engine hum
    add("refinery", this.noiseBed("lowpass", 240), 0.55); // slow bubbling
    add("extractor", this.noiseBed("lowpass", 130), 0.95); // pump breathing
    add("reactor", this.oscBed("sine", 42, 160)); // deep reactor hum
    add("train", this.noiseBed("bandpass", 520, 0.7), 6); // wheels, muffled
    add("rain", this.noiseBed("lowpass", 850));
    add("wind", this.noiseBed("bandpass", 340, 0.45), 0.11);
  }

  /**
   * Positional ambient update (called a few times a second): each machine
   * kind feeds its voice with distance attenuation, only the 3 nearest
   * sources per voice count, and every voice has a ceiling — near a
   * machine you hear it, far away it fades out completely.
   */
  updateAmbient(input: AmbientInput) {
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    const perVoice = new Map<string, number[]>();
    for (const m of input.machines) {
      const def = MACHINE_VOICE[m.kind];
      if (!def) continue;
      const g = distanceGain(m.dist, def.radius);
      if (g <= 0.01) continue;
      const list = perVoice.get(def.voice) ?? [];
      list.push(g * def.base);
      perVoice.set(def.voice, list);
    }
    const targets = new Map<string, number>();
    for (const [voice, gains] of perVoice) {
      gains.sort((a, b) => b - a);
      const sum = gains.slice(0, 2).reduce((n, g) => n + g, 0);
      targets.set(voice, Math.min(0.045, sum));
    }
    // train rolling: nearest moving train, carries farther than machines
    let trainGain = 0;
    let trainSpeed = 0;
    for (const tr of input.trains) {
      if (tr.speed <= 0) continue;
      const g = distanceGain(tr.dist, 15) * 0.05;
      if (g > trainGain) {
        trainGain = g;
        trainSpeed = tr.speed;
      }
    }
    targets.set("train", trainGain);
    targets.set("rain", input.weather.kind === "rain" ? 0.017 * input.weather.intensity : 0);
    targets.set("wind", input.weather.kind === "wind" ? 0.020 * input.weather.intensity : 0);
    for (const [name, entry] of this.voices) {
      let target = targets.get(name) ?? 0;
      if (name === "furnace" && target > 0) target *= 0.85 + Math.random() * 0.3; // gentle breathing
      const base = entry.lfoDepth ? target * 0.78 : target;
      entry.gain.gain.setTargetAtTime(base, now, 0.5);
      if (entry.lfoDepth) entry.lfoDepth.gain.setTargetAtTime(target * 0.3, now, 0.5);
      if (name === "train" && entry.lfo && trainSpeed > 0) {
        entry.lfo.frequency.setTargetAtTime(3.5 + trainSpeed * 1.5, now, 0.2);
      }
    }
  }

  /** Train whistle on departure; volume by camera distance. */
  trainWhistle(dist: number) {
    const g = distanceGain(dist, 18) * 0.07;
    if (g < 0.004) return;
    this.tone(659, 0.75, g, "sine");
    this.tone(831, 0.75, g * 0.8, "sine");
    this.tone(659, 0.5, g * 0.7, "sine", undefined, 0.85);
    this.tone(831, 0.5, g * 0.55, "sine", undefined, 0.85);
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(on ? this.volume * 0.42 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setVolume(v: number) {
    this.volume = Math.min(1, Math.max(0, v));
    if (this.ctx && this.master && this.enabled) {
      this.master.gain.setTargetAtTime(this.volume * 0.42, this.ctx.currentTime, 0.05);
    }
  }

  /** activeMachines 0..many, powered 0..1 */
  setHum(activeMachines: number, powered: number) {
    if (!this.ctx || !this.humGain) return;
    const level = Math.min(0.028, activeMachines * 0.0035) * powered;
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
    g.gain.linearRampToValueAtTime(gain, t0 + 0.025);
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
    // soft thump + warm fifth: satisfying, never a dry clack
    this.noise(0.09, 0.10, 480);
    this.tone(196, 0.22, 0.10, "sine", 147);
    this.tone(294, 0.28, 0.055, "sine", undefined, 0.05);
  }
  beltCell() {
    const now = performance.now();
    if (now - this.lastBelt < 70) return;
    this.lastBelt = now;
    this.tone(440 + Math.random() * 60, 0.06, 0.028, "sine");
  }
  demolish() {
    this.noise(0.16, 0.13, 380);
    this.tone(110, 0.22, 0.08, "sine", 73);
  }
  error() {
    this.tone(220, 0.18, 0.045, "sine", 196);
  }
  mission() {
    this.tone(784, 0.4, 0.07);
    this.tone(1175, 0.5, 0.055, "sine", undefined, 0.12);
  }
  store() {
    const now = performance.now();
    if (now - this.lastStore < 450) return;
    this.lastStore = now;
    this.tone(1318, 0.09, 0.02);
  }
  paste() {
    this.tone(587, 0.22, 0.06, "sine");
    this.tone(880, 0.28, 0.05, "sine", undefined, 0.08);
  }
  select() {
    this.tone(659, 0.07, 0.03, "sine");
  }
  /** D-pad cursor step: tiny tick, throttled like belt cells. */
  cursor() {
    const now = performance.now();
    if (now - this.lastBelt < 60) return;
    this.lastBelt = now;
    this.tone(880, 0.04, 0.018, "sine");
  }
  /** Advanced machines (montadora, reatores, vazio): deeper chime. */
  advanced() {
    this.noise(0.1, 0.08, 420);
    this.tone(262, 0.36, 0.08, "sine", 196);
    this.tone(523, 0.4, 0.055, "sine", undefined, 0.1);
    this.tone(784, 0.45, 0.045, "sine", undefined, 0.2);
  }
  /** Helper robot delivery: soft two-note blip, throttled. */
  robot() {
    const now = performance.now();
    if (now - this.lastRobot < 900) return;
    this.lastRobot = now;
    this.tone(880, 0.1, 0.028, "sine");
    this.tone(1318, 0.14, 0.024, "sine", undefined, 0.08);
  }
  /** Level up / core delivered: calm rising arpeggio. */
  levelUp() {
    for (const [i, f] of [523, 659, 784, 1046].entries()) {
      this.tone(f, 0.5, 0.065, "sine", undefined, i * 0.14);
    }
  }
}

export const gameAudio = new GameAudio();
