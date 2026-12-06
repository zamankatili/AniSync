import { describe, expect, it } from 'vitest';
import { getAmbienceProfile, type AmbienceProfile } from './season';
import {
  DENSITY_MAX,
  DENSITY_MIN,
  intensityBandFor,
  normalizeWeatherSnapshot,
  orchestrate,
  weatherFreshnessAt,
  type LegacyWeatherSnapshot,
  type OrchestrateInput,
  type WeatherSnapshot,
} from './orchestrate';

/**
 * Saf orkestratör testleri (09 §9.6.2).
 *
 * 48 etkin hücre tek tek yazılmaz; §9.1.4 tablosu kural testleriyle
 * sabitlenir: 6 koşul × bantlar × gündüz/gece temsili profiller, tazelik
 * sınırları (44/45/46 dk, 179/180/181 dk), kelepçe özellikleri ve
 * etiket alanlarının (season/phase/palette) girdiden bağımsızlığı.
 */

const NOW = 1_800_000_000_000;
const MIN = 60_000;

const profileAt = (month: number, hour: number): AmbienceProfile =>
  getAmbienceProfile(new Date(2026, month, 15, hour, 0, 0), 'north');

const springDay = () => profileAt(2, 12); // petal / birds / 0.85
const springNight = () => profileAt(2, 22); // petal / crickets / 0.85
const summerDay = () => profileAt(6, 12); // mote / birds / 0.45
const summerNight = () => profileAt(6, 22); // firefly / crickets / 0.6
const autumnDay = () => profileAt(9, 12); // leaf / wind / 0.9
const autumnNight = () => profileAt(9, 22); // leaf / crickets / 0.9
const winterDay = () => profileAt(0, 12); // snow / hush / 1.1
const winterNight = () => profileAt(0, 22); // snow / wind / 1.1

const snap = (
  condition: WeatherSnapshot['condition'],
  severity: number,
  ageMin: number,
  windSeverity: number | null = null,
): WeatherSnapshot => ({
  condition,
  severity,
  windSeverity,
  updatedAtMs: NOW - ageMin * MIN,
  receivedAtMs: NOW - ageMin * MIN + 60_000,
  placeLabel: 'Test',
  source: 'test',
});

const run = (
  profile: AmbienceProfile,
  weather: WeatherSnapshot | null,
  overrides: Partial<OrchestrateInput> = {},
) =>
  orchestrate({
    profile,
    weather,
    now: NOW,
    mode: 'calm',
    weatherEnabled: true,
    ...overrides,
  });

interface Case {
  name: string;
  profile: () => AmbienceProfile;
  weather: WeatherSnapshot | null;
  overrides?: Partial<OrchestrateInput>;
  particle: string;
  accent: string | null;
  cadence: number | null;
  density: number;
  freshness: string;
  condition: string | null;
  tint: number;
  gust: number;
}

const CASES: Case[] = [
  // — Takvim varsayılanı (hava yok) bire bir korunur (§9.1.3) —
  {
    name: 'hava yok: ilkbahar gündüz takvim bire bir',
    profile: springDay, weather: null,
    particle: 'petal', accent: 'birds', cadence: 15, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  {
    name: 'hava yok: kış gecesi takvim bire bir',
    profile: winterNight, weather: null,
    particle: 'snow', accent: 'wind', cadence: 45, density: 1.1,
    freshness: 'none', condition: null, tint: 1, gust: 0.6,
  },
  // — clear: ezme yok, girdi tazeliği gerekir (A) —
  {
    name: 'clear yaz gecesi: takvim korunur',
    profile: summerNight, weather: snap('clear', 0.5, 5),
    particle: 'firefly', accent: 'crickets', cadence: 27, density: 0.6,
    freshness: 'fresh', condition: 'clear', tint: 1, gust: 0.3,
  },
  {
    name: 'clear sonbahar gündüz zayıf: takvim korunur',
    profile: autumnDay, weather: snap('clear', 0.1, 5),
    particle: 'leaf', accent: 'wind', cadence: 45, density: 0.9,
    freshness: 'fresh', condition: 'clear', tint: 1, gust: 0.6,
  },
  // — rain: rain parçacığı + wind vurgusu (§9.1.4) —
  {
    name: 'rain yaz gündüz orta: blend (0.45×1.0)',
    profile: summerDay, weather: snap('rain', 0.5, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.45,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.6,
  },
  {
    name: 'rain ilkbahar gecesi şiddetli: crickets ezilir',
    profile: springNight, weather: snap('rain', 0.9, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.85,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.925,
  },
  {
    name: 'rain sonbahar gecesi zayıf: esinti ≤0.3',
    profile: autumnNight, weather: snap('rain', 0.1, 5, 0.1),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.9,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.1,
  },
  {
    name: 'rain kış gündüz orta: kar parçacığı ezilir',
    profile: winterDay, weather: snap('rain', 0.5, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 1.1,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.6,
  },
  // — snow: kış kuralı her mevsimde (§9.1.4) —
  {
    name: 'snow yaz gündüz orta: hush + ×1.1',
    profile: summerDay, weather: snap('snow', 0.5, 5),
    particle: 'snow', accent: 'hush', cadence: 45, density: 0.495,
    freshness: 'fresh', condition: 'snow', tint: 1, gust: 0.3,
  },
  {
    name: 'snow ilkbahar gecesi orta: gece wind kuralı',
    profile: springNight, weather: snap('snow', 0.5, 5),
    particle: 'snow', accent: 'wind', cadence: 45, density: 0.935,
    freshness: 'fresh', condition: 'snow', tint: 1, gust: 0.6,
  },
  {
    name: 'snow kış gündüz: yoğunluk tavana kelepçelenir',
    profile: winterDay, weather: snap('snow', 0.5, 5),
    particle: 'snow', accent: 'hush', cadence: 45, density: 1.1,
    freshness: 'fresh', condition: 'snow', tint: 1, gust: 0.3,
  },
  // — wind: parçacık kalır, vurgu wind, esinti şiddetten —
  {
    name: 'wind ilkbahar gündüz zayıf: petal kalır, esinti ≤0.3',
    profile: springDay, weather: snap('wind', 0.1, 5, 0.1),
    particle: 'petal', accent: 'wind', cadence: 45, density: 0.87125,
    freshness: 'fresh', condition: 'wind', tint: 1, gust: 0.1,
  },
  {
    name: 'wind sonbahar gündüz şiddetli: esinti ≥0.7',
    profile: autumnDay, weather: snap('wind', 0.9, 5, 0.9),
    particle: 'leaf', accent: 'wind', cadence: 45, density: 0.945,
    freshness: 'fresh', condition: 'wind', tint: 1, gust: 0.925,
  },
  {
    name: 'wind yaz gecesi orta: ayrı windSeverity bantlar',
    profile: summerNight, weather: snap('wind', 0.5, 5, 0.4),
    particle: 'firefly', accent: 'wind', cadence: 45, density: 0.63,
    freshness: 'fresh', condition: 'wind', tint: 1, gust: 0.5,
  },
  // — storm: rain parçacığı + ton kısıcı; şimşek/gürültü yok (C) —
  {
    name: 'storm ilkbahar gecesi şiddetli: rain + tint 0.8',
    profile: springNight, weather: snap('storm', 0.9, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.935,
    freshness: 'fresh', condition: 'storm', tint: 0.8, gust: 0.925,
  },
  {
    name: 'storm yaz gündüz orta',
    profile: summerDay, weather: snap('storm', 0.5, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.495,
    freshness: 'fresh', condition: 'storm', tint: 0.8, gust: 0.6,
  },
  {
    name: 'storm kış gecesi zayıf: kar ezilir, tavanda kalır',
    profile: winterNight, weather: snap('storm', 0.1, 5),
    particle: 'rain', accent: 'wind', cadence: 45, density: 1.1,
    freshness: 'fresh', condition: 'storm', tint: 0.8, gust: 0.1,
  },
  // — fog: yeni parçacık yok, ×0.8 + ton kısıcı —
  {
    name: 'fog sonbahar gündüz orta: leaf + wind korunur, ×0.8',
    profile: autumnDay, weather: snap('fog', 0.5, 5),
    particle: 'leaf', accent: 'wind', cadence: 45, density: 0.72,
    freshness: 'fresh', condition: 'fog', tint: 0.6, gust: 0.6,
  },
  {
    name: 'fog yaz gündüz zayıf: yoğunluk alt sınıra kelepçe',
    profile: summerDay, weather: snap('fog', 0.1, 5),
    particle: 'mote', accent: 'birds', cadence: 15, density: 0.45,
    freshness: 'fresh', condition: 'fog', tint: 0.6, gust: 0.3,
  },
  {
    name: 'fog kış gecesi şiddetli: snow + wind korunur',
    profile: winterNight, weather: snap('fog', 0.9, 5),
    particle: 'snow', accent: 'wind', cadence: 45, density: 0.88,
    freshness: 'fresh', condition: 'fog', tint: 0.6, gust: 0.6,
  },
  // — Tazelik sınırları (§9.2.4): 44/45 taze, 46 bayat, 180 bayat —
  {
    name: '44 dk: hâlâ taze, ezme tam',
    profile: summerDay, weather: snap('rain', 0.9, 44),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.45,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.925,
  },
  {
    name: 'tam 45 dk: taze sınırında',
    profile: springDay, weather: snap('rain', 0.5, 45),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.85,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.6,
  },
  {
    name: '46 dk bayat: ezme sürer ama yoğunluk çarpanı 1',
    profile: summerDay, weather: snap('snow', 0.6, 46),
    particle: 'snow', accent: 'hush', cadence: 45, density: 0.45,
    freshness: 'stale', condition: 'snow', tint: 1, gust: 0.3,
  },
  {
    name: '179 dk bayat fırtına: esinti orta banda tavanlanır',
    profile: springNight, weather: snap('storm', 0.9, 179),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.85,
    freshness: 'stale', condition: 'storm', tint: 0.8, gust: 0.7,
  },
  {
    name: 'tam 180 dk: bayat sınırında, ezme sürer',
    profile: autumnDay, weather: snap('rain', 0.5, 180),
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.9,
    freshness: 'stale', condition: 'rain', tint: 1, gust: 0.6,
  },
  {
    name: '181 dk: fail-closed düşüş, takvim bire bir',
    profile: springNight, weather: snap('rain', 0.9, 181),
    particle: 'petal', accent: 'crickets', cadence: 27, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  // — Geçersiz görüntüler fail-closed düşer —
  {
    name: 'gelecek damgası reddi: takvim sürer',
    profile: springDay,
    weather: {
      condition: 'rain', severity: 0.9, windSeverity: null,
      updatedAtMs: NOW + 10 * MIN, receivedAtMs: NOW + 11 * MIN,
      placeLabel: 'Test', source: 'test',
    },
    particle: 'petal', accent: 'birds', cadence: 15, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  {
    name: 'NaN şiddet reddi: takvim sürer',
    profile: springDay, weather: snap('rain', Number.NaN, 5),
    particle: 'petal', accent: 'birds', cadence: 15, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  {
    name: 'bilinmeyen koşul reddi: takvim sürer',
    profile: springDay,
    weather: { ...snap('rain', 0.5, 5), condition: 'hail' as WeatherSnapshot['condition'] },
    particle: 'petal', accent: 'birds', cadence: 15, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  // — Kapılar: hava tercihi ve mod (katman 1) —
  {
    name: 'hava kapalıyken taze görüntü kullanılmaz',
    profile: springNight, weather: snap('rain', 0.9, 5),
    overrides: { weatherEnabled: false },
    particle: 'petal', accent: 'crickets', cadence: 27, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0.3,
  },
  {
    name: 'mod off: ses adayı ve esinti yok, hava kesilir',
    profile: springDay, weather: snap('storm', 0.9, 5),
    overrides: { mode: 'off' },
    particle: 'petal', accent: null, cadence: null, density: 0.85,
    freshness: 'none', condition: null, tint: 1, gust: 0,
  },
  // — Bağlam (katman 4): taze + wind/storm ise esinti inceltmesi —
  {
    name: 'deniz kenarı + taze wind şiddetli: esinti artar',
    profile: springDay, weather: snap('wind', 0.9, 5, 0.9),
    overrides: { coastalContext: true },
    particle: 'petal', accent: 'wind', cadence: 45, density: 0.8925,
    freshness: 'fresh', condition: 'wind', tint: 1, gust: 1,
  },
  {
    name: 'deniz kenarı + taze rain: uyumsuz koşul, etkisiz',
    profile: summerDay, weather: snap('rain', 0.5, 5),
    overrides: { coastalContext: true },
    particle: 'rain', accent: 'wind', cadence: 45, density: 0.45,
    freshness: 'fresh', condition: 'rain', tint: 1, gust: 0.6,
  },
  {
    name: 'deniz kenarı + bayat wind: bağlam uygulanmaz',
    profile: springDay, weather: snap('wind', 0.9, 60, 0.9),
    overrides: { coastalContext: true },
    particle: 'petal', accent: 'wind', cadence: 45, density: 0.85,
    freshness: 'stale', condition: 'wind', tint: 1, gust: 0.7,
  },
];

describe('orchestrate — kural zinciri tablosu', () => {
  it.each(CASES)('$name', (c) => {
    const profile = c.profile();
    const result = run(profile, c.weather, c.overrides);

    expect(result.visual.particleKind, 'particleKind').toBe(c.particle);
    expect(result.particleKind, 'flat particleKind mirror').toBe(c.particle);
    expect(result.audio.accent, 'accent').toBe(c.accent);
    expect(result.audio.cueId, 'cueId').toBe(c.accent);
    expect(result.audio.cadenceMinutes, 'cadence').toBe(c.cadence);
    expect(result.visual.densityEffective, 'density').toBeCloseTo(c.density, 10);
    expect(result.densityEffective, 'flat density mirror').toBeCloseTo(c.density, 10);
    expect(result.weatherFreshness, 'freshness').toBe(c.freshness);
    expect(result.weatherCondition, 'condition').toBe(c.condition);
    expect(result.visual.tintModifier, 'tint').toBeCloseTo(c.tint, 10);
    expect(result.visual.gustStrength, 'gustStrength').toBeCloseTo(c.gust, 10);
    expect(result.visual.gustEnabled, 'gustEnabled').toBe(c.accent !== null);

    if (c.accent) {
      expect(result.audio.kind).toBe('accent');
      expect(result.audio.gainScale).toBe(1);
    } else {
      expect(result.audio.kind).toBe('none');
      expect(result.audio.gainScale).toBe(0);
    }

    // Blend sınırı: etiket ve palet kimliği girdiden bağımsızdır.
    expect(result.profile).toBe(profile);
    expect(result.profile.palette).toBe(profile.palette);
    expect(result.season).toBe(profile.season);
    expect(result.phase).toBe(profile.phase);
  });

  it('deniz kenarı bayrağı sonuçta işaretlidir (uyumlu+taze)', () => {
    const applied = run(springDay(), snap('wind', 0.5, 5, 0.5), { coastalContext: true });
    const plain = run(springDay(), snap('wind', 0.5, 5, 0.5), { coastalContext: false });
    expect(applied.coastalContextApplied).toBe(true);
    expect(plain.coastalContextApplied).toBe(false);
    expect(applied.visual.gustStrength).toBeCloseTo(plain.visual.gustStrength + 0.15, 10);
    // Bağlam tek başına ses üretmez: aday hâlâ wind vurgusu.
    expect(applied.audio.accent).toBe('wind');
    expect(applied.audio.kind).toBe('accent');
  });
});

describe('orchestrate — pozisyonel imza ve legacy zarf (entegrasyon uyumu)', () => {
  it('orchestrate(profile, weather, prefs, now) nesne imzasıyla aynı sonucu verir', () => {
    const profile = springNight();
    const weather = snap('storm', 0.9, 5, 0.9);
    const prefs = { weatherEnabled: true, coastalContext: true, bedEnabled: false };

    const positional = orchestrate(profile, weather, prefs, NOW);
    const objectForm = orchestrate({ profile, weather, now: NOW, ...prefs });

    expect(positional).toEqual(objectForm);
    expect(positional.visual.particleKind).toBe('rain');
    expect(positional.coastalContextApplied).toBe(true);
  });

  it('belge adlarıyla (intensity/updatedAt) gelen zarf tip güvenliğiyle kabul edilir', () => {
    const legacy: LegacyWeatherSnapshot = {
      condition: 'rain',
      intensity: 0.5,
      windIntensity: null,
      updatedAt: NOW - 5 * MIN,
      receivedAt: NOW - 4 * MIN,
      placeLabel: 'Test',
      source: 'test',
    };

    const result = orchestrate(summerDay(), legacy, { weatherEnabled: true }, NOW);
    expect(result.visual.particleKind).toBe('rain');
    expect(result.audio.accent).toBe('wind');
    expect(result.weatherFreshness).toBe('fresh');
  });
});

describe('orchestrate — kelepçe özellikleri', () => {
  const conditions: WeatherSnapshot['condition'][] = [
    'clear', 'rain', 'snow', 'wind', 'storm', 'fog',
  ];
  const severities = [-0.5, 0, 0.1, 0.19, 0.2, 0.59, 0.6, 1, 1.5];

  it('her girdide aralıklar ve kadans kovası korunur', () => {
    const profiles = [springDay(), summerDay(), winterNight(), autumnDay()];
    for (const profile of profiles) {
      for (const condition of conditions) {
        for (const severity of severities) {
          for (const ageMin of [5, 60]) {
            const result = run(profile, snap(condition, severity, ageMin, severity));
            expect(result.visual.densityEffective).toBeGreaterThanOrEqual(DENSITY_MIN);
            expect(result.visual.densityEffective).toBeLessThanOrEqual(DENSITY_MAX);
            expect(result.visual.gustStrength).toBeGreaterThanOrEqual(0);
            expect(result.visual.gustStrength).toBeLessThanOrEqual(1);
            expect(result.visual.tintModifier).toBeGreaterThanOrEqual(0);
            expect(result.visual.tintModifier).toBeLessThanOrEqual(1);
            expect([15, 27, 45, null]).toContain(result.audio.cadenceMinutes);
            expect(result.profile).toBe(profile);
            expect(result.profile.palette).toBe(profile.palette);
            if (ageMin === 60) {
              // Bayat: esinti orta banda tavanlı (09 §9.2.4).
              expect(result.visual.gustStrength).toBeLessThanOrEqual(0.7);
            }
          }
        }
      }
    }
  });

  it('deterministiktir: aynı girdi aynı çıktı', () => {
    const profile = springNight();
    const weather = snap('storm', 0.7, 10, 0.4);
    expect(run(profile, weather)).toEqual(run(profile, weather));
  });

  it('girdileri mutasyona uğratmaz', () => {
    const profile = summerDay();
    const weather = snap('snow', 0.8, 5);
    const profileCopy = { ...profile };
    const weatherCopy = { ...weather };
    run(profile, weather);
    expect(profile).toEqual(profileCopy);
    expect(weather).toEqual(weatherCopy);
  });
});

describe('intensityBandFor', () => {
  it('bant sınırları 0.20 / 0.60 ile sabitlenir', () => {
    expect(intensityBandFor(0)).toBe('weak');
    expect(intensityBandFor(0.19)).toBe('weak');
    expect(intensityBandFor(0.2)).toBe('moderate');
    expect(intensityBandFor(0.59)).toBe('moderate');
    expect(intensityBandFor(0.6)).toBe('strong');
    expect(intensityBandFor(1)).toBe('strong');
  });

  it('aralık dışı kıskaçlanır, sonlu olmayan null döner', () => {
    expect(intensityBandFor(-1)).toBe('weak');
    expect(intensityBandFor(2)).toBe('strong');
    expect(intensityBandFor(Number.NaN)).toBeNull();
    expect(intensityBandFor(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('weatherFreshnessAt / normalizeWeatherSnapshot', () => {
  it('44/45 dk taze, 46/180 dk bayat, 181 dk none', () => {
    expect(weatherFreshnessAt(snap('rain', 0.5, 44), NOW)).toBe('fresh');
    expect(weatherFreshnessAt(snap('rain', 0.5, 45), NOW)).toBe('fresh');
    expect(weatherFreshnessAt(snap('rain', 0.5, 46), NOW)).toBe('stale');
    expect(weatherFreshnessAt(snap('rain', 0.5, 180), NOW)).toBe('stale');
    expect(weatherFreshnessAt(snap('rain', 0.5, 181), NOW)).toBe('none');
    expect(weatherFreshnessAt(null, NOW)).toBe('none');
  });

  it('2 dk tolerans içinde gelecek damgası taze sayılır, ötesi reddedilir', () => {
    const withinTolerance: WeatherSnapshot = {
      condition: 'rain', severity: 0.5, windSeverity: null,
      updatedAtMs: NOW + MIN, receivedAtMs: NOW + 2 * MIN,
      placeLabel: '', source: 'test',
    };
    expect(weatherFreshnessAt(withinTolerance, NOW)).toBe('fresh');

    const beyondTolerance: WeatherSnapshot = {
      ...withinTolerance,
      updatedAtMs: NOW + 10 * MIN,
      receivedAtMs: NOW + 11 * MIN,
    };
    expect(weatherFreshnessAt(beyondTolerance, NOW)).toBe('none');
  });

  it('veri zamanı alım anından sonra ise (nedensellik dışı) reddedilir', () => {
    const impossible: WeatherSnapshot = {
      condition: 'rain', severity: 0.5, windSeverity: null,
      updatedAtMs: NOW, receivedAtMs: NOW - 10 * MIN,
      placeLabel: '', source: 'test',
    };
    expect(weatherFreshnessAt(impossible, NOW)).toBe('none');
  });

  it('eski alan adlarıyla (intensity/updatedAt/windIntensity) normalize olur', () => {
    const legacy = {
      condition: 'wind',
      intensity: 0.42,
      windIntensity: 1.4,
      updatedAt: NOW - 5 * MIN,
      receivedAt: NOW - 4 * MIN,
      placeLabel: 'Test',
      source: 'test',
    } satisfies LegacyWeatherSnapshot;

    const normalized = normalizeWeatherSnapshot(legacy);
    expect(normalized).toEqual({
      condition: 'wind',
      severity: 0.42,
      windSeverity: 1,
      updatedAtMs: NOW - 5 * MIN,
      receivedAtMs: NOW - 4 * MIN,
      placeLabel: 'Test',
      source: 'test',
    });
    expect(weatherFreshnessAt(legacy, NOW)).toBe('fresh');
  });

  it('eksik alanlar reddedilir, rüzgâr yokluğu null olarak taşınır', () => {
    expect(normalizeWeatherSnapshot(null)).toBeNull();
    expect(normalizeWeatherSnapshot({ condition: 'rain' } as WeatherSnapshot)).toBeNull();
    expect(normalizeWeatherSnapshot(snap('rain', 0.5, 5))).toMatchObject({
      windSeverity: null,
    });
  });
});
