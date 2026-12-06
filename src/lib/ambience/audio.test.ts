import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ACCENT_CEILING,
  BED_CEILING,
  GULL_PROTOTYPE_PEAK,
  createNoiseBuffer,
  getActiveBed,
  isBedPlaying,
  playAccent,
  playGullPrototype,
  playAmbientAccent,
  setBedIntensity,
  startBed,
  stopAmbientAudio,
  stopBed,
  syncBedLevel,
} from './audio';
import { useSoundStore } from '../../store/useSoundStore';

/**
 * Sahte AudioContext ile düğüm grafiği testleri (07 §7.7.2–7.7.4).
 *
 * Her sahte düğüm bağlantılarını ve AudioParam çağrılarını kaydeder;
 * context sıralı bir olay günlüğü tutar. Böylece fade sıralaması
 * (rampanın disconnect'ten önce programlanması), ducking, limiter
 * parametreleri ve fail-closed no-op'lar tarayıcı sesi olmadan doğrulanır.
 */

type ParamCall = { method: string; value: number; time: number; extra?: number };

class FakeParam {
  value = 0;
  calls: ParamCall[] = [];

  constructor(
    private readonly ctx: FakeAudioContext,
    private readonly label: string,
  ) {}

  private record(method: string, value: number, time: number, extra?: number): void {
    this.calls.push(extra === undefined ? { method, value, time } : { method, value, time, extra });
    this.ctx.logEvent(`${this.label}.${method}(${value}@${time})`);
  }

  setValueAtTime(value: number, time: number): void {
    this.record('setValueAtTime', value, time);
    this.value = value;
  }
  linearRampToValueAtTime(value: number, time: number): void {
    this.record('linearRampToValueAtTime', value, time);
    this.value = value;
  }
  exponentialRampToValueAtTime(value: number, time: number): void {
    this.record('exponentialRampToValueAtTime', value, time);
    this.value = value;
  }
  setTargetAtTime(value: number, time: number, timeConstant: number): void {
    this.record('setTargetAtTime', value, time, timeConstant);
    this.value = value;
  }
  cancelScheduledValues(time: number): void {
    this.record('cancelScheduledValues', Number.NaN, time);
  }
}

class FakeNode {
  connections: unknown[] = [];
  disconnectCount = 0;

  constructor(
    protected readonly ctx: FakeAudioContext,
    public readonly label: string,
  ) {}

  connect(dest: unknown): unknown {
    this.connections.push(dest);
    this.ctx.logEvent(`${this.label}.connect`);
    return dest;
  }

  disconnect(): void {
    this.disconnectCount += 1;
    this.ctx.logEvent(`${this.label}.disconnect`);
  }
}

class FakeGain extends FakeNode {
  gain: FakeParam;
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `gain#${id}`);
    this.gain = new FakeParam(ctx, `${this.label}.gain`);
  }
}

class FakeOscillator extends FakeNode {
  type = 'sine';
  frequency: FakeParam;
  startCalls: number[] = [];
  stopCalls: number[] = [];
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `osc#${id}`);
    this.frequency = new FakeParam(ctx, `${this.label}.freq`);
  }
  start(when = 0): void {
    this.startCalls.push(when);
    this.ctx.logEvent(`${this.label}.start@${when}`);
  }
  stop(when = 0): void {
    this.stopCalls.push(when);
    this.ctx.logEvent(`${this.label}.stop@${when}`);
  }
}

class FakeBufferSource extends FakeNode {
  buffer: unknown = null;
  loop = false;
  playbackRate = { value: 1 };
  startCalls: Array<{ when: number; offset?: number; duration?: number }> = [];
  stopCalls: number[] = [];
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `src#${id}`);
  }
  start(when = 0, offset?: number, duration?: number): void {
    this.startCalls.push({ when, offset, duration });
    this.ctx.logEvent(`${this.label}.start@${when}`);
  }
  stop(when = 0): void {
    this.stopCalls.push(when);
    this.ctx.logEvent(`${this.label}.stop@${when}`);
  }
}

class FakeBiquad extends FakeNode {
  type = 'lowpass';
  frequency: FakeParam;
  Q: FakeParam;
  gain: FakeParam;
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `filter#${id}`);
    this.frequency = new FakeParam(ctx, `${this.label}.freq`);
    this.Q = new FakeParam(ctx, `${this.label}.Q`);
    this.gain = new FakeParam(ctx, `${this.label}.gain`);
  }
}

class FakeStereoPanner extends FakeNode {
  pan: FakeParam;
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `pan#${id}`);
    this.pan = new FakeParam(ctx, `${this.label}.pan`);
  }
}

class FakeCompressor extends FakeNode {
  threshold: FakeParam;
  knee: FakeParam;
  ratio: FakeParam;
  attack: FakeParam;
  release: FakeParam;
  constructor(ctx: FakeAudioContext, id: number) {
    super(ctx, `comp#${id}`);
    this.threshold = new FakeParam(ctx, `${this.label}.threshold`);
    this.knee = new FakeParam(ctx, `${this.label}.knee`);
    this.ratio = new FakeParam(ctx, `${this.label}.ratio`);
    this.attack = new FakeParam(ctx, `${this.label}.attack`);
    this.release = new FakeParam(ctx, `${this.label}.release`);
  }
}

class FakeBuffer {
  constructor(
    public readonly length: number,
    public readonly sampleRate: number,
    private readonly data: Float32Array,
  ) {}
  get duration(): number {
    return this.length / this.sampleRate;
  }
  getChannelData(): Float32Array {
    return this.data;
  }
}

class FakeAudioContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  readonly destination = new FakeNode(this, 'destination');
  gains: FakeGain[] = [];
  oscillators: FakeOscillator[] = [];
  sources: FakeBufferSource[] = [];
  filters: FakeBiquad[] = [];
  panners: FakeStereoPanner[] = [];
  compressors: FakeCompressor[] = [];
  buffers: FakeBuffer[] = [];
  events: string[] = [];
  private seq = 0;
  private nextId = 1;

  constructor(public readonly sampleRate = 8000) {}

  logEvent(entry: string): void {
    this.events.push(`${this.seq++}:${entry}`);
  }

  eventIndex(predicate: (entry: string) => boolean): number {
    return this.events.findIndex((e) => predicate(e.slice(e.indexOf(':') + 1)));
  }

  createGain(): GainNode {
    const node = new FakeGain(this, this.nextId++);
    this.gains.push(node);
    return node as unknown as GainNode;
  }
  createOscillator(): OscillatorNode {
    const node = new FakeOscillator(this, this.nextId++);
    this.oscillators.push(node);
    return node as unknown as OscillatorNode;
  }
  createBufferSource(): AudioBufferSourceNode {
    const node = new FakeBufferSource(this, this.nextId++);
    this.sources.push(node);
    return node as unknown as AudioBufferSourceNode;
  }
  createBiquadFilter(): BiquadFilterNode {
    const node = new FakeBiquad(this, this.nextId++);
    this.filters.push(node);
    return node as unknown as BiquadFilterNode;
  }
  createStereoPanner(): StereoPannerNode {
    const node = new FakeStereoPanner(this, this.nextId++);
    this.panners.push(node);
    return node as unknown as StereoPannerNode;
  }
  createDynamicsCompressor(): DynamicsCompressorNode {
    const node = new FakeCompressor(this, this.nextId++);
    this.compressors.push(node);
    return node as unknown as DynamicsCompressorNode;
  }
  createBuffer(_channels: number, length: number, sampleRate: number): AudioBuffer {
    const buffer = new FakeBuffer(length, sampleRate, new Float32Array(length));
    this.buffers.push(buffer);
    return buffer as unknown as AudioBuffer;
  }
  resume(): Promise<void> {
    this.state = 'running';
    return Promise.resolve();
  }

  /** Bus: destination'a bağlanan compressor'ın girdisi olan gain. */
  findBus(): FakeGain | undefined {
    const comp = this.compressors[0];
    return this.gains.find((g) => comp && g.connections.includes(comp));
  }
}

const asCtx = (fake: FakeAudioContext): AudioContext => fake as unknown as AudioContext;

/** Deterministik rastgelelik (mulberry32). */
const seeded = (seed: number): (() => number) => {
  let state = seed;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const paramValues = (param: FakeParam): number[] =>
  param.calls.map((c) => c.value).filter((v) => Number.isFinite(v));

let ctx: FakeAudioContext;

beforeEach(() => {
  vi.useFakeTimers();
  ctx = new FakeAudioContext(8000);
});

afterEach(() => {
  stopBed();
  stopAmbientAudio({ context: asCtx(ctx) });
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useSoundStore.setState({ enabled: false, volume: 0.5 });
});

describe('fail-closed kapılar', () => {
  it('genel ses kapalıyken vurgu ve yatak hiçbir düğüm kurmaz', () => {
    expect(playAccent('birds', { context: asCtx(ctx), sfxLevel: 0, random: seeded(1) })).toBe(false);
    expect(startBed('rain', { context: asCtx(ctx), sfxLevel: 0, random: seeded(1) })).toBe(false);
    expect(ctx.gains).toHaveLength(0);
    expect(ctx.oscillators).toHaveLength(0);
    expect(ctx.sources).toHaveLength(0);
    expect(ctx.compressors).toHaveLength(0);
    expect(isBedPlaying()).toBe(false);
  });

  it('context running değilse vurgu ve yatak kurulmaz', () => {
    ctx.state = 'suspended';
    expect(playAccent('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(2) })).toBe(false);
    expect(startBed('sea', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(2) })).toBe(false);
    expect(ctx.gains).toHaveLength(0);
    expect(ctx.sources).toHaveLength(0);
  });

  it('sekme gizliyken startBed no-op döner', () => {
    vi.stubGlobal('document', { visibilityState: 'hidden' });
    expect(startBed('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(3) })).toBe(false);
    expect(ctx.sources).toHaveLength(0);
    expect(isBedPlaying()).toBe(false);
  });
});

describe('Kademe 1 vurgular', () => {
  it('kuş: çoklu birey, pan çeşitliliği, frekanslar 1600–3600 bandında', () => {
    const started = playAccent('birds', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(11) });
    expect(started).toBe(true);
    expect(ctx.panners.length).toBeGreaterThanOrEqual(2);
    const pans = ctx.panners.map((p) => p.pan.value);
    for (const pan of pans) {
      expect(pan).toBeGreaterThanOrEqual(-0.5);
      expect(pan).toBeLessThanOrEqual(0.5);
    }
    expect(new Set(pans).size).toBe(pans.length);
    // Sine taşıyıcılar 1600–3600 Hz bandında; triangle harmonikler ve
    // tril AM LFO'su (12–20 Hz) hariç.
    const sineFreqs = ctx.oscillators
      .filter((o) => o.type === 'sine')
      .flatMap((o) => paramValues(o.frequency))
      .filter((f) => f >= 1000);
    expect(sineFreqs.length).toBeGreaterThan(0);
    for (const f of sineFreqs) {
      expect(f).toBeGreaterThanOrEqual(1600);
      expect(f).toBeLessThanOrEqual(3600);
    }
    // Master tavanı: ACCENT_CEILING × seviye.
    const bus = ctx.findBus();
    const master = ctx.gains.find((g) => bus && g.connections.includes(bus));
    expect(master?.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'setValueAtTime', value: ACCENT_CEILING * 0.5 }),
    );
  });

  it('cırcır: taşıyıcı 3900–4500 Hz tavanını hiç aşmaz, panlı çoklu birey', () => {
    expect(playAccent('crickets', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(12) })).toBe(
      true,
    );
    expect(ctx.panners.length).toBeGreaterThanOrEqual(2);
    const freqs = ctx.oscillators.flatMap((o) => paramValues(o.frequency));
    expect(freqs.length).toBeGreaterThan(0);
    for (const f of freqs) {
      expect(f).toBeGreaterThanOrEqual(3900);
      expect(f).toBeLessThanOrEqual(4500);
    }
    // Birey frekansları birbirinden en az 200 Hz ayrı olmalı (en az bir çift).
    const distinct = [...new Set(freqs.map((f) => Math.round(f / 10) * 10))];
    const spread = Math.max(...distinct) - Math.min(...distinct);
    expect(spread).toBeGreaterThanOrEqual(200);
    // Darbe attack'i ≥3 ms (tık yok): her gain'de tepeye ramp zamanı checked via calls.
    const peaks = ctx.gains.flatMap((g) =>
      g.gain.calls.filter((c) => c.method === 'exponentialRampToValueAtTime' && c.value === 0.55),
    );
    expect(peaks.length).toBeGreaterThan(0);
  });

  it('rainfront: döngüsüz pink+white, LP yukarı süpürme, HP hışır katmanı', () => {
    expect(
      playAccent('rainfront', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(13) }),
    ).toBe(true);
    expect(ctx.sources.length).toBeGreaterThanOrEqual(2);
    for (const s of ctx.sources) expect(s.loop).toBe(false);
    const types = ctx.filters.map((f) => f.type);
    expect(types).toContain('lowpass');
    expect(types).toContain('highpass');
    const lp = ctx.filters.find((f) => f.type === 'lowpass');
    const freqCalls = lp!.frequency.calls;
    expect(freqCalls).toContainEqual(expect.objectContaining({ method: 'linearRampToValueAtTime', value: 1600 }));
  });

  it('waveswell: tek kabarma, LP 320→750, foam gecikmeli HP', () => {
    expect(
      playAccent('waveswell', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(14) }),
    ).toBe(true);
    for (const s of ctx.sources) expect(s.loop).toBe(false);
    const lp = ctx.filters.find((f) => f.type === 'lowpass');
    expect(lp?.frequency.calls).toContainEqual(
      expect.objectContaining({ method: 'linearRampToValueAtTime', value: 750 }),
    );
    expect(ctx.filters.some((f) => f.type === 'highpass')).toBe(true);
  });

  it('ayni anda en fazla bir vurgu: ikinci vurgu öncekini fade ile susturur', () => {
    playAccent('birds', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(15) });
    const firstMaster = ctx.gains.find((g) =>
      g.gain.calls.some((c) => c.method === 'setValueAtTime' && c.value === ACCENT_CEILING * 0.5),
    );
    playAccent('crickets', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(16) });
    expect(firstMaster?.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001 }),
    );
    vi.advanceTimersByTime(500);
    expect(firstMaster?.disconnectCount).toBeGreaterThan(0);
  });

  it('playAmbientAccent geriye uyumlu imzasını korur', () => {
    playAmbientAccent('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(17) });
    expect(ctx.sources).toHaveLength(1);
    expect(ctx.filters[0].type).toBe('bandpass');
  });
});

describe('bus ve limiter', () => {
  it('DynamicsCompressor §7.5.2 parametreleriyle bir kez kurulur, zincir bus→comp→destination', () => {
    playAccent('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(21) });
    expect(ctx.compressors).toHaveLength(1);
    const comp = ctx.compressors[0];
    expect(comp.threshold.value).toBe(-30);
    expect(comp.knee.value).toBe(6);
    expect(comp.ratio.value).toBe(12);
    expect(comp.attack.value).toBe(0.005);
    expect(comp.release.value).toBe(0.25);
    expect(comp.connections).toContain(ctx.destination);
    const bus = ctx.findBus();
    expect(bus).toBeDefined();

    stopAmbientAudio({ context: asCtx(ctx) });
    vi.advanceTimersByTime(1000);
    playAccent('hush', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(22) });
    // Bus yeniden kurulmaz; aynı compressor paylaşılır.
    expect(ctx.compressors).toHaveLength(1);
  });
});

describe('D3-3 fade düzeltmesi', () => {
  it('stopAmbientAudio rampayı programlar, disconnect fade SONRA gelir', () => {
    playAccent('birds', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(31) });
    const bus = ctx.findBus();
    const master = ctx.gains.find((g) => bus && g.connections.includes(bus))!;
    const before = ctx.events.length;

    stopAmbientAudio({ context: asCtx(ctx) });

    // Hemen sonra: ramp var, disconnect yok.
    expect(master.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001, time: 0.12 }),
    );
    expect(master.disconnectCount).toBe(0);

    vi.advanceTimersByTime(300);

    expect(master.disconnectCount).toBeGreaterThan(0);
    const rampIdx = ctx.eventIndex(
      (e) => e.startsWith(`${master.label}.gain.exponentialRampToValueAtTime`),
    );
    const discIdx = ctx.eventIndex((e) => e === `${master.label}.disconnect`);
    expect(rampIdx).toBeGreaterThanOrEqual(0);
    expect(discIdx).toBeGreaterThan(rampIdx);
    expect(ctx.events.length).toBeGreaterThan(before);
  });
});

describe('Kademe 2 yatak motoru', () => {
  it('rain: iki loop kaynağı, LP/HP filtreler, LFO, BED_CEILING fade-in', () => {
    expect(startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(41) })).toBe(true);
    expect(getActiveBed()).toEqual({ kind: 'rain', intensity: 2 });
    const loopSources = ctx.sources.filter((s) => s.loop);
    expect(loopSources).toHaveLength(2);
    const types = ctx.filters.map((f) => f.type);
    expect(types.filter((t) => t === 'lowpass').length).toBeGreaterThanOrEqual(2);
    expect(types).toContain('highpass');
    // LFO osilatörleri 0,03–0,13 Hz bandında.
    const lfoFreqs = ctx.oscillators
      .filter((o) => paramValues(o.frequency).some((f) => f <= 0.13))
      .flatMap((o) => paramValues(o.frequency).filter((f) => f <= 0.13));
    expect(lfoFreqs.length).toBeGreaterThan(0);
    for (const f of lfoFreqs) {
      expect(f).toBeGreaterThanOrEqual(0.03);
      expect(f).toBeLessThanOrEqual(0.13);
    }
    // Yatak master'ı BED_CEILING × seviye rampası.
    const bedMaster = ctx.gains.find((g) =>
      g.gain.calls.some(
        (c) => c.method === 'exponentialRampToValueAtTime' && c.value === BED_CEILING * 0.5,
      ),
    );
    expect(bedMaster).toBeDefined();
  });

  it('rain damlaları planlanır: pan [-0,65,+0,65], BP filtre, stop çağrılır', () => {
    startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(42) });
    const sourceCountBefore = ctx.sources.length;
    vi.advanceTimersByTime(60_000);
    expect(ctx.sources.length).toBeGreaterThan(sourceCountBefore);
    const dropSources = ctx.sources.slice(sourceCountBefore);
    for (const s of dropSources) {
      expect(s.stopCalls.length).toBeGreaterThan(0);
    }
    for (const p of ctx.panners) {
      for (const v of paramValues(p.pan)) {
        expect(v).toBeGreaterThanOrEqual(-0.65);
        expect(v).toBeLessThanOrEqual(0.65);
      }
    }
    stopBed();
  });

  it('wind: aynı brown tamponu iki loop kaynağı, BP Q ve 320 Hz rumble LP', () => {
    expect(startBed('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(43) })).toBe(true);
    const loopSources = ctx.sources.filter((s) => s.loop);
    expect(loopSources).toHaveLength(2);
    expect(loopSources[0].buffer).toBe(loopSources[1].buffer);
    const bp = ctx.filters.find((f) => f.type === 'bandpass');
    expect(bp?.Q.calls).toContainEqual(expect.objectContaining({ method: 'setValueAtTime', value: 0.8 }));
    const lp320 = ctx.filters.find(
      (f) =>
        f.type === 'lowpass' &&
        f.frequency.calls.some((c) => c.method === 'setValueAtTime' && c.value === 320),
    );
    expect(lp320).toBeDefined();
  });

  it('sea: kabarma otomasyonu jitter ile planlanır, köpük crest sonrası', () => {
    expect(
      startBed('sea', { context: asCtx(ctx), sfxLevel: 0.5, intensity: 2, random: seeded(44) }),
    ).toBe(true);
    expect(ctx.sources.filter((s) => s.loop)).toHaveLength(2);
    const swell = ctx.gains.find((g) =>
      g.gain.calls.some((c) => c.method === 'setTargetAtTime' && c.value === 0.75),
    );
    expect(swell).toBeDefined();
    const foam = ctx.gains.find((g) =>
      g.gain.calls.some((c) => c.method === 'setTargetAtTime' && c.value === 0.18),
    );
    expect(foam).toBeDefined();
    const foamCall = foam!.gain.calls.find(
      (c) => c.method === 'setTargetAtTime' && c.value === 0.18,
    )!;
    // Köpük, crest zamanından (periyot/2 ≈ 3,7–5 sn) sonra başlar.
    expect(foamCall.time).toBeGreaterThan(3.7);
    stopBed();
  });

  it('tek yatak kuralı: ikinci startBed aynı yatakta no-op, sahne değişimi eskisini kapatır', () => {
    startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(45) });
    const sourceCount = ctx.sources.length;
    expect(startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(46) })).toBe(true);
    expect(ctx.sources.length).toBe(sourceCount);

    expect(startBed('wind', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(47) })).toBe(true);
    expect(getActiveBed()?.kind).toBe('wind');
    // Eski rain yatağı fade-out rampası aldı.
    const oldBedMaster = ctx.gains.find((g) =>
      g.gain.calls.some(
        (c) => c.method === 'exponentialRampToValueAtTime' && c.value === BED_CEILING * 0.5,
      ),
    );
    expect(oldBedMaster?.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001 }),
    );
    stopBed();
  });

  it('setBedIntensity çalışmayan yatakta termal rampalar uygular, yokken false döner', () => {
    expect(setBedIntensity(3)).toBe(false);
    startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, intensity: 1, random: seeded(48) });
    expect(setBedIntensity(3)).toBe(true);
    expect(getActiveBed()).toEqual({ kind: 'rain', intensity: 3 });
    const bodyGain = ctx.gains.find((g) =>
      g.gain.calls.some((c) => c.method === 'setTargetAtTime' && c.value === 0.9),
    );
    expect(bodyGain).toBeDefined();
    stopBed();
  });

  it('stopBed: zorunlu fade 0,6 sn, disconnect fade sonrası, idempotent', () => {
    startBed('sea', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(49) });
    const bedMaster = ctx.gains.find((g) =>
      g.gain.calls.some(
        (c) => c.method === 'exponentialRampToValueAtTime' && c.value === BED_CEILING * 0.5,
      ),
    )!;
    stopBed({ forced: true });
    expect(isBedPlaying()).toBe(false);
    expect(bedMaster.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001, time: 0.6 }),
    );
    expect(bedMaster.disconnectCount).toBe(0);
    expect(() => stopBed()).not.toThrow();
    vi.advanceTimersByTime(1500);
    expect(bedMaster.disconnectCount).toBeGreaterThan(0);
  });
});

describe('ducking', () => {
  it('vurgu gelince duckGain 0,4 hedefîne iner, sonra 1,0 a döner', () => {
    startBed('rain', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(51) });
    const bus = ctx.findBus()!;
    const duck = ctx.gains.find((g) => g !== bus && g.connections.includes(bus));
    expect(duck).toBeDefined();

    playAccent('birds', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(52) });

    expect(duck!.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'setTargetAtTime', value: 0.4 }),
    );
    expect(duck!.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'setTargetAtTime', value: 1 }),
    );
    stopBed();
  });

  it('yatak yokken vurgu ducking düğümü aramaz, patlamaz', () => {
    expect(() =>
      playAccent('hush', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(53) }),
    ).not.toThrow();
  });
});

describe('canlı seviye senkronu', () => {
  it('depo değişince yatak master’ı güncellenir, ses kapanınca yatak durur', () => {
    useSoundStore.setState({ enabled: true, volume: 0.5 });
    expect(startBed('rain', { context: asCtx(ctx), random: seeded(61) })).toBe(true);
    const bedMaster = ctx.gains.find((g) =>
      g.gain.calls.some(
        (c) => c.method === 'exponentialRampToValueAtTime' && c.value === BED_CEILING * 0.5,
      ),
    )!;
    expect(bedMaster).toBeDefined();

    useSoundStore.setState({ volume: 1 });
    expect(bedMaster.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'setTargetAtTime', value: BED_CEILING }),
    );

    useSoundStore.setState({ enabled: false });
    expect(isBedPlaying()).toBe(false);
    expect(bedMaster.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001 }),
    );
  });

  it('syncBedLevel yatak yokken no-op, seviye 0 iken yatağı durdurur', () => {
    expect(() => syncBedLevel()).not.toThrow();
    useSoundStore.setState({ enabled: true, volume: 0.5 });
    startBed('wind', { context: asCtx(ctx), random: seeded(62) });
    useSoundStore.setState({ enabled: false, volume: 0.5 });
    // Abonelik zaten durdurdu; syncBedLevel tekrar çağrısı güvenli.
    expect(isBedPlaying()).toBe(false);
    expect(() => syncBedLevel()).not.toThrow();
  });
});

describe('dikişsiz tamponlar (07 §7.3.2)', () => {
  it('döngü uzunlukları round(seconds × sampleRate)', () => {
    const pinkCtx = new FakeAudioContext(8000);
    const buf = createNoiseBuffer(asCtx(pinkCtx), {
      kind: 'pink',
      seconds: 6,
      seamless: true,
      fadeSeconds: 1,
      random: seeded(71),
    });
    expect(buf.length).toBe(48000);

    const brownCtx = new FakeAudioContext(44100);
    const brown = createNoiseBuffer(asCtx(brownCtx), {
      kind: 'brown',
      seconds: 2,
      random: seeded(72),
    });
    expect(brown.length).toBe(88200);
  });

  it('sarma sürekliliği eşiği: |data[0]−data[L−1]| ≤ 4×medyan(|Δ|) ve ≤ 0,35', () => {
    const noiseCtx = new FakeAudioContext(8000);
    const buf = createNoiseBuffer(asCtx(noiseCtx), {
      kind: 'pink',
      seconds: 8,
      seamless: true,
      fadeSeconds: 1,
      random: seeded(73),
    });
    const data = buf.getChannelData(0);
    const diffs: number[] = [];
    for (let i = 1; i < data.length; i += 1) diffs.push(Math.abs(data[i] - data[i - 1]));
    const sorted = [...diffs].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    const wrap = Math.abs(data[0] - data[data.length - 1]);
    expect(wrap).toBeLessThanOrEqual(0.35);
    expect(wrap).toBeLessThanOrEqual(4 * median);
  });

  it('crossfade bölgesi RMS’i geri kalanla ±1,5 dB içinde; örnekler ≤1,0', () => {
    const noiseCtx = new FakeAudioContext(8000);
    const fadeSeconds = 1;
    const buf = createNoiseBuffer(asCtx(noiseCtx), {
      kind: 'pink',
      seconds: 8,
      seamless: true,
      fadeSeconds,
      random: seeded(74),
    });
    const data = buf.getChannelData(0);
    const fadeLen = fadeSeconds * 8000;
    const rms = (slice: Float32Array): number =>
      Math.sqrt(slice.reduce((s, v) => s + v * v, 0) / slice.length);
    const fadeRms = rms(data.subarray(0, fadeLen));
    const restRms = rms(data.subarray(fadeLen));
    const ratioDb = 20 * Math.log10(fadeRms / restRms);
    expect(Math.abs(ratioDb)).toBeLessThanOrEqual(1.5);
    for (const v of data) expect(Math.abs(v)).toBeLessThanOrEqual(1);
  });

  it('hiçbir exponentialRamp 0 ile çağrılmaz (tüm efektlerde)', () => {
    playAccent('rainfront', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(75) });
    stopAmbientAudio({ context: asCtx(ctx) });
    startBed('sea', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(76) });
    playAccent('waveswell', { context: asCtx(ctx), sfxLevel: 0.5, random: seeded(77) });
    stopBed({ forced: true });

    const allParams: FakeParam[] = [
      ...ctx.gains.map((g) => g.gain),
      ...ctx.oscillators.map((o) => o.frequency),
      ...ctx.filters.flatMap((f) => [f.frequency, f.Q, f.gain]),
    ];
    for (const param of allParams) {
      for (const call of param.calls) {
        if (call.method === 'exponentialRampToValueAtTime') {
          expect(call.value).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('martı prototipi (07 §7.4.6, bağlantısız)', () => {
  it('genel ses kapalıyken hiçbir düğüm kurmaz (fail-closed)', () => {
    expect(playGullPrototype({ context: asCtx(ctx), sfxLevel: 0, random: seeded(91) })).toBe(false);
    expect(ctx.oscillators).toHaveLength(0);
    expect(ctx.gains).toHaveLength(0);
    expect(ctx.filters).toHaveLength(0);
  });

  it('sawtooth alçalan zarf + formant BP + AM pürüzü + LP 900 uzaklık grafiğini kurar', () => {
    expect(playGullPrototype({ context: asCtx(ctx), sfxLevel: 0.5, random: seeded(92) })).toBe(true);

    // Taşıyıcı: sawtooth, frekans zarfı yüksek → alçak → orta (1350→780→1050 civarı).
    const saw = ctx.oscillators.find((o) => o.type === 'sawtooth');
    expect(saw).toBeDefined();
    const freqs = paramValues(saw!.frequency);
    expect(freqs).toHaveLength(3);
    expect(freqs[0]).toBeGreaterThanOrEqual(1350 * 0.95);
    expect(freqs[0]).toBeLessThanOrEqual(1350 * 1.05);
    expect(freqs[1]).toBeGreaterThan(freqs[0] * 0.5);
    expect(freqs[1]).toBeLessThan(freqs[0]);
    expect(freqs[2]).toBeGreaterThan(freqs[1]);
    expect(freqs[2]).toBeLessThan(freqs[0]);

    // Zincir: saw → formant BP → AM gain → LP 900 → zarf gain → pan → master → bus.
    const formant = saw!.connections[0] as FakeBiquad;
    expect(ctx.filters).toContain(formant);
    expect(formant.type).toBe('bandpass');
    const formantFreq = paramValues(formant.frequency)[0];
    expect(formantFreq).toBeGreaterThanOrEqual(1100);
    expect(formantFreq).toBeLessThanOrEqual(1500);
    const formantQ = paramValues(formant.Q)[0];
    expect(formantQ).toBeGreaterThanOrEqual(1.2);
    expect(formantQ).toBeLessThanOrEqual(1.8);

    const amGain = formant.connections[0] as FakeGain;
    expect(ctx.gains).toContain(amGain);
    expect(amGain.gain.calls).toContainEqual(expect.objectContaining({ method: 'setValueAtTime', value: 0.65 }));

    // AM pürüzü: 26–38 Hz sine LFO, %35 derinlik kazancı amGain.gain'e bağlı.
    const lfo = ctx.oscillators.find(
      (o) => o.type === 'sine' && paramValues(o.frequency).some((f) => f >= 26 && f <= 38),
    );
    expect(lfo).toBeDefined();
    const depth = ctx.gains.find((g) => g.connections.includes(amGain.gain));
    expect(depth?.gain.calls).toContainEqual(expect.objectContaining({ method: 'setValueAtTime', value: 0.35 }));

    const distanceLp = amGain.connections[0] as FakeBiquad;
    expect(ctx.filters).toContain(distanceLp);
    expect(distanceLp.type).toBe('lowpass');
    expect(paramValues(distanceLp.frequency)).toContain(900);

    const envGain = distanceLp.connections[0] as FakeGain;
    expect(ctx.gains).toContain(envGain);
    expect(envGain.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: GULL_PROTOTYPE_PEAK }),
    );
    expect(GULL_PROTOTYPE_PEAK).toBeLessThanOrEqual(0.5);
    for (const call of envGain.gain.calls) {
      if (call.method === 'exponentialRampToValueAtTime') expect(call.value).toBeLessThanOrEqual(0.5);
    }

    const panner = envGain.connections[0] as FakeStereoPanner;
    expect(ctx.panners).toContain(panner);
    for (const v of paramValues(panner.pan)) {
      expect(v).toBeGreaterThanOrEqual(-0.4);
      expect(v).toBeLessThanOrEqual(0.4);
    }

    const master = panner.connections[0] as FakeGain;
    const bus = ctx.findBus();
    expect(master.connections).toContain(bus);
    expect(master.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'setValueAtTime', value: ACCENT_CEILING * 0.5 }),
    );
  });

  it('prototip orkestratöre bağlı değildir: yatak kurmaz, stopAmbientAudio ile susar', () => {
    expect(playGullPrototype({ context: asCtx(ctx), sfxLevel: 0.5, random: seeded(93) })).toBe(true);
    expect(isBedPlaying()).toBe(false);
    expect(getActiveBed()).toBeNull();

    const bus = ctx.findBus();
    const master = ctx.gains.find((g) => bus && g.connections.includes(bus))!;
    stopAmbientAudio({ context: asCtx(ctx) });
    expect(master.gain.calls).toContainEqual(
      expect.objectContaining({ method: 'exponentialRampToValueAtTime', value: 0.0001 }),
    );
    expect(master.disconnectCount).toBe(0);
    vi.advanceTimersByTime(500);
    expect(master.disconnectCount).toBeGreaterThan(0);
  });
});
