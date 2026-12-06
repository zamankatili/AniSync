import { useState, useCallback, useEffect, useRef } from 'react';
import { Anime } from '../types';
import { FALLBACK_LISTS, EXTENDED_RANDOM_CATALOG } from '../data/fallbackLists';
import { fetchSimilarRecommendations, type SimilarRecommendation } from '../lib/similarAnime';
import { fetchAnimeFallback, toLegacyAnime } from '../lib/api/animeBridge';
import { searchAniList, fetchSeasonalTrendingAnime, type AniListCountry } from '../lib/api/anilist';
import { fetchJson } from '../lib/api/http';

const BASE_URL = 'https://api.jikan.moe/v4';

// MAL tür kimliği -> AniList tür adı (Explore'un genre filtresi bunları kullanır)
const MAL_GENRE_TO_ANILIST: Record<number, string> = {
  1: 'Action',
  2: 'Adventure',
  4: 'Comedy',
  8: 'Drama',
  10: 'Fantasy',
  14: 'Horror',
  22: 'Romance',
  24: 'Sci-Fi',
  36: 'Slice of Life',
};
const CACHE_KEY_PREFIX = 'ety_jikan_cache_';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes cache

interface CacheItem {
  data: any;
  timestamp: number;
}

const memoryCache = new Map<string, CacheItem>();

const isNoCacheUrl = (url: string) => {
  return url.includes('/random/anime') || url.includes('_nocache') || url.includes('_ts=');
};

const getFromCache = (key: string) => {
  if (isNoCacheUrl(key)) return null;

  const now = Date.now();
  if (memoryCache.has(key)) {
    const item = memoryCache.get(key)!;
    if (now - item.timestamp < CACHE_TTL_MS) {
      return item.data;
    }
  }

  try {
    const stored = localStorage.getItem(CACHE_KEY_PREFIX + key);
    if (stored) {
      const parsed: CacheItem = JSON.parse(stored);
      if (now - parsed.timestamp < CACHE_TTL_MS) {
        memoryCache.set(key, parsed);
        return parsed.data;
      }
    }
  } catch (e) {
    // Ignore localStorage errors
  }
  return null;
};

const setToCache = (key: string, data: any) => {
  if (isNoCacheUrl(key)) return;

  const item: CacheItem = { data, timestamp: Date.now() };
  memoryCache.set(key, item);
  try {
    localStorage.setItem(CACHE_KEY_PREFIX + key, JSON.stringify(item));
  } catch (e) {
    // Ignore localStorage errors
  }
};

interface UseAnimeResult {
  data: Anime[] | null;
  loading: boolean;
  error: string | null;
  fetchTop: () => Promise<void>;
  searchAnime: (query: string) => Promise<void>;
  fetchRandom: () => Promise<Anime | null>;
  fetchByCriteria: (genres: number[], country?: AniListCountry) => Promise<Anime[] | null>;
  fetchAnimeList: (path: string) => Promise<Anime[] | null>;
  fetchById: (id: number) => Promise<Anime | null>;
  fetchSimilarAnime: (animeId: number) => Promise<SimilarRecommendation[]>;
}

let apiQueue: Promise<any> = Promise.resolve();
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Jikan isteği: yerel önbellek + 500 ms kuyruk + paylaşılan `fetchJson`.
 *
 * Eskiden burada ikinci bir timeout/429 uygulaması vardı: tek 429 retry'ı
 * `Retry-After` başlığına bakmıyor, 5xx/ağ hatalarını tekrar denemiyor ve
 * eşzamanlı aynı URL istekleri ikisi de ağa çıkıyordu. Artık davranış
 * `lib/api/http` ile aynı (2 retry, üstel backoff — Jikan için 1 sn'den
 * başlar, `Retry-After` saygısı, 9 sn timeout) ve aynı URL'nin eşzamanlı
 * istekleri tekilleştiriliyor (`_nocache`/`_ts` URL'leri hariç).
 */
const inflightJikanFetch = new Map<string, Promise<any>>();

const jikanFetch = async (url: string): Promise<any> => {
  // Check cache first (skips for random/nocache)
  const cached = getFromCache(url);
  if (cached) {
    return cached;
  }

  const run = async (): Promise<any> => {
    apiQueue = apiQueue.then(() => delay(500)); // 500ms delay to respect Jikan rate limits
    await apiQueue;

    // Kuyrukta beklerken aynı URL başka istekle dolmuş olabilir.
    const cachedAfterQueue = getFromCache(url);
    if (cachedAfterQueue) {
      return cachedAfterQueue;
    }

    try {
      const json = await fetchJson<any>(url, {}, { timeoutMs: 9000, retries: 2, baseDelayMs: 1000 });
      if (json && json.data) {
        setToCache(url, json);
      }
      return json;
    } catch (err) {
      console.warn(`Jikan fetch failed for ${url}:`, err);
      throw err;
    }
  };

  if (isNoCacheUrl(url)) {
    return run();
  }

  const inflight = inflightJikanFetch.get(url);
  if (inflight) return inflight;

  const promise = run().finally(() => {
    inflightJikanFetch.delete(url);
  });
  inflightJikanFetch.set(url, promise);
  return promise;
};

// Çevrimdışı fallback: CANLI yollar (güncel yayın / sezon / yaklaşan) boş döner —
// eski klasikler "bu sezon yayında" gibi sunulmaz. Yalnızca doğası gereği
// "tüm zamanlar" olan listeler arşivden beslenir.
const getFallbackByPath = (path: string): Anime[] => {
  if (path.includes('airing') || path.includes('now') || path.includes('season') || path.includes('upcoming')) {
    return [];
  }
  if (path.includes('movie')) {
    return FALLBACK_LISTS['evergreen_movies'];
  }
  if (path.includes('bypopularity') || path.includes('type=tv')) {
    return FALLBACK_LISTS['evergreen_popular'];
  }
  return [];
};

// Track shown anime IDs across random calls to prevent repeating
const shownRandomIds = new Set<number>();

const localAnimeSearch = (q: string): Anime[] => {
  const allLocal = [
    ...(FALLBACK_LISTS['evergreen_picks'] || []),
    ...(FALLBACK_LISTS['evergreen_popular'] || []),
    ...(FALLBACK_LISTS['evergreen_upcoming'] || []),
    ...(FALLBACK_LISTS['evergreen_movies'] || []),
  ];
  const matches = allLocal.filter(
    (a) =>
      (a.title && a.title.toLowerCase().includes(q)) ||
      (a.title_english && a.title_english.toLowerCase().includes(q)) ||
      ((a as any).title_japanese && (a as any).title_japanese.toLowerCase().includes(q)) ||
      (a.synopsis && a.synopsis.toLowerCase().includes(q))
  );
  return Array.from(new Map(matches.map((m) => [m.mal_id, m])).values());
};

const fetchAniListAsLegacy = async (options: { query?: string; perPage?: number } = {}): Promise<Anime[]> => {
  try {
    const result = await searchAniList({
      query: options.query ?? '',
      kind: 'anime',
      perPage: options.perPage ?? 12,
    });
    return result.items.map((item) => toLegacyAnime(item));
  } catch (error) {
    console.warn('[useAnimeData] AniList yedek listesi alınamadı:', error);
    return [];
  }
};

export const useAnimeData = (): UseAnimeResult => {
  const [data, setData] = useState<Anime[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Unmount/yarış koruması. Hook'un kendi `signal` parametresi yok; çağıran
  // bileşenler (Discover'da bölge sayacı gibi) kendi korumalarını yapsa da
  // `fetchTop`/`searchAnime` gibi `data`'ya yazan fonksiyonlar eskiden
  // korumasızdı: yavaş eski yanıt, hızlı yeni yanıtı ezebiliyordu.
  const mountedRef = useRef(true);
  const topRequestRef = useRef(0);
  const searchRequestRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Trending — GÜNCEL SEZON trendleri AniList'ten (birincil), Jikan sezonu yedek.
  // Eski davranış: Jikan `top/anime?filter=airing` = tüm zamanların puan
  // sıralaması; "güncel" gibi gösterilmesi yanıltıcıydı.
  const fetchTop = useCallback(async () => {
    const requestId = ++topRequestRef.current;
    const isCurrent = () => mountedRef.current && requestId === topRequestRef.current;
    setLoading(true);
    setError(null);
    try {
      const seasonal = await fetchSeasonalTrendingAnime(24);
      if (!isCurrent()) return;
      const items = seasonal.items.slice(0, 12).map((item) => toLegacyAnime(item));
      if (items.length > 0) {
        setData(items);
        setError(null);
        setLoading(false);
        return;
      }
    } catch (_anilistErr) {
      // AniList yoksa Jikan'ın GERÇEK güncel sezon listesine geç
    }

    if (!isCurrent()) return;

    try {
      const json = await jikanFetch(`${BASE_URL}/seasons/now?limit=12&sfw=true`);
      if (!isCurrent()) return;
      if (json && Array.isArray(json.data) && json.data.length > 0) {
        setData(json.data as Anime[]);
        setError(null);
        setLoading(false);
        return;
      }
    } catch (_jikanErr) {
      // iki kaynak da yok
    }

    if (!isCurrent()) return;
    setData([]);
    setError('Güncel sezon listesi alınamadı. Bağlantınızı kontrol edip tekrar deneyin.');
    setLoading(false);
  }, []);

  // Search anime by query with resilient offline fallback
  const searchAnime = useCallback(async (query: string) => {
    const requestId = ++searchRequestRef.current;
    const isCurrent = () => mountedRef.current && requestId === searchRequestRef.current;
    const q = query.trim().toLowerCase();
    if (!q) {
      setData([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const json = await jikanFetch(`${BASE_URL}/anime?q=${encodeURIComponent(query.trim())}&sfw=true&limit=12`);
      if (!isCurrent()) return;
      if (json && Array.isArray(json.data) && json.data.length > 0) {
        setData(json.data as Anime[]);
      } else {
        // Jikan boş döndü: AniList'te ara, o da yoksa yerel havuzda.
        const fromAniList = await fetchAniListAsLegacy({ query, perPage: 12 });
        if (!isCurrent()) return;
        setData(fromAniList.length > 0 ? fromAniList : localAnimeSearch(q));
      }
    } catch (err: any) {
      if (!isCurrent()) return;
      console.warn('Remote search error, falling back to AniList / local pool:', err);
      const fromAniList = await fetchAniListAsLegacy({ query, perPage: 12 });
      if (!isCurrent()) return;
      setData(fromAniList.length > 0 ? fromAniList : localAnimeSearch(q));
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, []);

  // SINIRSIZ KEŞİF MOTORU — AniList birincil: 1..15 POPULARITY_DESC sayfasında rastgele 20'lik dilim
  const fetchRandom = useCallback(async (): Promise<Anime | null> => {
    setLoading(true);
    setError(null);

    try {
    // Filter helper to pick an unseen anime from an array
    const pickUnseen = (pool: Anime[]): Anime | null => {
      const unseen = pool.filter((a) => a.mal_id > 0 && !shownRandomIds.has(a.mal_id));
      if (unseen.length > 0) {
        const picked = unseen[Math.floor(Math.random() * unseen.length)];
        shownRandomIds.add(picked.mal_id);
        return picked;
      }
      const any = pool.find((a) => a.mal_id > 0);
      if (any) {
        shownRandomIds.clear();
        shownRandomIds.add(any.mal_id);
        return any;
      }
      return null;
    };

    try {
      // AniList birincil: 1..15 POPULARITY_DESC sayfasında rastgele 20'lik dilim (canlı, SFW)
      const page = Math.floor(Math.random() * 15) + 1;
      const result = await searchAniList({ kind: 'anime', page, perPage: 20 });
      const pool = result.items
        .filter((m) => typeof m.externalIds?.mal === 'number')
        .map((m) => toLegacyAnime(m, m.externalIds!.mal as number));
      const picked = pool.length > 0 ? pickUnseen(pool) : null;
      if (picked) return picked;
    } catch (e) {
      console.warn('AniList rastgele motoru başarısız, Jikan deneniyor:', e);
    }

    try {
      // Yedek: Jikan sayfası
      const randomPage = Math.floor(Math.random() * 25) + 1;
      const json = await jikanFetch(`${BASE_URL}/top/anime?page=${randomPage}&limit=25&_nocache=${Date.now()}`);
      if (json && json.data && Array.isArray(json.data) && json.data.length > 0) {
        const picked = pickUnseen(json.data as Anime[]);
        if (picked) return picked;
      }
    } catch (e) {
      console.warn('Jikan sayfa rastgele fetch başarısız, random endpoint deneniyor:', e);
    }

    try {
      // yedek: Jikan direkt rastgele
      const json = await jikanFetch(`${BASE_URL}/random/anime?_ts=${Date.now()}`);
      if (json && json.data) {
        const anime = json.data as Anime;
        shownRandomIds.add(anime.mal_id);
        return anime;
      }
    } catch (e) {
      console.warn('Jikan /random başarısız:', e);
    }

    // son çare: dürüst yedek katalog
    const fallbackPicked = pickUnseen(EXTENDED_RANDOM_CATALOG);
    return fallbackPicked ?? EXTENDED_RANDOM_CATALOG[0];
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Filter by Criteria — AniList birincil: genre_in ile rastgele sayfa
  const fetchByCriteria = useCallback(async (genres: number[], country?: AniListCountry): Promise<Anime[] | null> => {
    setLoading(true);
    setError(null);
    try {
      const names = Array.from(
        new Set(genres.map((id) => MAL_GENRE_TO_ANILIST[id]).filter((name): name is string => Boolean(name)))
      );

      // Ülke filtresi varsa YALNIZCA AniList kullanılır. Boş sonuçta Jikan'ın
      // Japon kataloğuna düşmek, "Çin" isteyene gizlice anime göstermek olur.
      if (country) {
        const page = Math.floor(Math.random() * 3) + 1;
        const result = await searchAniList({
          kind: 'anime',
          page,
          perPage: 15,
          genreIn: names.length > 0 ? names : undefined,
          country,
        });
        const pool = result.items
          .filter((m) => typeof m.externalIds?.mal === 'number')
          .map((m) => toLegacyAnime(m, m.externalIds!.mal as number));
        return pool;
      }

      if (names.length > 0) {
        try {
          const page = Math.floor(Math.random() * 4) + 1;
          const result = await searchAniList({ kind: 'anime', page, perPage: 15, genreIn: names });
          const pool = result.items
            .filter((m) => typeof m.externalIds?.mal === 'number')
            .map((m) => toLegacyAnime(m, m.externalIds!.mal as number));
          if (pool.length > 0) return pool;
        } catch (err) {
          // AniList hatası Jikan yedeğini atlamasın: aşağıdaki yedeğe düş.
          // (Ülke dalının aksine burada sessiz Japon kataloğu dürüstlük
          // sorunu değildir; ülke filtresi yok, yalnızca tür filtresi var.)
          console.warn('AniList kriter motoru başarısız, Jikan deneniyor:', err);
        }
      }

      // yedek: Jikan (MAL tür id'leri doğrudan çalışır)
      try {
        const genreString = genres.join(',');
        const randomPage = Math.floor(Math.random() * 4) + 1;
        const json = await jikanFetch(`${BASE_URL}/anime?genres=${genreString}&page=${randomPage}&order_by=popularity&sort=asc&sfw=true&limit=15&_nocache=${Date.now()}`);
        if (json && json.data && json.data.length > 0) {
          return json.data as Anime[];
        }
      } catch (err: any) {
        console.warn('Jikan kriter motoru başarısız:', err);
      }

      const matches = EXTENDED_RANDOM_CATALOG.filter((a) =>
        a.genres?.some((g) => genres.includes(g.mal_id))
      );
      // Eşleşme yoksa tür filtresiyle ilgisiz "popüler klasikler" döndürme:
      // çağıran (Discover) boş listeyi dürüst boş durum olarak gösterir.
      return matches;
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Fetch list by specific path
  const fetchAnimeList = useCallback(async (path: string): Promise<Anime[] | null> => {
    setLoading(true);
    setError(null);
    try {
      const json = await jikanFetch(`${BASE_URL}${path}`);
      if (json && json.data && Array.isArray(json.data) && json.data.length > 0) {
        return json.data as Anime[];
      }
      return getFallbackByPath(path);
    } catch (err: any) {
      console.warn(`Fallback triggered for ${path}`);
      // Dönüş değeri geriye uyum için aynı yedek liste; ancak hata artık
      // `error` durumunda görünür — çağıran boş/yedek listeyi gerçek
      // sonuçtan ayırt edip tekrar deneyebilir.
      if (mountedRef.current) setError(err?.message || 'Liste yüklenemedi');
      return getFallbackByPath(path);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Fetch Anime by MAL ID
  const fetchById = useCallback(async (id: number): Promise<Anime | null> => {
    setLoading(true);
    setError(null);

    // 1) Birincil kaynak: AniList (hızlı, anahtarsız, güncel).
    const fromAniList = await fetchAnimeFallback(id);
    if (fromAniList) {
      if (mountedRef.current) setLoading(false);
      return fromAniList;
    }

    // 2) Yedek: Jikan (MAL) — AniList'te karşılığı yoksa.
    try {
      const json = await jikanFetch(`${BASE_URL}/anime/${id}`);
      if (!json?.data) throw new Error('Jikan boş yanıt döndürdü');
      return json.data as Anime;
    } catch (err: any) {
      if (mountedRef.current) setError(err.message || 'Failed to fetch anime by ID');
      const inCatalog = EXTENDED_RANDOM_CATALOG.find(a => a.mal_id === id);
      return inCatalog || null;
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Fetch Similar Anime — AniList `Media.recommendations` (topluluk oyu)
  const fetchSimilarAnime = useCallback(
    async (animeId: number): Promise<SimilarRecommendation[]> =>
      fetchSimilarRecommendations(animeId, 6),
    []
  );

  return { 
    data, 
    loading, 
    error, 
    fetchTop, 
    searchAnime, 
    fetchRandom, 
    fetchByCriteria, 
    fetchAnimeList, 
    fetchById,
    fetchSimilarAnime
  };
};
