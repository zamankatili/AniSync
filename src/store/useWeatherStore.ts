import { create } from 'zustand';
import {
  fetchWeatherForPlace,
  parseStoredWeather,
  roundCoordinate,
  weatherFreshnessOf,
  type WeatherPlaceCandidate,
  type WeatherSnapshot,
} from '../lib/weather';

/**
 * Seçili yer + son başarılı hava anlık görüntüsü.
 *
 * Konum tercihi `anisync_ambience` zarfında **değil**, burada ayrı anahtarda
 * tutulur (`anisync_weather`): "konumu kaldır" ambiyans tercihlerini
 * (mod/yarımküre) silmeden yalnızca bu veriyi temizler.
 *
 * Saklanan zarf: `{cityLabel, lat, lon (2 ondalık), snapshot, fetchedAtMs}`.
 * Snapshot >3 saat bayatken yüklemede düşürülür (yer korunur, fail-closed).
 * Ağ hataları sessizdir: eski (hâlâ bayat-etiketli kullanılabilir) snapshot
 * korunur, yenisi gelmezse panel bunu yaşıyla söyler.
 */

export const WEATHER_STORAGE_KEY = 'anisync_weather';

export interface WeatherState {
  cityLabel: string | null;
  lat: number | null;
  lon: number | null;
  snapshot: WeatherSnapshot | null;
  fetchedAtMs: number | null;
  /** Yeri seçer (koordinat 2 ondalığa yuvarlanır) ve havayı hemen çeker. */
  selectPlace: (selection: WeatherPlaceCandidate) => Promise<WeatherSnapshot | null>;
  /** Yer aynıysa ve veri taze ise ağa gitmez; `force` ile her zaman çeker. */
  refresh: (options?: { force?: boolean }) => Promise<WeatherSnapshot | null>;
  /** Konumu ve snapshot'ı cihazdan hemen siler. */
  clearLocation: () => void;
}

const EMPTY: Pick<WeatherState, 'cityLabel' | 'lat' | 'lon' | 'snapshot' | 'fetchedAtMs'> = {
  cityLabel: null,
  lat: null,
  lon: null,
  snapshot: null,
  fetchedAtMs: null,
};

const loadInitial = (): typeof EMPTY => {
  if (typeof window === 'undefined') return { ...EMPTY };
  try {
    const parsed = parseStoredWeather(
      window.localStorage.getItem(WEATHER_STORAGE_KEY),
      Date.now(),
    );
    if (!parsed) return { ...EMPTY };
    return {
      cityLabel: parsed.cityLabel,
      lat: parsed.lat,
      lon: parsed.lon,
      snapshot: parsed.snapshot,
      fetchedAtMs: parsed.fetchedAtMs,
    };
  } catch {
    return { ...EMPTY };
  }
};

const persist = (state: typeof EMPTY): void => {
  if (typeof window === 'undefined') return;
  try {
    if (!state.cityLabel || state.lat === null || state.lon === null) {
      window.localStorage.removeItem(WEATHER_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      WEATHER_STORAGE_KEY,
      JSON.stringify({
        cityLabel: state.cityLabel,
        lat: state.lat,
        lon: state.lon,
        snapshot: state.snapshot,
        fetchedAtMs: state.fetchedAtMs,
      }),
    );
  } catch {
    // Gizli mod / depolama kapalı: yer oturum boyunca bellekten sürer.
  }
};

const initial = loadInitial();

export const useWeatherStore = create<WeatherState>((set, get) => {
  // Tek-uçuş + nesil koruması: kaldırılan/yeniden seçilen yerin geç gelen
  // yanıtı durumu geri getiremez.
  let inFlight: Promise<WeatherSnapshot | null> | null = null;
  let generation = 0;

  const runFetch = (
    label: string,
    latitude: number,
    longitude: number,
  ): Promise<WeatherSnapshot | null> => {
    if (inFlight) return inFlight;
    const gen = generation;
    const holder: { current: Promise<WeatherSnapshot | null> | null } = { current: null };
    const task = (async (): Promise<WeatherSnapshot | null> => {
      try {
        const snapshot = await fetchWeatherForPlace({
          label,
          latitude,
          longitude,
        });
        if (gen !== generation) return null; // yer kaldırıldı/değişti: sessizce at
        const current = get();
        if (snapshot) {
          const fetchedAtMs = Date.now();
          set({ cityLabel: label, lat: latitude, lon: longitude, snapshot, fetchedAtMs });
          persist({ cityLabel: label, lat: latitude, lon: longitude, snapshot, fetchedAtMs });
          return snapshot;
        }
        // Sessiz hata: aynı yerin eski snapshot'ı (bayat-etiketliyse)
        // korunur; farklı/yeni yerde snapshot null'a düşer.
        const samePlace =
          current.cityLabel === label && current.lat === latitude && current.lon === longitude;
        set({
          cityLabel: label,
          lat: latitude,
          lon: longitude,
          snapshot: samePlace ? current.snapshot : null,
          fetchedAtMs: samePlace ? current.fetchedAtMs : null,
        });
        persist({
          cityLabel: label,
          lat: latitude,
          lon: longitude,
          snapshot: samePlace ? current.snapshot : null,
          fetchedAtMs: samePlace ? current.fetchedAtMs : null,
        });
        return null;
      } finally {
        if (inFlight === holder.current) inFlight = null;
      }
    })();
    holder.current = task;
    inFlight = task;
    return task;
  };

  return {
    cityLabel: initial.cityLabel,
    lat: initial.lat,
    lon: initial.lon,
    snapshot: initial.snapshot,
    fetchedAtMs: initial.fetchedAtMs,

    selectPlace: async (selection) => {
      const label = selection.label?.trim() ?? '';
      const latitude = roundCoordinate(selection.latitude);
      const longitude = roundCoordinate(selection.longitude);
      if (!label || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
      generation += 1;
      const current = get();
      const samePlace =
        current.cityLabel === label && current.lat === latitude && current.lon === longitude;
      set({
        cityLabel: label,
        lat: latitude,
        lon: longitude,
        snapshot: samePlace ? current.snapshot : null,
        fetchedAtMs: samePlace ? current.fetchedAtMs : null,
      });
      persist({
        cityLabel: label,
        lat: latitude,
        lon: longitude,
        snapshot: samePlace ? current.snapshot : null,
        fetchedAtMs: samePlace ? current.fetchedAtMs : null,
      });
      // Önceki yerin uçuşu sürüyorsa bitmesini bekle (nesil koruması onu
      // zaten atar); ardından bu yer için taze uçuş aç.
      if (inFlight) {
        try {
          await inFlight;
        } catch {
          // Sessiz hata politikası: eski uçuşun sonucu kullanılmaz.
        }
      }
      return runFetch(label, latitude, longitude);
    },

    refresh: async (options) => {
      const current = get();
      if (!current.cityLabel || current.lat === null || current.lon === null) return null;
      if (
        !options?.force &&
        current.snapshot &&
        weatherFreshnessOf(current.snapshot, current.fetchedAtMs, Date.now()) === 'fresh'
      ) {
        return current.snapshot;
      }
      return runFetch(current.cityLabel, current.lat, current.lon);
    },

    clearLocation: () => {
      generation += 1;
      set({ ...EMPTY });
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(WEATHER_STORAGE_KEY);
        } catch {
          // Depolama kapalı: bellek durumu zaten temizlendi.
        }
      }
    },
  };
});
