import { getSoundContext } from '../gentleAudio';
import { currentSfxLevel, useSoundStore } from '../../store/useSoundStore';
import type { AmbientAccent } from './season';

/**
 * Mevsimsel ambiyans sesleri — iki katman:
 *
 * 1. **Vurgular (accent)** — tek seferlik, kısa, döngüsüz (mevcut sözleşme).
 *    `birds`, `crickets`, `wind`, `hush` + genişletilmiş `rainfront`,
 *    `waveswell`. Bkz. `docs/weather-theme/07-audio-effects.md` §7.4.
 * 2. **Yatak (bed)** — bilinçli ve sınırlı istisna: ayrı opt-in ile başlayan,
 *    dikişsiz prosedürel döngülü **tek** sürekli yatak (`rain` / `sea` /
 *    `wind`). Yatak hangi sahnenin çalacağına **kendisi karar vermez**;
 *    başlatma kararı orkestratöründür (üç kapı: genel ses + yatak opt-in +
 *    aktivasyon/görünürlük/rota). Motor yalnızca kapıları denetler:
 *    genel ses kapalıyken veya context `running` değilken `startBed`
 *    hiçbir düğüm kurmaz (fail-closed).
 *
 * Lisans: Seslerin hiçbiri kayıt değildir. Hepsi Web Audio osilatörleri ve
 * tarayıcıda üretilen gürültüyle sentezlenir; üçüncü taraf ses dosyası yoktur.
 *
 * Otomatik oynatma: `currentSfxLevel()` genel ses tercihi kapalıyken 0 döner,
 * ayrıca AudioContext `running` değilse hiçbir düğüm kurulmaz. Yani kullanıcı
 * etkileşimi olmadan tek bir örnek bile çalmaz.
 *
 * Test edilebilirlik: `playAccent`/`startBed` seçenekleri sahte bir
 * `AudioContext`, sabit ses seviyesi ve tohumlu `random` kabul eder
 * (07 §7.7.2 sahte-context deseni). Üretim çağrıları bunları vermez.
 */

/** Vurgu tavanı — UI çanından (0.085) belirgin biçimde düşük. */
export const ACCENT_CEILING = 0.05;

/**
 * Yatak tavanı — vurgu tavanından ayrı ve daha düşük (07 §7.5.2).
 * Sürekli sesin algılanan enerjisi vurgudan büyüktür; yatak alçak tavandan başlar.
 */
export const BED_CEILING = 0.03;

/** Yatak döngü tamponlarının uzunluğu (saniye). 24 sn, 6–12 sn dalga periyotlarının tam katıdır. */
export const BED_LOOP_SECONDS = 24;

/** Bir vurgunun en uzun süresi (güvenlik ağı). */
const MAX_ACCENT_SECONDS = 6;

/** Vurgu iptal fade'i (saniye); koparma bundan SONRA yapılır (D3-3 düzeltmesi). */
const ACCENT_STOP_FADE_SECONDS = 0.12;

/** Vurgu çalarken yatağın kısılma hedefi (07 §7.5.3). */
const DUCK_TARGET = 0.4;

/** Kasıtlı yatak kapatma fade'i (saniye). */
const BED_RELEASE_SECONDS = 1.8;

/** Zorunlu yatak durdurma fade'i — gizli sekme / duraklatılan rota / ses kapatma (07 §7.5.4). */
const BED_FORCED_FADE_SECONDS = 0.6;

/** Sahne değişiminde eski yatağın release süresi (07 §7.5.4). */
const BED_SCENE_RELEASE_SECONDS = 2.5;

/** Yatak açılış fade-in varsayılanı (saniye). */
const BED_FADE_IN_SECONDS = 3;

type TimerHandle = ReturnType<typeof setTimeout>;

/** Tarayıcıda `window.setTimeout`, test ortamında küresel zamanlayıcı. */
const later = (ms: number, fn: () => void): TimerHandle =>
  setTimeout(fn, Math.max(0, ms));

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

const clampSample = (value: number): number => Math.min(1, Math.max(-1, value));

/* ── Gürültü tamponları (07 §7.3) ───────────────────────────────────────── */

export type NoiseKind = 'white' | 'pink' | 'brown';

export interface CreateNoiseBufferOptions {
  kind: NoiseKind;
  seconds: number;
  /** true ise döngü dikişi equal-power crossfade ile pişirilir (§7.3.2). */
  seamless?: boolean;
  /** Dikiş crossfade uzunluğu (saniye); varsayılan türe göre seçilir. */
  fadeSeconds?: number;
  /** Varsayılan `Math.random`; testte tohumlu verilir. */
  random?: () => number;
}

const DEFAULT_SEAM_FADE_SECONDS: Record<NoiseKind, number> = {
  white: 2,
  pink: 3,
  brown: 2.5,
};

/**
 * Prosedürel gürültü tamponu üretir.
 *
 * - `pink`: Paul Kellett yaklaşıklığı (6 kutuplu filtre dizisi).
 * - `brown`: mevcut formül aynen korunur (`last=(last+0.02*white)/1.02`, çıkış `*3.2`).
 * - `seamless`: L+F örnek üretilir, ilk F örnek equal-power (sin/cos) ile
 *   `data[k]*sin + data[L+k]*cos` biçiminde karıştırılıp ilk L örneğe kırpılır.
 *   Böylece `loop=true` kaynağı dikiş tıkı üretmez (§7.3.2).
 */
export const createNoiseBuffer = (
  audio: AudioContext,
  opts: CreateNoiseBufferOptions,
): AudioBuffer => {
  const { kind, seconds, seamless = false, random = Math.random } = opts;
  const sampleRate = audio.sampleRate;
  const length = Math.max(1, Math.round(seconds * sampleRate));
  const fadeLength = seamless
    ? Math.min(
        length - 1,
        Math.max(
          1,
          Math.round((opts.fadeSeconds ?? DEFAULT_SEAM_FADE_SECONDS[kind]) * sampleRate),
        ),
      )
    : 0;
  const total = length + fadeLength;
  const raw = new Float32Array(total);

  // Paul Kellett pink noise iç durumu.
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let last = 0;

  for (let i = 0; i < total; i += 1) {
    const white = random() * 2 - 1;
    let out: number;
    if (kind === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      out = (b0 + b1 + b2 + b3 + b4 + b5 + white * 0.5362) * 0.11;
    } else if (kind === 'brown') {
      last = (last + 0.02 * white) / 1.02;
      out = last * 3.2;
    } else {
      out = white;
    }
    raw[i] = clampSample(out);
  }

  if (fadeLength > 0) {
    for (let k = 0; k < fadeLength; k += 1) {
      const w = (k / fadeLength) * (Math.PI / 2);
      raw[k] = clampSample(raw[k] * Math.sin(w) + raw[length + k] * Math.cos(w));
    }
  }

  const buffer = audio.createBuffer(1, length, sampleRate);
  buffer.getChannelData(0).set(raw.subarray(0, length));
  return buffer;
};

/** Tür bazında döngü tamponu önbelleği (context başına; en çok birkaç tampon). */
const bufferCaches = new WeakMap<AudioContext, Map<string, AudioBuffer>>();

const getLoopBuffer = (
  audio: AudioContext,
  kind: NoiseKind,
  seconds: number,
  fadeSeconds: number,
  random: () => number,
): AudioBuffer => {
  let cache = bufferCaches.get(audio);
  if (!cache) {
    cache = new Map();
    bufferCaches.set(audio, cache);
  }
  const key = `${kind}:${seconds}:${fadeSeconds}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const buffer = createNoiseBuffer(audio, { kind, seconds, seamless: true, fadeSeconds, random });
  cache.set(key, buffer);
  return buffer;
};

/* ── Ortak ambiyans bus + limiter (07 §7.5.2) ───────────────────────────── */

interface AmbienceBus {
  bus: GainNode;
  compressor: DynamicsCompressorNode;
}

const buses = new WeakMap<AudioContext, AmbienceBus>();

/**
 * Ambiyans bus'u: `bus → DynamicsCompressor → destination`.
 * Compressor bir güvenlik limiter'ıdır (07 §7.5.2): threshold −30 dBFS,
 * knee 6 dB, ratio 12, attack 5 ms, release 250 ms. Normal programın
 * altında kalır; yalnızca iç kazanç taşmalarında devreye girer.
 * UI motifleri (gentleAudio) ayrı yoldan sürmeye devam eder.
 */
const ensureBus = (audio: AudioContext): AmbienceBus => {
  const hit = buses.get(audio);
  if (hit) return hit;

  const bus = audio.createGain();
  const compressor = audio.createDynamicsCompressor();
  compressor.threshold.value = -30;
  compressor.knee.value = 6;
  compressor.ratio.value = 12;
  compressor.attack.value = 0.005;
  compressor.release.value = 0.25;

  bus.connect(compressor);
  compressor.connect(audio.destination);

  const created = { bus, compressor };
  buses.set(audio, created);
  return created;
};

/* ── Vurgu (accent) motoru ──────────────────────────────────────────────── */

/** Çalınabilir vurgu türleri: mevcut dört vurgu + Kademe 1 genişlemesi. */
export type ExtendedAccent = AmbientAccent | 'rainfront' | 'waveswell';

export interface PlayAccentOptions {
  /** Test dikişi; üretimde verilmez (`getSoundContext` kullanılır). */
  context?: AudioContext | null;
  /** Test dikişi; üretimde verilmez (`currentSfxLevel()` okunur). */
  sfxLevel?: number;
  /** Deterministik testler için; varsayılan `Math.random`. */
  random?: () => number;
}

interface BuiltVoice {
  oscillators: OscillatorNode[];
  sources: AudioBufferSourceNode[];
  /** Saniye cinsinden toplam süre. */
  duration: number;
}

interface Voice {
  master: GainNode;
  oscillators: OscillatorNode[];
  sources: AudioBufferSourceNode[];
}

const activeVoices = new Set<Voice>();

const disconnectVoice = (voice: Voice): void => {
  for (const osc of voice.oscillators) {
    try {
      osc.disconnect();
    } catch {
      // already disconnected
    }
  }
  for (const source of voice.sources) {
    try {
      source.disconnect();
    } catch {
      // already disconnected
    }
  }
  try {
    voice.master.disconnect();
  } catch {
    // already disconnected
  }
};

const stopSafely = (node: { stop: (at: number) => void }, at: number): void => {
  try {
    node.stop(at);
  } catch {
    // already stopped or never started
  }
};

/**
 * Bir vurguyu fade ile susturur; **koparma fade'den SONRA** zamanlayıcıyla
 * yapılır (D3-3 düzeltmesi: senkron `disconnectVoice` 120 ms fade'i duyulmaz
 * hâle getiriyordu).
 */
const fadeOutVoice = (
  voice: Voice,
  audio: AudioContext | null,
  fadeSeconds: number,
): void => {
  if (audio) {
    const now = audio.currentTime;
    try {
      voice.master.gain.cancelScheduledValues(now);
      voice.master.gain.setValueAtTime(Math.max(voice.master.gain.value, 0.0001), now);
      voice.master.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
    } catch {
      // node already torn down
    }
    const at = now + fadeSeconds + 0.03;
    for (const osc of voice.oscillators) stopSafely(osc, at);
    for (const source of voice.sources) stopSafely(source, at);
  }
  later((fadeSeconds + 0.06) * 1000, () => {
    activeVoices.delete(voice);
    disconnectVoice(voice);
  });
};

/** Aktif tüm vurguları kısa bir fade ile susturur (rota/sekme değişimi). */
const stopAccentVoices = (audio: AudioContext | null): void => {
  for (const voice of [...activeVoices]) {
    fadeOutVoice(voice, audio, ACCENT_STOP_FADE_SECONDS);
  }
};

/**
 * Aktif vurguları kısa bir fade ile susturur (rota/sekme değişimi).
 *
 * Not: Yatağı durdurmaz — yatak yaşam döngüsü `stopBed` ile orkestratöre
 * aittir (bu fonksiyonun mevcut sözleşmesi yalnızca vurguları kapsar).
 */
export const stopAmbientAudio = (opts: { context?: AudioContext | null } = {}): void => {
  if (activeVoices.size === 0) return;
  const audio = 'context' in opts ? (opts.context ?? null) : getSoundContext();
  stopAccentVoices(audio);
};

/* ── Vurgu kurucuları ───────────────────────────────────────────────────── */

type AccentBuilder = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
) => BuiltVoice;

/** İlkbahar sabahı şafak korosu: 2–3 birey, pan'lı desen ailesi (07 §7.4.5). */
const buildBirds = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  const oscillators: OscillatorNode[] = [];
  // Bireyler ard arda farklı pan'lardan çağırır; aynı pan'dan ardışık iki
  // yüksek çağrı "makine tekrarı" hissi verir (07 §7.4.5).
  const panPool = [-0.5, -0.15, 0.2, 0.45];
  for (let i = panPool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [panPool[i], panPool[j]] = [panPool[j], panPool[i]];
  }

  const individualCount = 2 + Math.floor(random() * 2); // 2–3 birey
  let cursor = start;
  let isFirstPeak = true;

  const nextPeak = (): number => {
    // 0,9 tepesi yalnızca ilk çağrıda; sonrakiler 0,55–0,75.
    if (isFirstPeak) {
      isFirstPeak = false;
      return 0.9;
    }
    return 0.55 + random() * 0.2;
  };

  const chirp = (at: number, pan: AudioNode): number => {
    const duration = 0.09 + random() * 0.06;
    const base = 2100 + random() * 1100;
    const peakFreq = Math.min(base * 1.35, 3600);

    const osc = audio.createOscillator();
    const harm = audio.createOscillator();
    const harmGain = audio.createGain();
    const gain = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, at + duration * 0.45);
    osc.frequency.exponentialRampToValueAtTime(base * 0.92, at + duration);

    // İkinci harmonikte triangle karışımı ≤0,15: saf sine "telefon düdüğü" duyulur.
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(base * 2, at);
    harm.frequency.exponentialRampToValueAtTime(peakFreq * 2, at + duration * 0.45);
    harm.frequency.exponentialRampToValueAtTime(base * 1.84, at + duration);
    harmGain.gain.setValueAtTime(0.13, at);

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(nextPeak(), at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(pan);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    harm.start(at);
    harm.stop(at + duration + 0.02);
    oscillators.push(osc, harm);
    return duration;
  };

  const trill = (at: number, pan: AudioNode): number => {
    const duration = 0.15 + random() * 0.15;
    const freq = 2400 + random() * 1200;
    const carrier = audio.createOscillator();
    const amGain = audio.createGain();
    const envGain = audio.createGain();
    const lfo = audio.createOscillator();
    const lfoDepth = audio.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, at);
    amGain.gain.setValueAtTime(0.65, at);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(12 + random() * 8, at);
    lfoDepth.gain.setValueAtTime(0.35, at);
    lfo.connect(lfoDepth);
    lfoDepth.connect(amGain.gain);

    envGain.gain.setValueAtTime(0.0001, at);
    envGain.gain.exponentialRampToValueAtTime(nextPeak(), at + 0.012);
    envGain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    carrier.connect(amGain);
    amGain.connect(envGain);
    envGain.connect(pan);
    carrier.start(at);
    carrier.stop(at + duration + 0.02);
    lfo.start(at);
    lfo.stop(at + duration + 0.02);
    oscillators.push(carrier, lfo);
    return duration;
  };

  const warbleNote = (at: number, pan: AudioNode): number => {
    const duration = 0.06 + random() * 0.06;
    const freq = 1600 + random() * 1800;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(nextPeak(), at + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    osc.connect(gain);
    gain.connect(pan);
    osc.start(at);
    osc.stop(at + duration + 0.02);
    oscillators.push(osc);
    return duration;
  };

  for (let individual = 0; individual < individualCount; individual += 1) {
    const panNode = audio.createStereoPanner();
    panNode.pan.setValueAtTime(panPool[individual % panPool.length], cursor);
    panNode.connect(master);

    const pattern = Math.floor(random() * 3);
    let end = cursor;
    if (pattern === 0) {
      // Cıvıltı dizisi (mevcut desen): 3–5 kısa yukarı→aşağı süpürme.
      const chirpCount = 3 + Math.floor(random() * 3);
      let t = cursor;
      for (let i = 0; i < chirpCount; i += 1) {
        if (i > 0) t += 0.11 + random() * 0.1;
        t += chirp(t, panNode);
      }
      end = t;
    } else if (pattern === 1) {
      end = cursor + trill(cursor, panNode);
    } else {
      // Savaş (warble): 3–5 kısa notanın rastgele aralıklı dizisi.
      const noteCount = 3 + Math.floor(random() * 3);
      let t = cursor;
      for (let i = 0; i < noteCount; i += 1) {
        if (i > 0) t += random() * 0.08;
        t += warbleNote(t, panNode);
      }
      end = t;
    }
    cursor = end + 0.15 + random() * 0.35;
  }

  return { oscillators, sources: [], duration: cursor - start };
};

/** Yaz gecesi cırcır korosu: 2–3 pan'lı birey, senkronsuz seriler (07 §7.4.4). */
const buildCrickets = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  const oscillators: OscillatorNode[] = [];

  // Birey pan'ları karıştırılır; senkronsuz seriler doğallığı buradan kazanır.
  const panPool = [-0.5, 0.15, 0.55];
  for (let i = panPool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [panPool[i], panPool[j]] = [panPool[j], panPool[i]];
  }

  const individualCount = 2 + Math.floor(random() * 2); // 2–3 birey
  let end = start;
  let prevFreq = 3900 + random() * 500;

  for (let individual = 0; individual < individualCount; individual += 1) {
    // Taşıyıcı 3900–4400 Hz; bireyler arası ≥200 Hz fark; seri içi ±%2 sapma.
    // Sert tavan 4500 Hz hiçbir koşulda aşılmaz (Bölüm 3 E.4 / 07 §7.4.4).
    let baseFreq = prevFreq;
    if (individual > 0) {
      const step = 200 + random() * 300;
      baseFreq = Math.min(4400, Math.max(3900, prevFreq + (random() < 0.5 ? -step : step)));
      prevFreq = baseFreq;
    }

    const panNode = audio.createStereoPanner();
    panNode.pan.setValueAtTime(panPool[individual % panPool.length], start);
    panNode.connect(master);

    let t = start + individual * 0.13 + random() * 0.2;
    const burstCount = 2 + Math.floor(random() * 2);
    for (let burst = 0; burst < burstCount; burst += 1) {
      const pulseCount = 3 + Math.floor(random() * 5); // 3–7 darbe
      const pulseInterval = 0.05 + random() * 0.01; // ~18/sn
      for (let pulse = 0; pulse < pulseCount; pulse += 1) {
        const at = t + pulse * pulseInterval;
        const freq = Math.min(4500, Math.max(3900, baseFreq * (1 + (random() * 0.04 - 0.02))));
        const osc = audio.createOscillator();
        const gain = audio.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, at);
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.exponentialRampToValueAtTime(0.55, at + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.036);

        osc.connect(gain);
        gain.connect(panNode);
        osc.start(at);
        osc.stop(at + 0.05);
        oscillators.push(osc);
      }
      t += pulseCount * pulseInterval + 0.7 + random() * 0.7; // seri aralığı 0,7–1,4 sn
      end = Math.max(end, t);
    }
  }

  return { oscillators, sources: [], duration: end - start + 0.3 };
};

/** Sonbahar / kış gecesi: bant geçiren filtreden geçen yavaş rüzgâr kabarması (mevcut, aynen). */
const buildWind = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();

  source.buffer = createNoiseBuffer(audio, { kind: 'brown', seconds: 3.6, random });
  source.loop = false;

  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(420, start);
  filter.frequency.linearRampToValueAtTime(820, start + 1.4);
  filter.frequency.linearRampToValueAtTime(360, start + 3.3);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(0.55, start + 1.1);
  gain.gain.linearRampToValueAtTime(0.0001, start + 3.4);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(start);
  source.stop(start + 3.5);

  return { oscillators: [], sources: [source], duration: 3.6 };
};

/** Kış gündüzü: karın boğduğu iki yumuşak alçak ton (mevcut, aynen). */
const buildHush = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  void random;
  const oscillators: OscillatorNode[] = [];
  const notes = [196, 146.83];

  notes.forEach((freq, index) => {
    const at = start + index * 0.55;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, at);
    osc.frequency.linearRampToValueAtTime(freq * 0.985, at + 2.2);

    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(0.5, at + 0.85);
    gain.gain.linearRampToValueAtTime(0.0001, at + 2.4);

    osc.connect(gain);
    gain.connect(master);
    osc.start(at);
    osc.stop(at + 2.45);
    oscillators.push(osc);
  });

  return { oscillators, sources: [], duration: 3.1 };
};

/** Kademe 1: yaklaşan yağmur cephesi geçişi (07 §7.4.1 vurgu varyantı). */
const buildRainfront = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  const duration = 5.5;
  const pinkSrc = audio.createBufferSource();
  const bodyFilter = audio.createBiquadFilter();
  const bodyGain = audio.createGain();
  const whiteSrc = audio.createBufferSource();
  const hissHp = audio.createBiquadFilter();
  const hissLp = audio.createBiquadFilter();
  const hissGain = audio.createGain();

  pinkSrc.buffer = createNoiseBuffer(audio, { kind: 'pink', seconds: duration, random });
  whiteSrc.buffer = createNoiseBuffer(audio, { kind: 'white', seconds: duration, random });

  // Cephe yaklaşır: LP 900 → 1600 Hz yukarı süpürür; zarf 0,8 sn attack → tepe → 3,3 sn release.
  bodyFilter.type = 'lowpass';
  bodyFilter.frequency.setValueAtTime(900, start);
  bodyFilter.frequency.linearRampToValueAtTime(1600, start + 4.5);
  bodyGain.gain.setValueAtTime(0.0001, start);
  bodyGain.gain.exponentialRampToValueAtTime(0.85, start + 0.8);
  bodyGain.gain.linearRampToValueAtTime(0.7, start + 2.2);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 5.3);

  hissHp.type = 'highpass';
  hissHp.frequency.setValueAtTime(1400, start);
  hissLp.type = 'lowpass';
  hissLp.frequency.setValueAtTime(6500, start);
  hissGain.gain.setValueAtTime(0.0001, start + 0.2);
  hissGain.gain.exponentialRampToValueAtTime(0.35, start + 1.2);
  hissGain.gain.exponentialRampToValueAtTime(0.0001, start + 5.3);

  pinkSrc.connect(bodyFilter);
  bodyFilter.connect(bodyGain);
  bodyGain.connect(master);
  whiteSrc.connect(hissHp);
  hissHp.connect(hissLp);
  hissLp.connect(hissGain);
  hissGain.connect(master);
  pinkSrc.start(start);
  pinkSrc.stop(start + duration);
  whiteSrc.start(start);
  whiteSrc.stop(start + duration);

  return { oscillators: [], sources: [pinkSrc, whiteSrc], duration };
};

/** Kademe 1: tek dalga kabarması (07 §7.4.3 vurgu varyantı; yalnız coastal bağlamında çağrılır). */
const buildWaveswell = (
  audio: AudioContext,
  start: number,
  master: GainNode,
  random: () => number,
): BuiltVoice => {
  const duration = 5.8;
  const pinkSrc = audio.createBufferSource();
  const swellFilter = audio.createBiquadFilter();
  const swellGain = audio.createGain();
  const whiteSrc = audio.createBufferSource();
  const foamHp = audio.createBiquadFilter();
  const foamGain = audio.createGain();

  pinkSrc.buffer = createNoiseBuffer(audio, { kind: 'pink', seconds: duration, random });
  whiteSrc.buffer = createNoiseBuffer(audio, { kind: 'white', seconds: duration, random });

  // Tek kabarma: attack 1,8 sn → crest 2,6 sn → release ~4,5 sn. LP kazançla aynı fazda salınır.
  swellFilter.type = 'lowpass';
  swellFilter.frequency.setValueAtTime(320, start);
  swellFilter.frequency.linearRampToValueAtTime(750, start + 2.6);
  swellFilter.frequency.linearRampToValueAtTime(380, start + 5.2);
  swellGain.gain.setValueAtTime(0.0001, start);
  swellGain.gain.exponentialRampToValueAtTime(0.75, start + 2.6);
  swellGain.gain.linearRampToValueAtTime(0.0001, start + 5.6);

  // Köpük çakılmadan sonra sürer: foamGain gecikmeli gelir.
  foamHp.type = 'highpass';
  foamHp.frequency.setValueAtTime(2500, start);
  foamGain.gain.setValueAtTime(0.0001, start);
  foamGain.gain.setValueAtTime(0.0001, start + 3.2);
  foamGain.gain.exponentialRampToValueAtTime(0.18, start + 4.2);
  foamGain.gain.exponentialRampToValueAtTime(0.0001, start + 5.6);

  pinkSrc.connect(swellFilter);
  swellFilter.connect(swellGain);
  swellGain.connect(master);
  whiteSrc.connect(foamHp);
  foamHp.connect(foamGain);
  foamGain.connect(master);
  pinkSrc.start(start);
  pinkSrc.stop(start + duration);
  whiteSrc.start(start);
  whiteSrc.stop(start + duration);

  return { oscillators: [], sources: [whiteSrc, pinkSrc], duration };
};

const ACCENT_BUILDERS: Record<ExtendedAccent, AccentBuilder> = {
  birds: buildBirds,
  crickets: buildCrickets,
  wind: buildWind,
  hush: buildHush,
  rainfront: buildRainfront,
  waveswell: buildWaveswell,
};

/**
 * Tek bir doğa vurgusu çalar. Aynı anda en çok **bir** vurgu bulunur;
 * yeni vurgu öncekini kısa fade ile susturur (07 §7.5.1). Bir yatak
 * çalışıyorsa yatak vurgu boyunca ducking ile kısılır (§7.5.3).
 *
 * Genel ses kapalıysa veya AudioContext henüz kullanıcı etkileşimiyle
 * açılmadıysa sessizce hiçbir düğüm kurmaz. Başladıysa `true` döner.
 */
export const playAccent = (
  kind: ExtendedAccent,
  opts: PlayAccentOptions = {},
): boolean => {
  const level = opts.sfxLevel ?? currentSfxLevel();
  if (!(level > 0)) return false;

  const audio = opts.context ?? getSoundContext();
  if (!audio || audio.state !== 'running') return false;

  const random = opts.random ?? Math.random;

  if (activeVoices.size > 0) stopAccentVoices(audio);

  const start = audio.currentTime + 0.05;
  const master = audio.createGain();
  master.gain.setValueAtTime(ACCENT_CEILING * level, start);
  master.connect(ensureBus(audio).bus);

  const built = ACCENT_BUILDERS[kind](audio, start, master, random);
  const voice: Voice = {
    master,
    oscillators: built.oscillators,
    sources: built.sources,
  };
  activeVoices.add(voice);

  const seconds = Math.min(MAX_ACCENT_SECONDS, Math.max(0.5, built.duration));
  later(seconds * 1000 + 250, () => {
    activeVoices.delete(voice);
    disconnectVoice(voice);
  });

  // Sidechain-ducking: vurgu başlangıcından hemen önce yatağı kıs,
  // kuyrukta geri aç (07 §7.5.3).
  if (activeBed && activeBed.audio === audio) {
    const duck = activeBed.duckGain.gain;
    const now = audio.currentTime;
    try {
      duck.cancelScheduledValues(now);
      duck.setTargetAtTime(DUCK_TARGET, Math.max(now, start - 0.02), 0.06);
      duck.setTargetAtTime(1, start + built.duration * 0.8, 0.5);
    } catch {
      // bed already torn down
    }
  }

  return true;
};

/** Mevcut sözleşme korunur: dört mevsim vurgusunu çalar (bkz. `playAccent`). */
export const playAmbientAccent = (
  accent: AmbientAccent,
  opts: PlayAccentOptions = {},
): void => {
  void playAccent(accent, opts);
};

/* ── Yatak (bed) motoru ─────────────────────────────────────────────────── */

export type BedKind = 'rain' | 'sea' | 'wind';
export type BedIntensity = 1 | 2 | 3;

export interface StartBedOptions {
  /** Test dikişi; üretimde verilmez. */
  context?: AudioContext | null;
  /** Test dikişi; üretimde verilmez. */
  sfxLevel?: number;
  /** Deterministik testler için; varsayılan `Math.random`. */
  random?: () => number;
  /** 1 (çisenti/esinti/sakin) – 3 (sağanak/fırtına/köpüklü deniz); varsayılan 2. */
  intensity?: number;
  /** Açılış fade-in süresi (sn); varsayılan 3. */
  fadeInSeconds?: number;
}

export interface StopBedOptions {
  /** Zorunlu durdurma: gizli sekme / duraklatılan rota / ses kapatma (0,6 sn fade). */
  forced?: boolean;
  /** Fade süresi (sn), `forced` varsayılanını ezer. */
  fadeSeconds?: number;
}

export interface ActiveBedSnapshot {
  kind: BedKind;
  intensity: BedIntensity;
}

interface BedParts {
  sceneGain: GainNode;
  bodyFilter?: BiquadFilterNode;
  bodyGain?: GainNode;
  hissHp?: BiquadFilterNode;
  hissLp?: BiquadFilterNode;
  hissGain?: GainNode;
  bpFilter?: BiquadFilterNode;
  windGain?: GainNode;
  rumbleGain?: GainNode;
  freqLfoDepth?: GainNode;
  gainLfoDepth?: GainNode;
  swellFilter?: BiquadFilterNode;
  swellGain?: GainNode;
  foamGain?: GainNode;
}

interface ActiveBed {
  kind: BedKind;
  intensity: BedIntensity;
  audio: AudioContext;
  random: () => number;
  voiceGain: GainNode;
  duckGain: GainNode;
  parts: BedParts;
  sources: AudioBufferSourceNode[];
  oscillators: OscillatorNode[];
  /** Koparmada gevşetilecek tüm ara düğümler. */
  nodes: AudioNode[];
  whiteBuffer: AudioBuffer | null;
  dropMean: number;
  /** Damla / dalga planlayıcı zamanlayıcısı. */
  timer: TimerHandle | null;
}

let activeBed: ActiveBed | null = null;

/** Yoğunluk tabloları (07 §7.4.1–7.4.3). */
const RAIN_BED = [
  { bodyLp: 800, bodyGain: 0.55, hissHp: 1800, hissLp: 5500, hissGain: 0.12, dropMean: 1.6, rel: 0.5 },
  { bodyLp: 1300, bodyGain: 0.75, hissHp: 1400, hissLp: 6500, hissGain: 0.3, dropMean: 0.6, rel: 0.8 },
  { bodyLp: 1800, bodyGain: 0.9, hissHp: 1100, hissLp: 7000, hissGain: 0.45, dropMean: 0.25, rel: 1.0 },
] as const;

const WIND_BED = [
  { center: 475, spreadHalf: 125, q: 1.0, gain: 0.45, depthRatio: 0.2, rumble: 0.1, lfoFreq: 0.07 },
  { center: 650, spreadHalf: 200, q: 0.8, gain: 0.65, depthRatio: 0.3, rumble: 0.22, lfoFreq: 0.09 },
  { center: 825, spreadHalf: 275, q: 0.6, gain: 0.85, depthRatio: 0.4, rumble: 0.35, lfoFreq: 0.11 },
] as const;

const SEA_BED = [
  { periodBase: 10.5, trough: 0.25, crest: 0.55, lpTrough: 280, lpCrest: 520, foam: 0.08, crashP: 0.15, crashPeak: 0.28 },
  { periodBase: 8.75, trough: 0.3, crest: 0.75, lpTrough: 320, lpCrest: 750, foam: 0.18, crashP: 0.35, crashPeak: 0.38 },
  { periodBase: 7, trough: 0.35, crest: 0.95, lpTrough: 400, lpCrest: 1000, foam: 0.32, crashP: 0.65, crashPeak: 0.48 },
] as const;

const normalizeIntensity = (value: number | undefined): BedIntensity => {
  if (value === undefined || !Number.isFinite(value)) return 2;
  return (Math.min(3, Math.max(1, Math.round(value))) || 2) as BedIntensity;
};

const disconnectNode = (node: AudioNode): void => {
  try {
    node.disconnect();
  } catch {
    // already disconnected
  }
};

const disconnectBed = (bed: ActiveBed): void => {
  for (const source of bed.sources) disconnectNode(source);
  for (const osc of bed.oscillators) disconnectNode(osc);
  for (const node of bed.nodes) disconnectNode(node);
};

/** Yatak fade-out'u; koparma fade bittikten sonra (D3-3'ün yatak hâli). */
const fadeOutBed = (bed: ActiveBed, fadeSeconds: number): void => {
  if (bed.timer !== null) {
    clearTimeout(bed.timer);
    bed.timer = null;
  }
  const audio = bed.audio;
  const now = audio.currentTime;
  try {
    bed.voiceGain.gain.cancelScheduledValues(now);
    bed.voiceGain.gain.setValueAtTime(Math.max(bed.voiceGain.gain.value, 0.0001), now);
    bed.voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + fadeSeconds);
  } catch {
    // node already torn down
  }
  const stopAt = now + fadeSeconds + 0.1;
  for (const source of bed.sources) stopSafely(source, stopAt);
  for (const osc of bed.oscillators) stopSafely(osc, stopAt);
  later((fadeSeconds + 0.3) * 1000, () => disconnectBed(bed));
};

/**
 * Yatağı durdurur. İdempotenttir: yatak yokken çağrı no-op'tur.
 * `stopAmbientAudio`'dan farklı olarak kutu kasıtlı kapatmada 1,8 sn,
 * zorunlu durdurmada (`forced`) 0,6 sn fade uygular (07 §7.5.4).
 */
export const stopBed = (opts: StopBedOptions = {}): void => {
  if (!activeBed) return;
  const bed = activeBed;
  activeBed = null;
  const fadeSeconds =
    opts.fadeSeconds ?? (opts.forced ? BED_FORCED_FADE_SECONDS : BED_RELEASE_SECONDS);
  fadeOutBed(bed, fadeSeconds);
};

/** LFO osilatörü + derinlik kazancı kurar; çıkış hedef parametreye bağlanır. */
const addLfo = (
  bed: ActiveBed,
  freq: number,
  depth: number,
  at: number,
  target: AudioParam,
): GainNode => {
  const audio = bed.audio;
  const osc = audio.createOscillator();
  const scaler = audio.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, at);
  scaler.gain.setValueAtTime(depth, at);
  osc.connect(scaler);
  scaler.connect(target);
  osc.start(at);
  bed.oscillators.push(osc);
  bed.nodes.push(osc, scaler);
  return scaler;
};

/** Yağmur damlası planlayıcı: üstel dağılımlı aralıklarla tekil damlalar (07 §7.4.1). */
const scheduleRainDrop = (bed: ActiveBed): void => {
  const audio = bed.audio;
  const at = audio.currentTime + 0.02;
  const peak = (0.1 + bed.random() * 0.18) * (bed.intensity === 3 ? 0.6 : 1);
  const decay = 0.04 + bed.random() * 0.05;

  const source = audio.createBufferSource();
  source.buffer = bed.whiteBuffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1.8;
  filter.frequency.setValueAtTime(2200 + bed.random() * 1600, at);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.003 + bed.random() * 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  const panner = audio.createStereoPanner();
  panner.pan.setValueAtTime(-0.65 + bed.random() * 1.3, at);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(panner);
  panner.connect(bed.parts.sceneGain);
  source.start(at, bed.random() * (BED_LOOP_SECONDS - 1), 0.09);
  source.stop(at + 0.09);

  later(600, () => {
    disconnectNode(source);
    disconnectNode(filter);
    disconnectNode(gain);
    disconnectNode(panner);
  });

  const dt = Math.max(0.04, -Math.log(1 - 0.999 * bed.random()) * bed.dropMean);
  bed.timer = later(dt * 1000, () => {
    if (activeBed === bed) scheduleRainDrop(bed);
  });
};

/** Dalga çakılması patlaması: olasılıklı, bandpass'li kısa köpük darbesi (07 §7.4.3). */
const scheduleCrash = (bed: ActiveBed, at: number, peak: number): void => {
  const audio = bed.audio;
  const decay = 0.5 + bed.random() * 0.6;
  const source = audio.createBufferSource();
  source.buffer = bed.whiteBuffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 1;
  filter.frequency.setValueAtTime(900 + bed.random() * 900, at);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(bed.parts.sceneGain);
  source.start(at, bed.random() * (BED_LOOP_SECONDS - 1), decay + 0.1);
  source.stop(at + decay + 0.1);

  later((decay + 0.4) * 1000, () => {
    disconnectNode(source);
    disconnectNode(filter);
    disconnectNode(gain);
  });
};

/**
 * Dalga kabarma planlayıcı: sabit LFO **yasaktır** (07 §7.4.3) — her dalga
 * `period = taban · (0,85 + 0,3·r)` ile yeniden planlanır; köpük crest'ten
 * 1–2 sn sonra gecikmeyle gelir; çakılma olasılıklıdır.
 */
const scheduleSeaWave = (bed: ActiveBed): void => {
  const audio = bed.audio;
  const t = audio.currentTime;
  const p = SEA_BED[bed.intensity - 1];
  const period = p.periodBase * (0.85 + 0.3 * bed.random());
  const crestT = t + period / 2;
  const tau = period / 6;

  bed.parts.swellGain?.gain.setTargetAtTime(p.crest, t, tau);
  bed.parts.swellGain?.gain.setTargetAtTime(p.trough, crestT, tau);
  bed.parts.swellFilter?.frequency.setTargetAtTime(p.lpCrest, t, tau);
  bed.parts.swellFilter?.frequency.setTargetAtTime(p.lpTrough, crestT, tau);

  const foamStart = crestT + 1 + bed.random() * 1.0;
  bed.parts.foamGain?.gain.setTargetAtTime(p.foam, foamStart, 0.7);
  bed.parts.foamGain?.gain.setTargetAtTime(0.0001, foamStart + 2.2, 0.9);

  if (bed.random() < p.crashP) {
    scheduleCrash(bed, crestT, p.crashPeak * (0.85 + bed.random() * 0.3));
  }

  bed.timer = later(period * 1000, () => {
    if (activeBed === bed) scheduleSeaWave(bed);
  });
};

/** Yoğunluk değişimini filt­relere/kazançlara yumuşakça uygular (4–8 sn sınıfı rampalar). */
const applyBedIntensity = (bed: ActiveBed, intensity: BedIntensity): void => {
  const now = bed.audio.currentTime;
  const parts = bed.parts;

  if (bed.kind === 'rain') {
    const p = RAIN_BED[intensity - 1];
    bed.dropMean = p.dropMean;
    parts.sceneGain.gain.setTargetAtTime(p.rel, now, 1.5);
    parts.bodyFilter?.frequency.setTargetAtTime(p.bodyLp, now, 1.5);
    parts.bodyGain?.gain.setTargetAtTime(p.bodyGain, now, 1.5);
    parts.hissHp?.frequency.setTargetAtTime(p.hissHp, now, 1.5);
    parts.hissLp?.frequency.setTargetAtTime(p.hissLp, now, 1.5);
    parts.hissGain?.gain.setTargetAtTime(p.hissGain, now, 1.5);
  } else if (bed.kind === 'wind') {
    const p = WIND_BED[intensity - 1];
    parts.bpFilter?.frequency.setTargetAtTime(p.center, now, 1.5);
    parts.bpFilter?.Q.setTargetAtTime(p.q, now, 1.5);
    parts.windGain?.gain.setTargetAtTime(p.gain, now, 1.5);
    parts.rumbleGain?.gain.setTargetAtTime(p.rumble, now, 1.5);
    parts.freqLfoDepth?.gain.setTargetAtTime(p.spreadHalf, now, 1.5);
    parts.gainLfoDepth?.gain.setTargetAtTime(p.gain * p.depthRatio, now, 1.5);
  } else {
    if (bed.timer !== null) {
      clearTimeout(bed.timer);
      bed.timer = null;
    }
    scheduleSeaWave(bed);
  }
};

/**
 * Tek sürekli yatak başlatır (07 §7.5.1: aynı anda ≤1 yatak sahnesi).
 *
 * Kapılar (motor tarafı): genel ses kapalıysa (`sfxLevel`/`currentSfxLevel`
 * 0) veya context `running` değilse **hiçbir düğüm kurulmaz**; sekme gizliyse
 * de kurulmaz. Yatağa özel opt-in ve rota kapısı orkestratöründür — motor
 * yalnızca çağrıldığında çalışır, kendiliğinden başlamaz.
 *
 * Aynı yatak zaten çalışıyorsa çağrı no-op'tur (yoğunluk farklıysa yumuşak
 * geçiş uygulanır). Sahne değişiminde eski yatak release fade'iyle kapanır.
 * Döndürür: yatak etkinse `true`.
 */
export const startBed = (kind: BedKind, opts: StartBedOptions = {}): boolean => {
  const level = opts.sfxLevel ?? currentSfxLevel();
  if (!(level > 0)) return false;

  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
    return false;
  }

  const audio = opts.context ?? getSoundContext();
  if (!audio || audio.state !== 'running') return false;

  const random = opts.random ?? Math.random;
  const intensity = normalizeIntensity(opts.intensity);
  const fadeInSeconds = Math.max(0.1, opts.fadeInSeconds ?? BED_FADE_IN_SECONDS);

  if (activeBed) {
    if (activeBed.audio === audio && activeBed.kind === kind) {
      if (activeBed.intensity !== intensity) {
        activeBed.intensity = intensity;
        applyBedIntensity(activeBed, intensity);
      }
      return true;
    }
    const old = activeBed;
    activeBed = null;
    fadeOutBed(old, old.audio === audio ? BED_SCENE_RELEASE_SECONDS : BED_FORCED_FADE_SECONDS);
  }

  const start = audio.currentTime + 0.05;
  const voiceGain = audio.createGain();
  const duckGain = audio.createGain();
  duckGain.gain.setValueAtTime(1, start);
  voiceGain.connect(duckGain);
  duckGain.connect(ensureBus(audio).bus);

  const bed: ActiveBed = {
    kind,
    intensity,
    audio,
    random,
    voiceGain,
    duckGain,
    parts: { sceneGain: audio.createGain() },
    sources: [],
    oscillators: [],
    nodes: [voiceGain, duckGain],
    whiteBuffer: null,
    dropMean: RAIN_BED[intensity - 1].dropMean,
    timer: null,
  };
  bed.nodes.push(bed.parts.sceneGain);
  bed.parts.sceneGain.connect(voiceGain);

  const chainSource = (
    buffer: AudioBuffer,
    filters: BiquadFilterNode[],
    gain: GainNode,
  ): void => {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    let head: AudioNode = source;
    for (const filter of filters) {
      head.connect(filter);
      head = filter;
      bed.nodes.push(filter);
    }
    head.connect(gain);
    gain.connect(bed.parts.sceneGain);
    source.start(start);
    bed.sources.push(source);
    bed.nodes.push(source, gain);
  };

  const p = { rain: RAIN_BED[intensity - 1], wind: WIND_BED[intensity - 1], sea: SEA_BED[intensity - 1] };

  if (kind === 'rain') {
    const pink = getLoopBuffer(audio, 'pink', BED_LOOP_SECONDS, 2, random);
    const white = getLoopBuffer(audio, 'white', BED_LOOP_SECONDS, 2, random);
    bed.whiteBuffer = white;
    bed.dropMean = p.rain.dropMean;

    const bodyFilter = audio.createBiquadFilter();
    bodyFilter.type = 'lowpass';
    bodyFilter.frequency.setValueAtTime(p.rain.bodyLp, start);
    const bodyGain = audio.createGain();
    bodyGain.gain.setValueAtTime(p.rain.bodyGain, start);
    chainSource(pink, [bodyFilter], bodyGain);

    const hissHp = audio.createBiquadFilter();
    hissHp.type = 'highpass';
    hissHp.frequency.setValueAtTime(p.rain.hissHp, start);
    const hissLp = audio.createBiquadFilter();
    hissLp.type = 'lowpass';
    hissLp.frequency.setValueAtTime(p.rain.hissLp, start);
    const hissGain = audio.createGain();
    hissGain.gain.setValueAtTime(p.rain.hissGain, start);
    chainSource(white, [hissHp, hissLp], hissGain);

    bed.parts.bodyFilter = bodyFilter;
    bed.parts.bodyGain = bodyGain;
    bed.parts.hissHp = hissHp;
    bed.parts.hissLp = hissLp;
    bed.parts.hissGain = hissGain;
    bed.parts.sceneGain.gain.setValueAtTime(p.rain.rel, start);

    // Yavaş genlik/filtre salınımı: düzenli desen duyulmasın diye iki ayrı LFO.
    addLfo(bed, 0.05 + random() * 0.04, p.rain.bodyGain * 0.15, start, bodyGain.gain);
    addLfo(bed, 0.04, p.rain.bodyLp * 0.1, start, bodyFilter.frequency);
  } else if (kind === 'wind') {
    const brown = getLoopBuffer(audio, 'brown', BED_LOOP_SECONDS, 2.5, random);
    bed.parts.sceneGain.gain.setValueAtTime(1, start);

    const bpFilter = audio.createBiquadFilter();
    bpFilter.type = 'bandpass';
    bpFilter.Q.setValueAtTime(p.wind.q, start);
    bpFilter.frequency.setValueAtTime(p.wind.center, start);
    const windGain = audio.createGain();
    windGain.gain.setValueAtTime(p.wind.gain, start);
    chainSource(brown, [bpFilter], windGain);

    const rumbleFilter = audio.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(320, start);
    const rumbleGain = audio.createGain();
    rumbleGain.gain.setValueAtTime(p.wind.rumble, start);
    chainSource(brown, [rumbleFilter], rumbleGain);

    bed.parts.bpFilter = bpFilter;
    bed.parts.windGain = windGain;
    bed.parts.rumbleGain = rumbleGain;
    bed.parts.freqLfoDepth = addLfo(bed, p.wind.lfoFreq, p.wind.spreadHalf, start, bpFilter.frequency);
    bed.parts.gainLfoDepth = addLfo(
      bed,
      p.wind.lfoFreq + 0.04,
      p.wind.gain * p.wind.depthRatio,
      start,
      windGain.gain,
    );
  } else {
    const pink = getLoopBuffer(audio, 'pink', BED_LOOP_SECONDS, 3.5, random);
    const white = getLoopBuffer(audio, 'white', BED_LOOP_SECONDS, 3, random);
    bed.whiteBuffer = white;
    bed.parts.sceneGain.gain.setValueAtTime(1, start);

    const swellFilter = audio.createBiquadFilter();
    swellFilter.type = 'lowpass';
    swellFilter.frequency.setValueAtTime(p.sea.lpTrough, start);
    const swellGain = audio.createGain();
    swellGain.gain.setValueAtTime(p.sea.trough, start);
    chainSource(pink, [swellFilter], swellGain);

    const foamHp = audio.createBiquadFilter();
    foamHp.type = 'highpass';
    foamHp.frequency.setValueAtTime(2500, start);
    const foamGain = audio.createGain();
    foamGain.gain.setValueAtTime(0.0001, start);
    chainSource(white, [foamHp], foamGain);

    bed.parts.swellFilter = swellFilter;
    bed.parts.swellGain = swellGain;
    bed.parts.foamGain = foamGain;
  }

  activeBed = bed;

  // Açılış: kısa gecikmeli yumuşak fade-in (07 §7.2.3 — yatak bir durumdur,
  // ama anında başlaması da istenmez).
  voiceGain.gain.setValueAtTime(0.0001, start);
  voiceGain.gain.exponentialRampToValueAtTime(BED_CEILING * level, start + fadeInSeconds);

  if (kind === 'rain') scheduleRainDrop(bed);
  if (kind === 'sea') scheduleSeaWave(bed);

  return true;
};

/**
 * Çalışan yatağın yoğunluğunu yumuşak geçişle değiştirir (07 §7.5.4).
 * Yatak yoksa `false` döner.
 */
export const setBedIntensity = (intensity: number): boolean => {
  if (!activeBed) return false;
  const next = normalizeIntensity(intensity);
  if (next === activeBed.intensity) return true;
  activeBed.intensity = next;
  applyBedIntensity(activeBed, next);
  return true;
};

/**
 * Yatak master kazancını güncel genel ses seviyesine senkronlar (07 §7.5.4:
 * yatak sürekli olduğu için canlı izleme zorunludur). Ses kapatıldıysa
 * yatağı zorunlu fade-out ile durdurur. Yatak yokken no-op'tur.
 * Orkestratör bunu seviye değişiminde çağırabilir; modül ayrıca depo
 * değişikliklerini otomatik izler.
 */
export const syncBedLevel = (): void => {
  if (!activeBed) return;
  const level = currentSfxLevel();
  if (!(level > 0)) {
    stopBed({ forced: true });
    return;
  }
  const now = activeBed.audio.currentTime;
  try {
    activeBed.voiceGain.gain.cancelScheduledValues(now);
    activeBed.voiceGain.gain.setTargetAtTime(BED_CEILING * clamp01(level), now, 0.1);
  } catch {
    // bed already torn down
  }
};

/** Yatak slotu dolu mu? (Fade-out sırasında `false` döner.) */
export const isBedPlaying = (): boolean => activeBed !== null;

/** Çalışan yatağın özeti; orkestratör/panel durumu için. */
export const getActiveBed = (): ActiveBedSnapshot | null =>
  activeBed ? { kind: activeBed.kind, intensity: activeBed.intensity } : null;

// Canlı seviye izleme: genel ses kapatılırsa yatak zorunlu fade-out ile
// durur; seviye değişirse master orantılı güncellenir (07 §7.5.4).
useSoundStore.subscribe(() => {
  if (activeBed) syncBedLevel();
});

/* ── Martı prototipi (07 §7.4.6) ─────────────────────────────────────────── */

export interface PlayGullPrototypeOptions {
  /** Test dikişi; üretimde verilmez (`getSoundContext` kullanılır). */
  context?: AudioContext | null;
  /** Test dikişi; üretimde verilmez (`currentSfxLevel()` okunur). */
  sfxLevel?: number;
  /** Deterministik testler için; varsayılan `Math.random`. */
  random?: () => number;
}

/** Prototip iç tepe kazancı; §7.4.6 üst sınırı (0,5) hiçbir koşulda aşılmaz. */
export const GULL_PROTOTYPE_PEAK = 0.42;

/**
 * Martı çağrısı prototipi — **bağlantısızdır**: `ACCENT_BUILDERS`'a kayıtlı
 * değildir, orkestratör/saat bu fonksiyonu çağırmaz ve uygulama içinde
 * hiçbir yerden `playGullPrototype` çağrılmaz. Var olma nedeni 07 §7.4.6
 * tarifini kulak testine hazır tutmaktır (§7.7.5 prototip kapısı: çoğunluk
 * "martı" deyip "oyuncak/alarm" demezse ve yalnız uzak/alçak sürüm
 * geçerse dalga sahnesine seyrek alt-vurgu olarak eklenebilir; geçemezse
 * kullanılmaz).
 *
 * Tarif (§7.4.6): sawtooth 1350→780→1050 Hz (iki heceli iniş-çıkış) →
 * formant bandpass (1100–1500 Hz, Q 1,2–1,8) → AM pürüzlülüğü (26–38 Hz
 * LFO, %35 derinlik) → lowpass 900 Hz **[uzaklık — zorunlu]** → zarf
 * (30 ms attack → 0,42 tepe → üstel sönüm) → StereoPanner (−0,4…+0,4).
 * Genel ses kapalıysa veya context `running` değilse fail-closed: hiçbir
 * düğüm kurulmaz.
 */
export const playGullPrototype = (opts: PlayGullPrototypeOptions = {}): boolean => {
  const level = opts.sfxLevel ?? currentSfxLevel();
  if (!(level > 0)) return false;

  const audio = opts.context ?? getSoundContext();
  if (!audio || audio.state !== 'running') return false;

  const random = opts.random ?? Math.random;
  const start = audio.currentTime + 0.05;

  const master = audio.createGain();
  master.gain.setValueAtTime(ACCENT_CEILING * level, start);
  master.connect(ensureBus(audio).bus);

  const panner = audio.createStereoPanner();
  panner.pan.setValueAtTime(-0.4 + random() * 0.8, start);
  panner.connect(master);

  // Zarf: attack 30 ms → 0,42 tepe → ~0,55 sn üstel sönüm.
  const envGain = audio.createGain();
  envGain.gain.setValueAtTime(0.0001, start);
  envGain.gain.exponentialRampToValueAtTime(GULL_PROTOTYPE_PEAK, start + 0.03);
  envGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.58);
  envGain.connect(panner);

  // Uzaklık filtresi zorunlu: LP 900 Hz sabit (asla yakın sürüm çalınmaz).
  const distanceLp = audio.createBiquadFilter();
  distanceLp.type = 'lowpass';
  distanceLp.frequency.setValueAtTime(900, start);
  distanceLp.connect(envGain);

  // AM pürüzlülüğü: 26–38 Hz LFO, %35 derinlik (0,65 taban ± 0,35).
  const amGain = audio.createGain();
  amGain.gain.setValueAtTime(0.65, start);
  amGain.connect(distanceLp);
  const amLfo = audio.createOscillator();
  const amDepth = audio.createGain();
  amLfo.type = 'sine';
  amLfo.frequency.setValueAtTime(26 + random() * 12, start);
  amDepth.gain.setValueAtTime(0.35, start);
  amLfo.connect(amDepth);
  amDepth.connect(amGain.gain);

  // Formant bandpass: 1100–1500 Hz, Q 1,2–1,8.
  const formant = audio.createBiquadFilter();
  formant.type = 'bandpass';
  formant.frequency.setValueAtTime(1100 + random() * 400, start);
  formant.Q.setValueAtTime(1.2 + random() * 0.6, start);
  formant.connect(amGain);

  // Sawtooth taşıyıcı: iki heceli iniş-çıkış (±%5 çekiliş varyasyonu).
  const factor = 0.95 + random() * 0.1;
  const osc = audio.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(1350 * factor, start);
  osc.frequency.exponentialRampToValueAtTime(780 * factor, start + 0.35);
  osc.frequency.exponentialRampToValueAtTime(1050 * factor, start + 0.6);
  osc.connect(formant);

  osc.start(start);
  osc.stop(start + 0.9);
  amLfo.start(start);
  amLfo.stop(start + 0.9);

  // Vurgu disiplinine saygı: kayıtlı ses, `stopAmbientAudio` ile susar;
  // yeni bir `playAccent` çağrısı da bu prototipi fade ile susturur.
  const voice: Voice = { master, oscillators: [osc, amLfo], sources: [] };
  activeVoices.add(voice);
  later(1250, () => {
    activeVoices.delete(voice);
    disconnectVoice(voice);
  });

  return true;
};
