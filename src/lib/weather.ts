/**
 * Hava beslemesi — Open-Meteo (anahtarsız, tarayıcıdan doğrudan).
 *
 * Tasarım sınırları (09 §9.2 WeatherSnapshot + 06 §6.5):
 * - Snapshot zarfında koordinat **yoktur**; koordinat yalnızca bu modülün
 *   iç değişkenidir ve ağa 2 ondalığa yuvarlanmış olarak gönderilir.
 * - `updatedAt`, sağlayıcının `current.time` alanının konum-yerel saat
 *   dilimsiz ISO değeri yanlış yorumlanmasın diye `receivedAt` ile aynı
 *   alınır; bayatlık böylece depodaki `fetchedAtMs` ile bire bir hizalanır.
 * - Ağ hatası / iptal / bozuk şema sessizce `null` / `[]` döner (fail-closed:
 *   çağıran mevsimsel dekoratif davranışa düşer, sahte hava uydurulmaz).
 * - WMO `weather_code` → koşul eşlemesi sabittir; `wind` koşulu buradan
 *   **üretilmez** (rüzgâr ayrı `windIntensity` alanıdır, koşul kararı
 *   orkestratöründür).
 */

export type WeatherCondition = 'clear' | 'rain' | 'snow' | 'wind' | 'storm' | 'fog';

export type WeatherFreshness = 'fresh' | 'stale' | 'none';

export interface WeatherSnapshot {
  condition: WeatherCondition;
  /** Ana koşulun sağlayıcı-normalize şiddeti (0..1). */
  intensity: number;
  /** Rüzgârın ayrı normalizasyonu (0..1); yoksa null. */
  windIntensity: number | null;
  /** Sağlayıcı veri zamanı (epoch ms); burada receivedAt ile aynı (bkz. başlık). */
  updatedAt: number;
  /** İstemcinin bu anlık görüntüyü aldığı an (epoch ms); bayatlık esası. */
  receivedAt: number;
  /** Panelde gösterilen yer adı; koordinat zarfa girmez. */
  placeLabel: string;
  /** Dürüstlük etiketi için sağlayıcı kimliği. */
  source: string;
}

export const WEATHER_PROVIDER = 'Open-Meteo';

/** Taze TTL: bu sürenin sonuna kadar tam etki. */
export const WEATHER_FRESH_MS = 45 * 60_000;
/** Bayat-etiketli kullanım üst sınırı; sonrası snapshot geçersiz. */
export const WEATHER_STALE_MS = 3 * 60 * 60_000;

export type FetchFn = (
  input: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

const defaultFetch: FetchFn = (input, init) => fetch(input, init);

export const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Koordinatı ~1 km ızgaraya yuvarlar (2 ondalık). Sonlu değilse olduğu gibi döner. */
export const roundCoordinate = (value: number): number =>
  Number.isFinite(value) ? Math.round(value * 100) / 100 : value;

/**
 * WMO hava kodu → koşul (06 §6.5.3 + görev eşlemesi).
 * 0–3 clear · 45/48 fog · 51–57/61–67/80–82 rain · 71–77/85–86 snow · 95–99 storm.
 * Bilinmeyen kod → null (snapshot reddedilir).
 */
export const conditionFromWmoCode = (code: unknown): WeatherCondition | null => {
  if (typeof code !== 'number' || !Number.isInteger(code)) return null;
  if (code >= 0 && code <= 3) return 'clear';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 57) || (code >= 61 && code <= 67) || (code >= 80 && code <= 82)) {
    return 'rain';
  }
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95 && code <= 99) return 'storm';
  return null;
};

/**
 * Yağış miktarı (mm/sa) → şiddet (08 §4.1 taslak noktaları, doğrusal ara değer).
 * Sonlu olmayan / negatif girdi → null.
 */
const PRECIP_POINTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.1, 0.15],
  [2.5, 0.35],
  [7.6, 0.55],
  [25, 0.8],
  [50, 1],
];

export const intensityFromPrecipitation = (precipMm: unknown): number | null => {
  if (typeof precipMm !== 'number' || !Number.isFinite(precipMm) || precipMm < 0) return null;
  for (let i = 1; i < PRECIP_POINTS.length; i += 1) {
    const [x1, y1] = PRECIP_POINTS[i] as readonly [number, number];
    if (precipMm <= x1) {
      const [x0, y0] = PRECIP_POINTS[i - 1] as readonly [number, number];
      if (x1 === x0) return y1;
      return clamp01(y0 + ((precipMm - x0) / (x1 - x0)) * (y1 - y0));
    }
  }
  return 1;
};

/** Rüzgâr hızı (km/sa) → ayrı rüzgâr şiddeti. 80 km/sa ve üzeri tam şiddet. */
export const windIntensityFromKmh = (windSpeedKmh: unknown): number | null => {
  if (typeof windSpeedKmh !== 'number' || !Number.isFinite(windSpeedKmh) || windSpeedKmh < 0) {
    return null;
  }
  return clamp01(windSpeedKmh / 80);
};

/** Yağış verisi yokken koddan gelen şiddet tabanı. */
const codeBaselineIntensity = (condition: WeatherCondition, code: number): number => {
  switch (condition) {
    case 'rain':
      if (code === 82) return 0.75;
      if (code === 65) return 0.7;
      if (code === 81 || code === 63) return 0.6;
      if (code === 67) return 0.55;
      if (code === 80 || code === 61) return 0.45;
      if (code === 66) return 0.5;
      return 0.25; // çisenti 51–57
    case 'snow':
      if (code === 75 || code === 86) return 0.7;
      if (code === 73) return 0.5;
      if (code === 77) return 0.4;
      return 0.35; // 71, 85
    case 'storm':
      return code >= 99 ? 0.85 : 0.7;
    case 'fog':
      return 0.45;
    case 'clear':
    case 'wind':
      return 0.1;
  }
};

export interface BuildSnapshotInput {
  weatherCode: unknown;
  windSpeedKmh?: unknown;
  precipitationMm?: unknown;
  placeLabel: string;
  receivedAtMs: number;
  source?: string;
}

/**
 * Ham girdiyi WeatherSnapshot'a çevirir (saf). Bilinmeyen kod, boş yer adı
 * veya sonlu olmayan alım zamanı → null (09 §9.2.1-2/5: kısmi kullanım yok).
 */
export const buildWeatherSnapshot = (input: BuildSnapshotInput): WeatherSnapshot | null => {
  const condition = conditionFromWmoCode(input.weatherCode);
  if (!condition) return null;
  const placeLabel = typeof input.placeLabel === 'string' ? input.placeLabel.trim() : '';
  if (!placeLabel) return null;
  if (!Number.isFinite(input.receivedAtMs)) return null;

  const code = input.weatherCode as number;
  const windIntensity = windIntensityFromKmh(input.windSpeedKmh);
  const baseline = codeBaselineIntensity(condition, code);

  let intensity: number;
  if (condition === 'rain' || condition === 'snow' || condition === 'storm') {
    const fromPrecip = intensityFromPrecipitation(input.precipitationMm);
    intensity =
      fromPrecip !== null && typeof input.precipitationMm === 'number' && input.precipitationMm > 0
        ? clamp01(Math.max(fromPrecip, baseline * 0.5))
        : baseline;
  } else if (condition === 'clear') {
    intensity = clamp01(0.1 + (windIntensity ?? 0) * 0.2);
  } else {
    intensity = baseline; // fog: görünürlük verisi alınmadığı için sabit orta bant
  }
  if (!Number.isFinite(intensity)) return null;

  return {
    condition,
    intensity: clamp01(intensity),
    windIntensity,
    updatedAt: input.receivedAtMs,
    receivedAt: input.receivedAtMs,
    placeLabel,
    source: input.source?.trim() ? input.source.trim() : WEATHER_PROVIDER,
  };
};

const WEATHER_CONDITIONS: ReadonlySet<string> = new Set([
  'clear',
  'rain',
  'snow',
  'wind',
  'storm',
  'fog',
]);

/** Saklanan ham nesnenin zarf şemasına uygunluğunu doğrular (09 §9.2.1). */
export const isWeatherSnapshot = (value: unknown): value is WeatherSnapshot => {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.condition === 'string' &&
    WEATHER_CONDITIONS.has(v.condition) &&
    typeof v.intensity === 'number' &&
    Number.isFinite(v.intensity) &&
    (v.windIntensity === null ||
      (typeof v.windIntensity === 'number' && Number.isFinite(v.windIntensity))) &&
    typeof v.updatedAt === 'number' &&
    Number.isFinite(v.updatedAt) &&
    typeof v.receivedAt === 'number' &&
    Number.isFinite(v.receivedAt) &&
    typeof v.placeLabel === 'string' &&
    v.placeLabel.trim().length > 0 &&
    typeof v.source === 'string'
  );
};

/**
 * Bayatlık: <=45 dk fresh, <=3 sa stale, sonrası none.
 * Saat geri sıçramasında (gelecek fetchedAt) yaş 0 sayılır.
 */
export const weatherFreshnessOf = (
  snapshot: WeatherSnapshot | null | undefined,
  fetchedAtMs: number | null | undefined,
  nowMs: number,
): WeatherFreshness => {
  if (!snapshot || !isWeatherSnapshot(snapshot)) return 'none';
  const basis =
    typeof fetchedAtMs === 'number' && Number.isFinite(fetchedAtMs)
      ? fetchedAtMs
      : Number.isFinite(snapshot.receivedAt)
        ? snapshot.receivedAt
        : snapshot.updatedAt;
  if (!Number.isFinite(basis) || !Number.isFinite(nowMs)) return 'none';
  const ageMs = Math.max(0, nowMs - basis);
  if (ageMs <= WEATHER_FRESH_MS) return 'fresh';
  if (ageMs <= WEATHER_STALE_MS) return 'stale';
  return 'none';
};

/** Kullanılabilir (fresh/stale) snapshot; değilse null (fail-closed düşüş). */
export const resolveUsableSnapshot = (
  snapshot: WeatherSnapshot | null | undefined,
  fetchedAtMs: number | null | undefined,
  nowMs: number,
): WeatherSnapshot | null =>
  weatherFreshnessOf(snapshot, fetchedAtMs, nowMs) === 'none' ? null : (snapshot as WeatherSnapshot);

/* ------------------------------------------------------------------ */
/* Şehir arama (Open-Meteo Geocoding)                                  */
/* ------------------------------------------------------------------ */

export interface WeatherPlaceCandidate {
  /** Görüntü adı ("İstanbul, İstanbul, Türkiye" gibi); koordinat içermez. */
  label: string;
  latitude: number;
  longitude: number;
}

export const buildPlaceLabel = (place: {
  name: string;
  admin1?: unknown;
  country?: unknown;
}): string => {
  const parts = [place.name];
  for (const extra of [place.admin1, place.country]) {
    if (typeof extra === 'string' && extra.trim() && !parts.includes(extra.trim())) {
      parts.push(extra.trim());
    }
  }
  return parts.join(', ');
};

/** Geocoding yanıtını aday listesine çevirir (saf, şema doğrulamalı). */
export const parseGeocodingResponse = (json: unknown): WeatherPlaceCandidate[] => {
  if (typeof json !== 'object' || json === null) return [];
  const results = (json as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];
  const candidates: WeatherPlaceCandidate[] = [];
  for (const item of results) {
    if (typeof item !== 'object' || item === null) continue;
    const r = item as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim() : '';
    const latitude = r.latitude;
    const longitude = r.longitude;
    if (!name) continue;
    if (typeof latitude !== 'number' || !Number.isFinite(latitude)) continue;
    if (typeof longitude !== 'number' || !Number.isFinite(longitude)) continue;
    candidates.push({
      label: buildPlaceLabel({
        name,
        admin1: r.admin1,
        country: r.country,
      }),
      latitude,
      longitude,
    });
    if (candidates.length >= 5) break;
  }
  return candidates;
};

/** Şehir arama: name,count=5,language. Hata/iptal → sessizce []. */
export const searchCities = async (
  query: string,
  options?: { language?: string; signal?: AbortSignal; fetchFn?: FetchFn },
): Promise<WeatherPlaceCandidate[]> => {
  const name = query.trim();
  if (!name) return [];
  const params = new URLSearchParams({
    name,
    count: '5',
    language: options?.language?.trim() ? options.language.trim() : 'en',
    format: 'json',
  });
  const fetchFn = options?.fetchFn ?? defaultFetch;
  try {
    const res = await fetchFn(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, {
      signal: options?.signal,
    });
    if (!res.ok) return [];
    return parseGeocodingResponse(await res.json());
  } catch {
    return [];
  }
};

/* ------------------------------------------------------------------ */
/* Anlık hava (Open-Meteo Forecast)                                    */
/* ------------------------------------------------------------------ */

/** Forecast yanıtını snapshot'a çevirir (saf, şema doğrulamalı). */
export const parseForecastResponse = (
  json: unknown,
  options: { placeLabel: string; receivedAtMs: number },
): WeatherSnapshot | null => {
  if (typeof json !== 'object' || json === null) return null;
  const current = (json as { current?: unknown }).current;
  if (typeof current !== 'object' || current === null) return null;
  const c = current as Record<string, unknown>;
  return buildWeatherSnapshot({
    weatherCode: c.weather_code,
    windSpeedKmh: c.wind_speed_10m,
    precipitationMm: c.precipitation,
    placeLabel: options.placeLabel,
    receivedAtMs: options.receivedAtMs,
  });
};

/**
 * Koordinat için anlık hava. Koordinatlar ağa 2 ondalıkla gider (kesin
 * konum cihazdan çıkmaz). Hata/iptal/bozuk şema → sessizce null.
 */
export const fetchWeatherForPlace = async (
  place: { latitude: number; longitude: number; label: string },
  options?: { signal?: AbortSignal; fetchFn?: FetchFn; nowMs?: number },
): Promise<WeatherSnapshot | null> => {
  const latitude = roundCoordinate(place.latitude);
  const longitude = roundCoordinate(place.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (!place.label?.trim()) return null;
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    current: 'weather_code,wind_speed_10m,precipitation',
    wind_speed_unit: 'kmh',
    timezone: 'auto',
  });
  const fetchFn = options?.fetchFn ?? defaultFetch;
  try {
    const res = await fetchFn(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
      signal: options?.signal,
    });
    if (!res.ok) return null;
    return parseForecastResponse(await res.json(), {
      placeLabel: place.label,
      receivedAtMs: options?.nowMs ?? Date.now(),
    });
  } catch {
    return null;
  }
};

/* ------------------------------------------------------------------ */
/* Depolanan yer + snapshot (`anisync_weather`)                        */
/* ------------------------------------------------------------------ */

export interface StoredWeather {
  cityLabel: string;
  lat: number;
  lon: number;
  snapshot: WeatherSnapshot | null;
  fetchedAtMs: number | null;
}

/**
 * localStorage ham değerini doğrular. >3 sa bayat snapshot düşürülür
 * (snapshot=null, fetchedAtMs=null) ama seçili yer korunur — panel bu
 * durumda "hava alınamadı" satırını gösterip yenilemeyi önerebilir.
 */
export const parseStoredWeather = (raw: string | null, nowMs: number): StoredWeather | null => {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  const cityLabel = typeof p.cityLabel === 'string' ? p.cityLabel.trim() : '';
  const lat = typeof p.lat === 'number' ? roundCoordinate(p.lat) : NaN;
  const lon = typeof p.lon === 'number' ? roundCoordinate(p.lon) : NaN;
  if (!cityLabel || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  let snapshot: WeatherSnapshot | null = null;
  if (isWeatherSnapshot(p.snapshot)) {
    snapshot = {
      ...p.snapshot,
      intensity: clamp01(p.snapshot.intensity),
      windIntensity: p.snapshot.windIntensity === null ? null : clamp01(p.snapshot.windIntensity),
    };
  }
  let fetchedAtMs =
    typeof p.fetchedAtMs === 'number' && Number.isFinite(p.fetchedAtMs) ? p.fetchedAtMs : null;
  if (snapshot && fetchedAtMs === null) {
    fetchedAtMs = Number.isFinite(snapshot.receivedAt) ? snapshot.receivedAt : snapshot.updatedAt;
  }
  if (snapshot && weatherFreshnessOf(snapshot, fetchedAtMs, nowMs) === 'none') {
    snapshot = null;
    fetchedAtMs = null;
  }
  return { cityLabel, lat, lon, snapshot, fetchedAtMs };
};
