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


/** Soundtrack context: what the world is doing right now, so the
 *  rotation can lean toward a fitting track without being predictable. */
export interface MusicContext {
  night: boolean;
  rain: boolean;
  level: number;
}

export interface MusicTrack {
  id: string;
  name: string;
  /** seconds per bar (tempo) */
  barDur: number;
  /** pad chords as MIDI notes, one per bar, cycling */
  chords: number[][];
  /** pentatonic pluck notes (MIDI) */
  scale: number[];
  pattern: number[];
  /** pluck steps (in 1.2s units) on even / odd bars — density */
  stepsEven: number[];
  stepsOdd: number[];
  padGain: number;
  pluckGain: number;
  pluckType: OscillatorType;
  /** soft echo after each pluck (rain drops) */
  echo?: boolean;
  /** pad detune in cents for a shimmering double voice */
  detune?: number;
}

/** Six calm procedural tracks. "Tarde produtiva" is the original
 *  soundtrack; the others vary key, tempo, density and timbre. */
export const MUSIC_TRACKS: MusicTrack[] = [
  {
    id: "manha", name: "Manhã na fábrica", barDur: 4.4,
    chords: [[48, 55, 59, 64], [45, 52, 55, 60], [41, 48, 52, 57], [43, 50, 55, 59]],
    scale: [72, 74, 76, 79, 81], pattern: [0, 2, 4, 3, 1, 4, 2, 0],
    stepsEven: [0, 2], stepsOdd: [1, 3],
    padGain: 0.019, pluckGain: 0.013, pluckType: "triangle",
  },
  {
    id: "tarde", name: "Tarde produtiva", barDur: 4.8,
    chords: [[45, 48, 52, 55], [41, 45, 48, 52], [48, 52, 55, 59], [43, 47, 50, 52]],
    scale: [69, 72, 74, 76, 79], pattern: [0, 2, 4, 3, 1, 4, 2, 0],
    stepsEven: [0, 2], stepsOdd: [1, 3],
    padGain: 0.020, pluckGain: 0.013, pluckType: "triangle",
  },
  {
    id: "entardecer", name: "Entardecer dourado", barDur: 5.2,
    chords: [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 54]],
    scale: [66, 69, 71, 74, 76], pattern: [4, 2, 0, 1, 3, 2, 4, 1],
    stepsEven: [0, 2], stepsOdd: [1, 3],
    padGain: 0.020, pluckGain: 0.012, pluckType: "sine",
  },
  {
    id: "noite", name: "Noite tranquila", barDur: 6.0,
    chords: [[40, 47, 52, 54], [43, 48, 52, 59], [45, 48, 52, 55], [47, 50, 54, 57]],
    scale: [64, 67, 69, 71, 74], pattern: [0, 2, 1, 3, 2, 4, 1, 0],
    stepsEven: [1], stepsOdd: [2],
    padGain: 0.016, pluckGain: 0.011, pluckType: "sine",
  },
  {
    id: "chuva", name: "Chuva leve", barDur: 5.0,
    chords: [[41, 45, 48, 52], [45, 48, 52, 55], [50, 53, 57, 60], [48, 52, 55, 59]],
    scale: [65, 67, 69, 72, 74], pattern: [2, 0, 3, 1, 4, 2, 1, 3],
    stepsEven: [0, 1, 3], stepsOdd: [1, 2],
    padGain: 0.017, pluckGain: 0.011, pluckType: "sine", echo: true,
  },
  {
    id: "vazio", name: "Tema do vazio", barDur: 6.4,
    chords: [[33, 45, 52, 59], [41, 48, 52, 59], [36, 48, 55, 62], [43, 50, 57, 59]],
    scale: [76, 79, 81, 84], pattern: [0, 2, 1, 3, 2, 0, 3, 1],
    stepsEven: [2], stepsOdd: [],
    padGain: 0.018, pluckGain: 0.010, pluckType: "sine", detune: 5,
  },
];

export function musicTrack(id: string): MusicTrack {
  return MUSIC_TRACKS.find((t) => t.id === id) ?? MUSIC_TRACKS[1]!;
}

/** How strongly each track fits the moment. Day leans bright, night
 *  leans quiet, rain calls its own track, the endgame hears the void —
 *  but every track keeps a chance, so rotation never feels scripted. */
export function trackWeights(ctx: MusicContext): Record<string, number> {
  return {
    manha: ctx.night ? 0.35 : 1.5,
    tarde: ctx.night ? 0.6 : 1.4,
    entardecer: ctx.night ? 0.8 : 1.1,
    noite: ctx.night ? 3 : 0.45,
    chuva: ctx.rain ? 3.5 : 0.7,
    vazio: (ctx.level >= 6 ? 2.2 : 0.35) * (ctx.night ? 1.5 : 1),
  };
}

/** Weighted pick of the next track — never the one already playing,
 *  so the same track never repeats back to back. Pure/testable. */
export function pickNextTrack(
  currentId: string,
  ctx: MusicContext,
  rng: () => number = Math.random,
): string {
  const weights = trackWeights(ctx);
  const pool = MUSIC_TRACKS.filter((t) => t.id !== currentId);
  const total = pool.reduce((n, t) => n + (weights[t.id] ?? 1), 0);
  let roll = rng() * total;
  for (const t of pool) {
    roll -= weights[t.id] ?? 1;
    if (roll <= 0) return t.id;
  }
  return pool[pool.length - 1]!.id;
}

/** Mode "auto" rotates; a track id pins that favorite. Unknown modes
 *  (old saves) fall back to auto. */
export function resolveNextTrack(
  mode: string,
  currentId: string,
  ctx: MusicContext,
  rng: () => number = Math.random,
): string {
  if (MUSIC_TRACKS.some((t) => t.id === mode)) return mode;
  return pickNextTrack(currentId, ctx, rng);
}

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
  /** calm procedural soundtrack: soft pads + sparse plucks, own gain */
  musicOn = true;
  musicVolume = 0.35;
  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private nextBarAt = 0;
  /** "auto" rotates through MUSIC_TRACKS; a track id pins a favorite */
  musicMode = "auto";
  private musicCtx: MusicContext = { night: false, rain: false, level: 1 };
  private currentTrackId = "";
  private pendingTrackId: string | null = null;
  private barInTrack = 0;
  private barsLeft = 0;
  /** per-track gain so a switch can crossfade old notes out, new in */
  private trackGain: GainNode | null = null;
  onTrackChange: ((id: string, name: string) => void) | null = null;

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
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicOn ? this.musicVolume * 0.5 : 0;
      const musicFilter = this.ctx.createBiquadFilter();
      musicFilter.type = "lowpass";
      musicFilter.frequency.value = 2400;
      this.musicGain.connect(musicFilter);
      musicFilter.connect(this.master);
      this.trackGain = this.ctx.createGain();
      this.trackGain.gain.value = 1;
      this.trackGain.connect(this.musicGain);
      this.startMusic();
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

  /** Raio cósmico na Lua: estalo elétrico curto (ou zumbido suave do
   *  escudo bloqueando); volume pela distância da câmera. */
  zap(dist: number) {
    const g = distanceGain(dist, 20) * 0.09;
    if (g < 0.004) return;
    this.tone(1400, 0.09, g, "sawtooth", 220);
    this.tone(2600, 0.06, g * 0.6, "square", 500, 0.05);
    this.tone(180, 0.22, g * 0.8, "sine", 70, 0.08);
  }

  /** Buzina grave do barco partindo do porto. */
  boatHorn(dist: number) {
    const g = distanceGain(dist, 20) * 0.08;
    if (g < 0.004) return;
    this.tone(196, 0.8, g, "triangle");
    this.tone(147, 0.8, g * 0.7, "sine");
    this.tone(196, 0.55, g * 0.65, "triangle", undefined, 0.95);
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

  /** Soundtrack toggle + its own volume (master mute/volume still rule
   *  everything). Starts only once the context exists — i.e. after the
   *  first touch, per autoplay rules. `mode` is "auto" (rotation) or a
   *  favorite track id; choosing a favorite crossfades to it at once. */
  setMusic(on: boolean, volume: number, mode = "auto") {
    this.musicOn = on;
    this.musicVolume = Math.min(1, Math.max(0, volume));
    const modeChanged = mode !== this.musicMode;
    this.musicMode = mode;
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(
        on ? this.musicVolume * 0.5 : 0, this.ctx.currentTime, 0.6,
      );
      if (on) this.startMusic();
      if (on && modeChanged && MUSIC_TRACKS.some((t) => t.id === mode) && mode !== this.currentTrackId) {
        this.skipTo(mode);
      }
    }
  }

  /** World context for the rotation weights (called with the ambient
   *  update, a few times a second). */
  setMusicContext(ctx: MusicContext) {
    this.musicCtx = ctx;
  }

  currentTrack(): MusicTrack {
    return musicTrack(this.pendingTrackId ?? this.currentTrackId);
  }

  /** Manual skip: crossfade to another track right away (never the
   *  same one). Returns the incoming track's name for the toast. */
  skipTrack(): string {
    const next = pickNextTrack(this.currentTrackId, this.musicCtx);
    this.skipTo(next);
    return musicTrack(next).name;
  }

  private skipTo(id: string) {
    this.pendingTrackId = id;
    this.barsLeft = 0;
    if (this.ctx) {
      // pull the next bar close; already-scheduled notes of the old
      // track fade out under the crossfade instead of cutting off
      this.nextBarAt = Math.min(this.nextBarAt, this.ctx.currentTime + 0.25);
      if (this.musicOn && this.enabled) this.startMusic();
    }
  }

  private startMusic() {
    if (!this.ctx || !this.musicGain || this.musicTimer !== null) return;
    if (!this.currentTrackId) {
      this.currentTrackId = this.pendingTrackId
        ?? resolveNextTrack(this.musicMode, "", this.musicCtx);
      this.pendingTrackId = null;
      this.barsLeft = 8;
      this.onTrackChange?.(this.currentTrackId, musicTrack(this.currentTrackId).name);
    }
    this.nextBarAt = this.ctx.currentTime + 0.4;
    const tickMusic = () => {
      if (!this.ctx || !this.musicGain) return;
      // schedule ~1 bar ahead; when off, keep the clock honest so
      // turning it back on never bursts a backlog of notes
      while (this.nextBarAt < this.ctx.currentTime + 5) {
        if (this.musicOn && this.enabled) this.scheduleNextBar();
        else this.nextBarAt += musicTrack(this.currentTrackId).barDur;
      }
    };
    tickMusic();
    this.musicTimer = window.setInterval(tickMusic, 900);
  }

  /** Bars per play before rotating (~35–50s depending on the track). */
  private static BARS_PER_TRACK = 8;

  private scheduleNextBar() {
    if (this.barsLeft <= 0) this.switchTrackAt(this.nextBarAt);
    const track = musicTrack(this.currentTrackId);
    this.scheduleBar(track, this.barInTrack, this.nextBarAt);
    this.nextBarAt += track.barDur;
    this.barInTrack += 1;
    this.barsLeft -= 1;
  }

  /** Move to the next track at time `at` with a ~3s crossfade: the old
   *  track's gain ramps down (its last pads ring out), the new one
   *  ramps up. A pinned favorite just keeps looping, no fade. */
  private switchTrackAt(at: number) {
    const next = this.pendingTrackId
      ?? resolveNextTrack(this.musicMode, this.currentTrackId, this.musicCtx);
    this.pendingTrackId = null;
    this.barsLeft = GameAudio.BARS_PER_TRACK;
    if (next === this.currentTrackId) return;
    this.currentTrackId = next;
    this.barInTrack = 0;
    if (this.ctx && this.musicGain && this.trackGain) {
      const old = this.trackGain;
      const fresh = this.ctx.createGain();
      fresh.gain.setValueAtTime(0.0001, at);
      fresh.gain.exponentialRampToValueAtTime(1, at + 3.2);
      fresh.connect(this.musicGain);
      old.gain.cancelScheduledValues(at);
      old.gain.setValueAtTime(Math.max(old.gain.value, 0.0001), at);
      old.gain.exponentialRampToValueAtTime(0.0001, at + 3.2);
      window.setTimeout(() => old.disconnect(), 4500);
      this.trackGain = fresh;
    }
    // announce when the fade actually starts, not when scheduled
    const delay = this.ctx ? Math.max(0, (at - this.ctx.currentTime) * 1000) : 0;
    window.setTimeout(() => {
      if (this.currentTrackId === next) this.onTrackChange?.(next, musicTrack(next).name);
    }, delay);
  }

  /** One slow bar of a track: warm pad chord + sparse pentatonic
   *  plucks, all very quiet under the factory. */
  private scheduleBar(track: MusicTrack, bar: number, at: number) {
    const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const chord = track.chords[bar % track.chords.length] ?? track.chords[0]!;
    for (const midi of chord) {
      this.musicNote(mtof(midi), at, track.barDur + 0.8, track.padGain, "sine", 1.4);
      if (track.detune) {
        this.musicNote(mtof(midi), at, track.barDur + 0.8, track.padGain * 0.55, "sine", 1.8, track.detune);
      }
    }
    const steps = bar % 2 === 0 ? track.stepsEven : track.stepsOdd;
    for (const step of steps) {
      const idx = track.pattern[(bar * 2 + step) % track.pattern.length] ?? 0;
      const midi = track.scale[idx % track.scale.length] ?? 69;
      const when = at + step * 1.2 + 0.6;
      this.musicNote(mtof(midi), when, 1.8, track.pluckGain, track.pluckType, 0.03);
      if (track.echo) {
        this.musicNote(mtof(midi), when + 0.38, 1.4, track.pluckGain * 0.45, "sine", 0.03);
      }
    }
  }

  private musicNote(
    freq: number, at: number, dur: number, gain: number,
    type: OscillatorType, attack: number, detuneCents = 0,
  ) {
    if (!this.ctx || !this.trackGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    if (detuneCents) osc.detune.value = detuneCents;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + attack);
    g.gain.setTargetAtTime(0.0001, at + Math.max(attack, dur - 1.2), 0.5);
    osc.connect(g);
    g.connect(this.trackGain);
    osc.start(at);
    osc.stop(at + dur + 0.5);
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
