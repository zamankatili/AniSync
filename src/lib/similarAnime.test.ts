import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UnifiedMedia } from '../types/unified';
import type { AniListRecommendationEntry } from './api/anilist';
import { fetchSimilarRecommendations, mapSimilarRecommendations } from './similarAnime';

/**
 * Öneri motorunun sözleşmesi:
 * - başarı: rating oy olarak korunur, MAL kimliği olmayan kayıt elenir
 * - boş: AniList boş dönerse boş dizi (gerçek boş durum)
 * - hata: YUTULMAZ, reddeder — çağıran taraf hata durumunu boş sonuçtan
 *   ayırt edip kullanıcıya tekrar deneme sunabilsin (eski davranış hatayı
 *   [] yapıp kalıcı "öneri yok" gösteriyordu).
 */

const media = (overrides: Partial<UnifiedMedia> = {}): UnifiedMedia =>
  ({
    id: 'anilist:21',
    source: 'anilist',
    sourceId: '21',
    kind: 'anime',
    title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan' },
    displayTitle: 'Attack on Titan',
    synopsis: 'Humanity fights titans.',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg' },
    genres: ['Action', 'Drama', 'Suspense', 'Mystery'],
    averageScore: 85,
    seasonYear: 2013,
    episodes: 25,
    status: 'FINISHED',
    format: 'TV',
    season: 'SPRING',
    studios: [{ id: 11, name: 'Wit Studio' }],
    externalIds: { anilist: 21, mal: 16498 },
    ...overrides,
  }) as UnifiedMedia;

const entry = (rating: number, m: UnifiedMedia): AniListRecommendationEntry => ({ rating, media: m });

describe('mapSimilarRecommendations — saf eşleme', () => {
  it('rating oyunu korur, türleri 3 ile kırpar, eski Anime modeline çevirir', () => {
    const [rec] = mapSimilarRecommendations([entry(2937, media())]);
    expect(rec.votes).toBe(2937);
    expect(rec.genres).toEqual(['Action', 'Drama', 'Suspense']);
    expect(rec.anime.mal_id).toBe(16498);
    expect(rec.anime.title_english).toBe('Attack on Titan');
    expect(rec.anime.images.jpg.large_image_url).toBe('l.jpg');
    expect(rec.anime.images.jpg.image_url).toBe('m.jpg');
    expect(rec.anime.score).toBe(8.5);
    expect(rec.anime.year).toBe(2013);
    expect(rec.anime.genres.map((g) => g.name)).toEqual(['Action', 'Drama', 'Suspense', 'Mystery']);
  });

  it('MAL kimliği olmayan ya da 0 olan kayıtları eler', () => {
    const out = mapSimilarRecommendations([
      entry(10, media({ externalIds: { anilist: 1, mal: undefined } })),
      entry(9, media({ externalIds: { anilist: 2, mal: 0 } })),
      entry(8, media()),
    ]);
    expect(out.map((r) => r.anime.mal_id)).toEqual([16498]);
  });

  it('yinelenen MAL kimliğini tekil tutar (en yüksek oy önde)', () => {
    const out = mapSimilarRecommendations([
      entry(100, media()),
      entry(50, media({ title: { romaji: 'Copy', english: 'Copy' } })),
    ]);
    expect(out).toHaveLength(1);
    expect(out[0].votes).toBe(100);
  });

  it('limit uygular ve boş girdi boş dizi döner', () => {
    expect(mapSimilarRecommendations([])).toEqual([]);
    const many = Array.from({ length: 5 }, (_, i) =>
      entry(100 - i, media({ externalIds: { anilist: i, mal: 1000 + i } })),
    );
    expect(mapSimilarRecommendations(many, 2)).toHaveLength(2);
  });
});

const recommendationNode = (rating: number, idMal: number | null) => ({
  rating,
  mediaRecommendation: {
    id: idMal ?? 999,
    idMal,
    type: 'ANIME',
    format: 'TV',
    title: { romaji: 'Vinland Saga', english: 'Vinland Saga', native: null },
    description: 'A Norse tale.',
    coverImage: { extraLarge: 'xl.jpg', large: 'l.jpg', medium: 'm.jpg', color: null },
    bannerImage: null,
    status: 'FINISHED',
    season: 'FALL',
    seasonYear: 2019,
    startDate: { year: 2019, month: 10, day: 7 },
    countryOfOrigin: 'JP',
    episodes: 24,
    chapters: null,
    volumes: null,
    duration: 24,
    averageScore: 87,
    popularity: 500000,
    genres: ['Action', 'Adventure', 'Drama'],
    studios: { nodes: [{ id: 8, name: 'Wit Studio' }] },
    relations: { edges: [] },
    externalLinks: [],
    trailer: null,
    updatedAt: 1700000000,
  },
});

const stubFetchResponse = (payload: unknown, init: { ok?: boolean; status?: number } = {}) => {
  const ok = init.ok ?? true;
  const status = init.status ?? 200;
  return {
    ok,
    status,
    headers: { get: () => null },
    json: async () => payload,
  } as unknown as Response;
};

describe('fetchSimilarRecommendations — mock fetch', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AniList yanıtını önerilere çevirir; MALsiz kaydı eler', async () => {
    const fetchMock = vi.fn(async () =>
      stubFetchResponse({
        data: {
          Media: {
            recommendations: {
              nodes: [recommendationNode(2937, 37521), recommendationNode(712, null)],
            },
          },
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const out = await fetchSimilarRecommendations(16498, 6);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(out).toHaveLength(1);
    expect(out[0].anime.mal_id).toBe(37521);
    expect(out[0].anime.title_english).toBe('Vinland Saga');
    expect(out[0].votes).toBe(2937);
  });

  it('AniList boş dönerse boş dizi döner (hata değildir)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        stubFetchResponse({ data: { Media: { recommendations: { nodes: [] } } } }),
      ),
    );
    await expect(fetchSimilarRecommendations(16498)).resolves.toEqual([]);
  });

  it('GraphQL errors payloadinde reddeder — [] ile yutmaz', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stubFetchResponse({ errors: [{ message: 'Rate limit exceeded' }] })),
    );
    await expect(fetchSimilarRecommendations(16498)).rejects.toThrow(/öneriler/);
  });

  it('HTTP hatasında reddeder (retry sonrası)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stubFetchResponse({}, { ok: false, status: 500 })),
    );
    await expect(fetchSimilarRecommendations(16498)).rejects.toThrow(/500/);
  }, 15000);

  it('geçersiz MAL kimliğinde ağa çıkmadan reddeder', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchSimilarRecommendations(0)).rejects.toThrow(/Geçersiz MAL/);
    await expect(fetchSimilarRecommendations(Number.NaN)).rejects.toThrow(/Geçersiz MAL/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
