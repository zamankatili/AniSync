import type {
  AmbienceProfile,
  AmbientAccent,
  AmbientParticle,
  DayPhase,
  Season,
} from './season';
import { ACCENT_GAP_MINUTES } from './schedule';

/**
 * Hava durumu teması — saf efekt orkestratörü (Faz 1, Bölüm 09).
 *
 * Sözleşme (09 §9.1.2 kural zinciri): **kapılar > hava > bağlam > takvim
 * varsayılanı**. `getAmbienceProfile` çıktısı (mevsim/faz etiketi + palet
 * kimliği) hava girdisiyle **asla** değişmez; hava yalnızca parçacık
 * türünü, vurgu adayını, etkin yoğunluğu, esinti gücünü ve ton kısıcısını
 * ezer (blend sınırı, 09 §9.2.3). Bayat (>3 sa) veya geçersiz anlık görüntü
 * takvim varsayılanına fail-closed düşer.
 *
 * Bu modül saati, ağı ve depoyu **okumaz**: `now` parametreyle verilir,
 * aynı girdiler aynı çıktıyı üretir (deterministik). Sağlayıcı normalleş-
 * tirmesi (ham yanıt → `WeatherSnapshot`) burada değildir; o iş weather
 * modülünün, bu modül yalnızca zarfı doğrular ve tazeliğini hesaplar.
 */

/** Kapalı koşul sözlüğü (09 §9.2.1-5). Bilinmeyen değer reddedilir. */
export type WeatherCondition = 'clear' | 'rain' | 'snow' | 'wind' | 'storm' | 'fog';

export const WEATHER_CONDITIONS: readonly WeatherCondition[] = [
  'clear',
  'rain',
  'snow',
  'wind',
  'storm',
  'fog',
];

/**
 * Sağlayıcıdan bağımsız hava anlık görüntüsü (09 §9.2.1).
 *
 * Alan adı karşılıkları: `severity` belgedeki `intensity`, `updatedAtMs`
 * belgedeki `updatedAt`, `windSeverity` belgedeki `windIntensity` alanıdır.
 * Çözümleyici çalışma anında eski adları (`intensity`/`updatedAt`/
 * `windIntensity`) da kabul eder; çıktı her zaman buradaki kanonik adları
 * taşır. Koordinat zarfa **girmez** (09 §9.2.1-1).
 */
export interface WeatherSnapshot {
  condition: WeatherCondition;
  /** Ana koşulun sağlayıcı-normalize şiddeti (0–1'e kıskaçlanır). */
  severity: number;
  /** Rüzgârın ayrı normalizasyonu (0–1); yoksa null. Yalnızca esinti için. */
  windSeverity: number | null;
  /** Sağlayıcının veri zamanı (epoch ms). Bayatlık hesabının esası budur. */
  updatedAtMs: number;
  /** İstemcinin bu anlık görüntüyü aldığı an (epoch ms). */
  receivedAtMs: number;
  /** Panelde gösterilen yer adı (kullanıcının seçtiği şehir). */
  placeLabel: string;
  /** Dürüstlük etiketi için sağlayıcı kimliği. */
  source: string;
}

/**
 * Belgedeki (09 §9.2.1) / weather modülündeki alan adlarıyla zarf.
 * `orchestrate` girdisi bu biçimi de kabul eder; çözümleyici kanonik
 * biçime çevirir (iki ad şema da çalışma anında desteklenir).
 */
export interface LegacyWeatherSnapshot {
  condition: WeatherCondition;
  intensity: number;
  windIntensity: number | null;
  updatedAt: number;
  receivedAt: number;
  placeLabel: string;
  source: string;
}

/** Orkestratörün kabul ettiği anlık görüntü biçimleri (kanonik + belge adı). */
export type WeatherSnapshotInput = WeatherSnapshot | LegacyWeatherSnapshot;

export type WeatherFreshness = 'none' | 'fresh' | 'stale';
export type IntensityBand = 'weak' | 'moderate' | 'strong';

/** Taze eşiği: yaş ≤ 45 dk tam etki (09 §9.2.4). */
export const WEATHER_FRESH_MS = 45 * 60_000;
/** Bayat üst sınırı: 45 dk < yaş ≤ 3 sa etiketli-azaltılmış etki; üstü düşüş. */
export const WEATHER_STALE_MS = 3 * 60 * 60_000;
/** Saat anomalisi toleransı (09 §9.2.1-3: fark ≤ 2 dk kabul edilir). */
export const WEATHER_CLOCK_TOLERANCE_MS = 2 * 60_000;

/** Etkin yoğunluk kelepçesi — mevcut motorun [0.45, 1.1] aralığı (09 §9.1.2-5). */
export const DENSITY_MIN = 0.45;
export const DENSITY_MAX = 1.1;

/** Orchestrate girdisindeki mod (depo tipiyle aynı literaller; lib katmanı depoya bağımlı olmaz). */
export type OrchestrateMode = 'off' | 'calm' | 'full';

/**
 * Görsel parçacık kararı. `'rain'` yeni hava parçacığıdır (Bölüm 08'in
 * kaydı); takvim türleri `AmbientParticle` ile aynıdır.
 */
export type EffectiveParticleKind = AmbientParticle | 'rain';

export interface OrchestrateInput {
  /**
   * Takvim varsayılanı — `getAmbienceProfile` çıktısı. Girdideki
   * mevsim/faz buradandır (`profile.season` / `profile.phase`); etiket ve
   * palet kimliği hava etkisiyle değişmez.
   */
  profile: AmbienceProfile;
  /** Hava anlık görüntüsü; yoksa/geçersizse takvim varsayılanı (fail-closed). */
  weather: WeatherSnapshotInput | null;
  /** Şu an (epoch ms). Açıkça verilir; orkestratör saati okumaz (09 §9.2.3). */
  now: number;
  /** Ambiyans modu. `off` kapısı havayı da keser (katman 1). Varsayılan `calm`. */
  mode?: OrchestrateMode;
  /**
   * Hava tercihi. Yalnızca açıkça `true` ise hava ezmesi uygulanır
   * (varsayılan kapalı, fail-closed; 09 §9.4.2). `false`/belirsiz →
   * çıktı tazeliği `none`, takvim varsayılanı bire bir.
   */
  weatherEnabled?: boolean;
  /** Kullanıcı bildirimli deniz-kenarı bağlamı (09 §9.4.3, katman 4). */
  coastalContext?: boolean;
  /**
   * Yatak opt-in tercihi. Faz 1'de orkestratör yatak üretmez (Bölüm 07
   * yatak tanımlamadıkça `audio.kind` yalnızca `accent|none` — 09 §9.3.3);
   * alan ileride ses katmanına köprü olması için kabul edilir.
   */
  bedEnabled?: boolean;
}

export interface EffectiveAmbience {
  /** Takvim profili — etiket/palet kaynağı, girdiyle aynı nesne (ezilmez). */
  profile: AmbienceProfile;
  /** `profile.season` aynası (kolaylık). */
  season: Season;
  /** `profile.phase` aynası (kolaylık). */
  phase: DayPhase;
  /**
   * Etkin tazelik: hava kapalıyken, geçersizken veya >3 sa bayatken `none`.
   * Rozet ve ezme kararı buradan okunur (09 §9.2.2).
   */
  weatherFreshness: WeatherFreshness;
  /** Ezmesi uygulanan koşul; `weatherFreshness === 'none'` ise null. */
  weatherCondition: WeatherCondition | null;
  /** Şiddet bandı (09 §9.1.5); etki yokken null. */
  intensityBand: IntensityBand | null;
  visual: {
    particleKind: EffectiveParticleKind;
    /** [0.45, 1.1] kelepçeli etkin yoğunluk çarpanı. */
    densityEffective: number;
    /** Saatin üreteceği esinti darbesi açık mı (mod kapalıysa kapalı). */
    gustEnabled: boolean;
    /** [0, 1] esinti gücü (09 §9.1.5 bantları + §9.2.4 bayat tavanı). */
    gustStrength: number;
    /** [0, 1] ton çarpanı; 1 = nötr (sis/fırtına kısıcısı < 1). */
    tintModifier: number;
  };
  audio: {
    /** Faz 1'de yalnızca `accent | none`; `bed` Bölüm 07 tanımına bağlıdır. */
    kind: 'accent' | 'bed' | 'none';
    /** `accent` iken etkin vurgu adayının kimliği (AmbientAccent adı). */
    cueId: string | null;
    /** Tip güvenli ayna: etkin vurgu adayı. */
    accent: AmbientAccent | null;
    /** Yalnızca `accent` için; {15, 27, 45} kovalarından (`schedule.ts`). */
    cadenceMinutes: number | null;
    /** [0, 1]; master tavan yine ses katmanının (0.05 × seviye). */
    gainScale: number;
  };
  /** Katman 4 uygulandı mı (taze + uyumlu koşul + bağlam açık)? */
  coastalContextApplied: boolean;
  /* Düz aynalar — yukarıdaki iç içe alanlarla bire bir aynı değerler.
     Tüketiciler (görsel/ses) iç içe biçimi esas alır; aynalar kolaylık içindir. */
  particleKind: EffectiveParticleKind;
  densityEffective: number;
  gustEnabled: boolean;
  gustStrength: number;
  tintModifier: number;
  accent: AmbientAccent | null;
  cueId: string | null;
  cadenceMinutes: number | null;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const clampDensity = (value: number): number =>
  Math.min(DENSITY_MAX, Math.max(DENSITY_MIN, value));

export const isWeatherCondition = (value: unknown): value is WeatherCondition =>
  typeof value === 'string' &&
  (WEATHER_CONDITIONS as readonly string[]).includes(value);

/** Şiddet bandı (09 §9.1.5): zayıf <0.20, orta 0.20–0.59, şiddetli ≥0.60. */
export const intensityBandFor = (severity: number): IntensityBand | null => {
  if (!Number.isFinite(severity)) return null;
  const clamped = clamp01(severity);
  if (clamped < 0.2) return 'weak';
  if (clamped < 0.6) return 'moderate';
  return 'strong';
};

/**
 * Anlık görüntüyü yapısal olarak doğrular ve kanonik biçime çevirir
 * (09 §9.2.1): bilinmeyen koşul, sonlu olmayan/eksik şiddet veya geçersiz
 * veri zamanı → tam ret (kısmi kullanım yok). Aralık dışı şiddet
 * kıskaçlanır, reddedilmez. Eski alan adları (`intensity`, `updatedAt`,
 * `receivedAt`, `windIntensity`) da kabul edilir.
 *
 * Zaman anomalisi (gelecek damgası vb.) burada **değerlendirilmez**;
 * o `now` gerektirir ve `weatherFreshnessAt` içindedir.
 */
export const normalizeWeatherSnapshot = (
  snapshot: WeatherSnapshotInput | null | undefined,
): WeatherSnapshot | null => {
  if (!snapshot || typeof snapshot !== 'object') return null;

  const raw = snapshot as unknown as Record<string, unknown>;

  if (!isWeatherCondition(raw.condition)) return null;

  const severityRaw = raw.severity ?? raw.intensity;
  if (typeof severityRaw !== 'number' || !Number.isFinite(severityRaw)) return null;

  const updatedRaw = raw.updatedAtMs ?? raw.updatedAt;
  if (typeof updatedRaw !== 'number' || !Number.isFinite(updatedRaw)) return null;

  const windRaw = raw.windSeverity ?? raw.windIntensity;
  const windSeverity =
    typeof windRaw === 'number' && Number.isFinite(windRaw) ? clamp01(windRaw) : null;

  const receivedRaw = raw.receivedAtMs ?? raw.receivedAt;
  const receivedAtMs =
    typeof receivedRaw === 'number' && Number.isFinite(receivedRaw)
      ? receivedRaw
      : updatedRaw;

  return {
    condition: raw.condition,
    severity: clamp01(severityRaw),
    windSeverity,
    updatedAtMs: updatedRaw,
    receivedAtMs,
    placeLabel: typeof raw.placeLabel === 'string' ? raw.placeLabel : '',
    source: typeof raw.source === 'string' ? raw.source : '',
  };
};

/**
 * Tazelik (09 §9.2.4): yaş ≤45 dk `fresh`, ≤3 sa `stale`, üstü yok/geçersiz
 * `none`. Yalnızca anlık görüntü + `now` dikkate alınır; tercih (hava açık
 * mı) burada değildir — o `orchestrate` katmanındadır.
 *
 * Zaman anomalisi reddi (09 §9.2.1-3, ≤2 dk toleransla): veri zamanı
 * `now`'dan ilerideyse veya alım anından **sonra** ise (nedensellik dışı)
 * görüntü güvenilmezdir. Not: veri zamanının alım anından önce olması
 * olağandır (sağlayıcı üretir, istemci sonra alır); reddedilen yön
 * "veri, alınmadan önce var olamaz" yönüdür.
 */
export const weatherFreshnessAt = (
  snapshot: WeatherSnapshotInput | null | undefined,
  now: number,
): WeatherFreshness => {
  if (!Number.isFinite(now)) return 'none';

  const normalized = normalizeWeatherSnapshot(snapshot);
  if (!normalized) return 'none';

  if (normalized.updatedAtMs > now + WEATHER_CLOCK_TOLERANCE_MS) return 'none';
  if (normalized.updatedAtMs > normalized.receivedAtMs + WEATHER_CLOCK_TOLERANCE_MS) {
    return 'none';
  }

  const ageMs = Math.max(0, now - normalized.updatedAtMs);
  if (ageMs <= WEATHER_FRESH_MS) return 'fresh';
  if (ageMs <= WEATHER_STALE_MS) return 'stale';
  return 'none';
};

/** Bant içi esinti gücü (09 §9.1.5): zayıf ≤0.3, orta 0.3–0.7, şiddetli ≥0.7. */
const gustForBand = (raw: number, band: IntensityBand): number => {
  const r = clamp01(raw);
  if (band === 'weak') return Math.min(r, 0.3);
  if (band === 'moderate') return Math.min(0.7, Math.max(0.3, 0.3 + ((r - 0.2) / 0.4) * 0.4));
  return Math.min(1, Math.max(0.7, 0.7 + ((r - 0.6) / 0.4) * 0.3));
};

/** Koşul başına yoğunluk çarpanı (09 §9.1.4 tablosu). */
const DENSITY_MULTIPLIER: Record<WeatherCondition, number> = {
  clear: 1,
  rain: 1,
  snow: 1.1,
  wind: 1.05,
  storm: 1.1,
  fog: 0.8,
};

/** Ton kısıcı (09 §9.1.4): sis 0.6, fırtına 0.8, ötekisi nötr 1. */
const tintFor = (condition: WeatherCondition): number => {
  if (condition === 'fog') return 0.6;
  if (condition === 'storm') return 0.8;
  return 1;
};

/** Deniz-kenarı bağlamıyla uyumlu koşul kümesi (09 §9.4.3). */
const COASTAL_CONDITIONS: readonly WeatherCondition[] = ['wind', 'storm'];

/**
 * Saf orkestratör (09 §9.2.3): takvim profili + (varsa) hava anlık görüntüsü
 * + tercihler → etkin ambiyans. Ağ/saat/depo okumaz; `now` verilir.
 *
 * Kural zinciri: kapılar (mod) > hava ezmesi (§9.1.4 tablosu; yalnızca
 * hava açık + taze/bayat-etiketli görüntü varken) > bağlam (katman 4;
 * yalnızca taze + uyumlu koşulda esinti inceltmesi) > takvim varsayılanı.
 * Bayat durumda ezme sürer ama yoğunluk çarpanı 1'e çekilir ve esinti
 * orta banda tavanlanır (09 §9.2.4); yatak Faz 1'de üretilmez.
 */
const orchestrateFromInput = (input: OrchestrateInput): EffectiveAmbience => {
  const { profile } = input;
  const mode: OrchestrateMode = input.mode ?? 'calm';

  // Katman 3 ön koşulu: hava açık + yapısal/zamansal olarak geçerli görüntü.
  const snapshot = normalizeWeatherSnapshot(input.weather);
  let freshness: WeatherFreshness = 'none';
  if (input.weatherEnabled === true && mode !== 'off' && snapshot) {
    freshness = weatherFreshnessAt(snapshot, input.now);
  }
  const overrideActive = freshness !== 'none' && snapshot !== null;
  const condition: WeatherCondition | null = overrideActive ? snapshot.condition : null;
  const severity = snapshot ? snapshot.severity : 0;
  const band: IntensityBand | null =
    overrideActive && condition ? intensityBandFor(severity) : null;

  // Katman 2 (takvim varsayılanı) → katman 3 (hava ezmesi, §9.1.4).
  let particleKind: EffectiveParticleKind = profile.particle;
  let accentCandidate: AmbientAccent = profile.accent;
  let multiplier = 1;

  if (overrideActive && condition) {
    switch (condition) {
      case 'rain':
        particleKind = 'rain';
        accentCandidate = 'wind';
        break;
      case 'storm':
        particleKind = 'rain';
        accentCandidate = 'wind';
        break;
      case 'snow':
        particleKind = 'snow';
        accentCandidate = profile.phase === 'night' ? 'wind' : 'hush';
        break;
      case 'wind':
        accentCandidate = 'wind';
        break;
      case 'fog':
      case 'clear':
        break;
    }
    multiplier = DENSITY_MULTIPLIER[condition];
    if (freshness === 'stale') {
      // 09 §9.2.4: bayat görüntüde şiddet artışı uygulanmaz.
      multiplier = 1;
    } else if (band === 'weak') {
      // 09 §9.1.5: zayıf bantta çarpan, bandın altına doğru ölçeklenir.
      multiplier = 1 + (multiplier - 1) * clamp01(severity / 0.2);
    }
  }

  const densityEffective = clampDensity(profile.density * multiplier);

  // Katman 1 kapısı (mod): ses adayı yalnızca mod açıkken üretilir.
  const audioActive = mode !== 'off';
  const accent: AmbientAccent | null = audioActive ? accentCandidate : null;
  const cadenceMinutes = accent ? ACCENT_GAP_MINUTES[accent] : null;

  // Katman 4 (bağlam): yalnızca taze + uyumlu koşulda ince ayar (09 §9.4.3).
  const coastalContextApplied =
    input.coastalContext === true &&
    freshness === 'fresh' &&
    condition !== null &&
    COASTAL_CONDITIONS.includes(condition);

  // Esinti: saat atışı bunu taşır (09 §9.3.2-1); yeni zamanlayıcı yoktur.
  let gustStrength = 0;
  if (accent) {
    if (
      overrideActive &&
      condition !== null &&
      (condition === 'wind' || condition === 'storm' || condition === 'rain') &&
      band
    ) {
      gustStrength = gustForBand(snapshot?.windSeverity ?? severity, band);
    } else {
      gustStrength = accent === 'wind' ? 0.6 : 0.3;
    }
    if (coastalContextApplied) gustStrength += 0.15;
    if (freshness === 'stale') gustStrength = Math.min(gustStrength, 0.7);
    gustStrength = clamp01(gustStrength);
  }
  const gustEnabled = accent !== null;

  const tintModifier = overrideActive && condition ? tintFor(condition) : 1;

  const visual = {
    particleKind,
    densityEffective,
    gustEnabled,
    gustStrength,
    tintModifier,
  };

  return {
    profile,
    season: profile.season,
    phase: profile.phase,
    weatherFreshness: freshness,
    weatherCondition: condition,
    intensityBand: band,
    visual,
    audio: {
      kind: accent ? 'accent' : 'none',
      cueId: accent,
      accent,
      cadenceMinutes,
      gainScale: accent ? 1 : 0,
    },
    coastalContextApplied,
    particleKind: visual.particleKind,
    densityEffective: visual.densityEffective,
    gustEnabled: visual.gustEnabled,
    gustStrength: visual.gustStrength,
    tintModifier: visual.tintModifier,
    accent,
    cueId: accent,
    cadenceMinutes,
  };
};

/** Tercihler (pozisyonel imzanın üçüncü argümanı; alanlar `OrchestrateInput` ile aynı). */
export interface OrchestratePrefs {
  mode?: OrchestrateMode;
  weatherEnabled?: boolean;
  coastalContext?: boolean;
  bedEnabled?: boolean;
}

/**
 * Saf orkestratör (09 §9.2.3).
 *
 * İki eşdeğer çağrı biçimi vardır:
 * - `orchestrate(input)` — nesne girdisi (hook burayı kullanır).
 * - `orchestrate(profile, weather, prefs, now)` — belgedeki pozisyonel
 *   imza (görsel katman burayı kullanır).
 *
 * İkisi de aynı `orchestrateFromInput` çekirdeğine gider; `weather`
 * kanonik (`severity`/`updatedAtMs`) veya belge (`intensity`/`updatedAt`)
 * adlarıyla verilebilir.
 */
export function orchestrate(input: OrchestrateInput): EffectiveAmbience;
export function orchestrate(
  profile: AmbienceProfile,
  weather: WeatherSnapshotInput | null,
  prefs: OrchestratePrefs,
  now: number,
): EffectiveAmbience;
export function orchestrate(
  inputOrProfile: OrchestrateInput | AmbienceProfile,
  weather?: WeatherSnapshotInput | null,
  prefs?: OrchestratePrefs,
  now?: number,
): EffectiveAmbience {
  const input: OrchestrateInput =
    'profile' in inputOrProfile
      ? inputOrProfile
      : {
          ...(prefs ?? {}),
          profile: inputOrProfile,
          weather: weather ?? null,
          now: now ?? Number.NaN,
        };
  return orchestrateFromInput(input);
}
