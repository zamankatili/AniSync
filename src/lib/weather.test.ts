import { describe, expect, it, vi } from 'vitest';
import {
  buildWeatherSnapshot,
  conditionFromWmoCode,
  fetchWeatherForPlace,
  intensityFromPrecipitation,
  parseGeocodingResponse,
  parseStoredWeather,
  roundCoordinate,
  searchCities,
  weatherFreshnessOf,
  WEATHER_FRESH_MS,
  WEATHER_PROVIDER,
  WEATHER_STALE_MS,
  windIntensityFromKmh,
  type FetchFn,
  type WeatherSnapshot,
} from './weather';

/**
 * Hava eşleme kilidi (ağsız, deterministik):
 * WMO → koşul/şiddet tablosu, 45 dk / 3 sa bayatlık sınırları, bozuk şema
 * reddi ve sessiz ağ-hatası düşüşü.
 */

const NOW = 1_800_000_000_000;

const snapshotAt = (fetchedAtMs: number): WeatherSnapshot => ({
  condition: 'rain',
  intensity: 0.5,
  windIntensity: 0.4,
  updatedAt: fetchedAtMs,
  receivedAt: fetchedAtMs,
  placeLabel: 'İstanbul',
  source: WEATHER_PROVIDER,
});

const okFetch = (payload: unknown): FetchFn =>
  vi.fn(async () => ({
    ok: true,
    json: async () => payload,
  })) as unknown as FetchFn;

describe('conditionFromWmoCode', () => {
  it('maps every WMO group', () => {
    for (const code of [0, 1, 2, 3]) expect(conditionFromWmoCode(code)).toBe('clear');
    for (const code of [45, 48]) expect(conditionFromWmoCode(code)).toBe('fog');
    for (const code of [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82]) {
      expect(conditionFromWmoCode(code)).toBe('rain');
    }
    for (const code of [71, 73, 75, 77, 85, 86]) expect(conditionFromWmoCode(code)).toBe('snow');
    for (const code of [95, 96, 99]) expect(conditionFromWmoCode(code)).toBe('storm');
  });

  it('rejects unknown and non-integer codes', () => {
    expect(conditionFromWmoCode(4)).toBeNull();
    expect(conditionFromWmoCode(999)).toBeNull();
    expect(conditionFromWmoCode(61.5)).toBeNull();
    expect(conditionFromWmoCode(Number.NaN)).toBeNull();
    expect(conditionFromWmoCode('rain')).toBeNull();
    expect(conditionFromWmoCode(null)).toBeNull();
    expect(conditionFromWmoCode(undefined)).toBeNull();
  });
});

describe('severity mapping', () => {
  it('interpolates precipitation intensity at the draft points', () => {
    expect(intensityFromPrecipitation(0)).toBe(0);
    expect(intensityFromPrecipitation(0.1)).toBeCloseTo(0.15);
    expect(intensityFromPrecipitation(2.5)).toBeCloseTo(0.35);
    expect(intensityFromPrecipitation(7.6)).toBeCloseTo(0.55);
    expect(intensityFromPrecipitation(25)).toBeCloseTo(0.8);
    expect(intensityFromPrecipitation(50)).toBe(1);
    expect(intensityFromPrecipitation(500)).toBe(1);
    expect(intensityFromPrecipitation(-1)).toBeNull();
    expect(intensityFromPrecipitation(Number.NaN)).toBeNull();
    expect(intensityFromPrecipitation(undefined)).toBeNull();
  });

  it('normalizes wind speed (80 km/h = full)', () => {
    expect(windIntensityFromKmh(0)).toBe(0);
    expect(windIntensityFromKmh(40)).toBeCloseTo(0.5);
    expect(windIntensityFromKmh(80)).toBe(1);
    expect(windIntensityFromKmh(200)).toBe(1);
    expect(windIntensityFromKmh(Number.NaN)).toBeNull();
    expect(windIntensityFromKmh(-5)).toBeNull();
  });

  it('builds a rain snapshot from precip + wind', () => {
    const snap = buildWeatherSnapshot({
      weatherCode: 61,
      windSpeedKmh: 40,
      precipitationMm: 2.5,
      placeLabel: 'İstanbul',
      receivedAtMs: NOW,
    });
    expect(snap).toEqual({
      condition: 'rain',
      intensity: expect.closeTo(0.35),
      windIntensity: 0.5,
      updatedAt: NOW,
      receivedAt: NOW,
      placeLabel: 'İstanbul',
      source: WEATHER_PROVIDER,
    });
  });

  it('falls back to the code baseline without precipitation', () => {
    const heavy = buildWeatherSnapshot({
      weatherCode: 65,
      placeLabel: 'Ankara',
      receivedAtMs: NOW,
    });
    expect(heavy?.condition).toBe('rain');
    expect(heavy?.intensity).toBeCloseTo(0.7);
    expect(heavy?.windIntensity).toBeNull();

    const fog = buildWeatherSnapshot({ weatherCode: 45, placeLabel: 'Rize', receivedAtMs: NOW });
    expect(fog?.condition).toBe('fog');
    expect(fog?.intensity).toBeCloseTo(0.45);

    const clear = buildWeatherSnapshot({
      weatherCode: 0,
      windSpeedKmh: 0,
      placeLabel: 'Antalya',
      receivedAtMs: NOW,
    });
    expect(clear?.condition).toBe('clear');
    expect(clear?.intensity).toBeCloseTo(0.1);
  });

  it('rejects unknown codes, empty labels and bad timestamps', () => {
    expect(
      buildWeatherSnapshot({ weatherCode: 999, placeLabel: 'X', receivedAtMs: NOW }),
    ).toBeNull();
    expect(
      buildWeatherSnapshot({ weatherCode: 61, placeLabel: '  ', receivedAtMs: NOW }),
    ).toBeNull();
    expect(
      buildWeatherSnapshot({ weatherCode: 61, placeLabel: 'X', receivedAtMs: Number.NaN }),
    ).toBeNull();
  });
});

describe('weatherFreshnessOf', () => {
  it('is fresh up to and including 45 minutes', () => {
    expect(weatherFreshnessOf(snapshotAt(NOW - WEATHER_FRESH_MS), NOW - WEATHER_FRESH_MS, NOW)).toBe(
      'fresh',
    );
    expect(
      weatherFreshnessOf(snapshotAt(NOW - WEATHER_FRESH_MS - 1), NOW - WEATHER_FRESH_MS - 1, NOW),
    ).toBe('stale');
  });

  it('is stale up to and including 3 hours, then none', () => {
    expect(weatherFreshnessOf(snapshotAt(NOW - WEATHER_STALE_MS), NOW - WEATHER_STALE_MS, NOW)).toBe(
      'stale',
    );
    expect(
      weatherFreshnessOf(snapshotAt(NOW - WEATHER_STALE_MS - 1), NOW - WEATHER_STALE_MS - 1, NOW),
    ).toBe('none');
  });

  it('treats a future fetchedAt (clock skew) as fresh and null as none', () => {
    expect(weatherFreshnessOf(snapshotAt(NOW + 5_000), NOW + 5_000, NOW)).toBe('fresh');
    expect(weatherFreshnessOf(null, NOW, NOW)).toBe('none');
    expect(weatherFreshnessOf(undefined, null, NOW)).toBe('none');
  });
});

describe('parseStoredWeather', () => {
  const stored = (overrides: Record<string, unknown> = {}): string =>
    JSON.stringify({
      cityLabel: 'İstanbul',
      lat: 41.0082,
      lon: 28.9784,
      snapshot: snapshotAt(NOW),
      fetchedAtMs: NOW,
      ...overrides,
    });

  it('round-trips a fresh record and re-rounds coordinates to 2dp', () => {
    const parsed = parseStoredWeather(stored(), NOW + 60_000);
    expect(parsed?.cityLabel).toBe('İstanbul');
    expect(parsed?.lat).toBe(41.01);
    expect(parsed?.lon).toBe(28.98);
    expect(parsed?.snapshot?.condition).toBe('rain');
    expect(parsed?.fetchedAtMs).toBe(NOW);
  });

  it('drops a snapshot older than 3h but keeps the place', () => {
    const parsed = parseStoredWeather(stored(), NOW + WEATHER_STALE_MS + 1);
    expect(parsed?.cityLabel).toBe('İstanbul');
    expect(parsed?.snapshot).toBeNull();
    expect(parsed?.fetchedAtMs).toBeNull();
  });

  it('keeps a stale-labelled snapshot between 45min and 3h', () => {
    const parsed = parseStoredWeather(stored(), NOW + 2 * 60 * 60_000);
    expect(parsed?.snapshot?.condition).toBe('rain');
  });

  it('rejects broken JSON and invalid coordinates', () => {
    expect(parseStoredWeather('{not json', NOW)).toBeNull();
    expect(parseStoredWeather(stored({ lat: 'north' }), NOW)).toBeNull();
    expect(parseStoredWeather(stored({ cityLabel: '' }), NOW)).toBeNull();
    expect(parseStoredWeather(null, NOW)).toBeNull();
  });

  it('drops an invalid snapshot but keeps the place', () => {
    const parsed = parseStoredWeather(
      stored({ snapshot: { condition: 'hurricane', intensity: 0.5 } }),
      NOW,
    );
    expect(parsed?.cityLabel).toBe('İstanbul');
    expect(parsed?.snapshot).toBeNull();
  });
});

describe('roundCoordinate', () => {
  it('rounds to 2 decimal places', () => {
    expect(roundCoordinate(41.0082)).toBe(41.01);
    expect(roundCoordinate(28.9749)).toBe(28.97);
    expect(roundCoordinate(Number.NaN)).toBeNaN();
  });
});

describe('geocoding + forecast fetching (mocked, silent failures)', () => {
  it('parses geocoding candidates with deduped labels', () => {
    const candidates = parseGeocodingResponse({
      results: [
        { name: 'İstanbul', admin1: 'İstanbul', country: 'Türkiye', latitude: 41.01, longitude: 28.98 },
        { name: 'İzmir', country: 'Türkiye', latitude: 38.42, longitude: 27.14 },
        { name: 'Broken', latitude: 'x', longitude: 1 },
        { latitude: 1, longitude: 2 },
      ],
    });
    expect(candidates).toEqual([
      { label: 'İstanbul, Türkiye', latitude: 41.01, longitude: 28.98 },
      { label: 'İzmir, Türkiye', latitude: 38.42, longitude: 27.14 },
    ]);
    expect(parseGeocodingResponse({})).toEqual([]);
    expect(parseGeocodingResponse(null)).toEqual([]);
  });

  it('searchCities hits the geocoding endpoint with count=5 and language', async () => {
    const fetchFn = okFetch({ results: [{ name: 'Rize', latitude: 41.02, longitude: 40.52 }] });
    const results = await searchCities('rize', { language: 'tr', fetchFn });
    expect(results).toHaveLength(1);
    const url = String((fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0]);
    expect(url).toContain('geocoding-api.open-meteo.com/v1/search');
    expect(url).toContain('name=rize');
    expect(url).toContain('count=5');
    expect(url).toContain('language=tr');
  });

  it('searchCities never fetches for an empty query and fails silently', async () => {
    const fetchFn = okFetch({ results: [] });
    expect(await searchCities('  ', { fetchFn })).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();

    const failing = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as FetchFn;
    expect(await searchCities('rize', { fetchFn: failing })).toEqual([]);

    const notOk = vi.fn(async () => ({
      ok: false,
      json: async () => ({}),
    })) as unknown as FetchFn;
    expect(await searchCities('rize', { fetchFn: notOk })).toEqual([]);
  });

  it('fetchWeatherForPlace sends rounded coordinates and parses the snapshot', async () => {
    const fetchFn = okFetch({
      current: { weather_code: 71, wind_speed_10m: 24, precipitation: 1.2, time: '2026-12-06T12:00' },
    });
    const snap = await fetchWeatherForPlace(
      { latitude: 41.0082, longitude: 28.9784, label: 'İstanbul' },
      { fetchFn, nowMs: NOW },
    );
    expect(snap?.condition).toBe('snow');
    expect(snap?.windIntensity).toBeCloseTo(24 / 80);
    expect(snap?.receivedAt).toBe(NOW);
    expect(snap?.updatedAt).toBe(NOW);
    const url = String((fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[0]);
    expect(url).toContain('latitude=41.01');
    expect(url).toContain('longitude=28.98');
    expect(url).not.toContain('41.0082');
  });

  it('fetchWeatherForPlace fails silently on bad payloads and network errors', async () => {
    const badSchema = okFetch({ current: { weather_code: 'soaked' } });
    expect(
      await fetchWeatherForPlace({ latitude: 41.01, longitude: 28.98, label: 'X' }, { fetchFn: badSchema }),
    ).toBeNull();

    const failing = vi.fn(async () => {
      throw new Error('offline');
    }) as unknown as FetchFn;
    expect(
      await fetchWeatherForPlace({ latitude: 41.01, longitude: 28.98, label: 'X' }, { fetchFn: failing }),
    ).toBeNull();

    expect(
      await fetchWeatherForPlace(
        { latitude: Number.NaN, longitude: 28.98, label: 'X' },
        { fetchFn: okFetch({}) },
      ),
    ).toBeNull();
  });
});
