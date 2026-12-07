import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAniListSearchQuery,
  fetchAniListList,
  fetchSeasonalTrendingAnime,
  getAniListMediaByMalId,
  mapAniListMedia,
  searchAniList,
} from './anilist';

/**
 * `buildAniListSearchQuery` ağ çağrısı yapmayan saf bir üreticidir. Ülke
 * filtresi (donghua/manhua) burada doğrulanır; aksi hâlde "Çin" seçildiğinde
 * sessizce Japon kataloğu gösterme hatası geri dönebilir.
 */
const BASE = {
  search: '',
  type: 'ANIME' as const,
  page: 1,
  perPage: 18,
  hideAdult: true,
  genres: [] as string[],
};

describe('buildAniListSearchQuery — ülke filtresi', () => {
  it('leaves the query untouched when no country is requested', () => {
    const { query, variables } = buildAniListSearchQuery(BASE);
    expect(query).not.toContain('countryOfOrigin');
    expect(query).not.toContain('$country');
    expect(variables.country).toBeUndefined();
    expect(query).toContain('sort: POPULARITY_DESC');
  });

  it('filters Chinese donghua through countryOfOrigin', () => {
    const { query, variables } = buildAniListSearchQuery({ ...BASE, country: 'CN' });
    expect(query).toContain('$country: CountryCode');
    expect(query).toContain('countryOfOrigin: $country');
    expect(variables.country).toBe('CN');
    expect(variables.type).toBe('ANIME');
  });

  it('combines the country filter with genres', () => {
    const { query, variables } = buildAniListSearchQuery({
      ...BASE,
      country: 'CN',
      genres: ['Fantasy', 'Action'],
    });
    expect(query).toContain('genre_in: $genres');
    expect(query).toContain('countryOfOrigin: $country');
    expect(variables.genres).toEqual(['Fantasy', 'Action']);
  });

  it('switches to SEARCH_MATCH only when a text query is present', () => {
    const { query, variables } = buildAniListSearchQuery({
      ...BASE,
      search: 'link click',
      country: 'CN',
    });
    expect(query).toContain('sort: SEARCH_MATCH');
    expect(query).not.toContain('sort: POPULARITY_DESC');
    expect(variables.search).toBe('link click');
  });

  it('keeps the NOVEL format for Chinese light novels', () => {
    const { query, variables } = buildAniListSearchQuery({
      ...BASE,
      type: 'MANGA',
      format: 'NOVEL',
      country: 'CN',
    });
    expect(query).toContain('format: $format');
    expect(variables.format).toBe('NOVEL');
    expect(variables.country).toBe('CN');
  });

  it('does not declare unused variables for plain searches', () => {
    const { query, variables } = buildAniListSearchQuery(BASE);
    expect(query).not.toContain('$search');
    expect(variables.search).toBeUndefined();
    expect(variables.genres).toBeUndefined();
  });
});

describe('mapAniListMedia — menşe ülke', () => {
  it('carries countryOfOrigin onto the unified media model', () => {
    const media = mapAniListMedia({
      id: 21,
      type: 'ANIME',
      title: { romaji: 'Donghua Example', english: 'Donghua Example' },
      countryOfOrigin: 'CN',
    });
    expect(media.countryOfOrigin).toBe('CN');
    expect(media.kind).toBe('anime');
    expect(media.displayTitle).toBe('Donghua Example');
  });

  it('omits the field when AniList does not provide it', () => {
    const media = mapAniListMedia({ id: 22, type: 'ANIME', title: { romaji: 'Unknown' } });
    expect(media.countryOfOrigin).toBeUndefined();
  });
});

describe('mapAniListMedia — MAL kimliği (externalIds.mal)', () => {
  it('idMal doluysa externalIds.mal olarak taşır', () => {
    const media = mapAniListMedia({
      id: 21,
      idMal: 16498,
      type: 'ANIME',
      title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan' },
      averageScore: 85,
      genres: ['Action', 'Drama'],
      coverImage: { extraLarge: 'xl.jpg', large: 'l.jpg', medium: 'm.jpg' },
    });
    expect(media.externalIds).toEqual({ anilist: 21, mal: 16498 });
    expect(media.cover?.large).toBe('xl.jpg');
    expect(media.averageScore).toBe(85);
    expect(media.genres).toEqual(['Action', 'Drama']);
  });

  it('idMal yoksa mal tanımsız kalır (uydurma kimlik yazılmaz)', () => {
    const media = mapAniListMedia({
      id: 22,
      idMal: null,
      type: 'ANIME',
      title: { romaji: 'No MAL Entry' },
    });
    expect(media.externalIds?.anilist).toBe(22);
    expect(media.externalIds?.mal).toBeUndefined();
  });
});

const stubResponse = (init: { ok?: boolean; status?: number; body?: unknown } = {}) =>
  ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    headers: { get: () => null },
    json: async () => init.body ?? {},
  }) as unknown as Response;

const mediaNode = (overrides: Record<string, unknown> = {}) => ({
  id: 21,
  idMal: 16498,
  type: 'ANIME',
  format: 'TV',
  title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan', native: null },
  description: 'Humanity fights titans.',
  coverImage: { extraLarge: 'xl.jpg', large: 'l.jpg', medium: 'm.jpg', color: null },
  bannerImage: null,
  status: 'FINISHED',
  season: 'SPRING',
  seasonYear: 2013,
  startDate: { year: 2013, month: 4, day: 7 },
  countryOfOrigin: 'JP',
  episodes: 25,
  averageScore: 85,
  genres: ['Action', 'Drama'],
  studios: { nodes: [{ id: 11, name: 'Wit Studio' }] },
  relations: { edges: [] },
  externalLinks: [],
  trailer: null,
  updatedAt: 1700000000,
  ...overrides,
});

describe('searchAniList — mock fetch ile GraphQL sözleşmesi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('kind → GraphQL type değişkeni; idMal externalIds.mal olur', async () => {
    let sentBody: { variables?: Record<string, unknown> } = {};
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      sentBody = JSON.parse(String(init.body ?? '{}'));
      return stubResponse({
        body: {
          data: {
            Page: {
              pageInfo: { currentPage: 1, hasNextPage: false },
              media: [mediaNode()],
            },
          },
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchAniList({ kind: 'anime', query: 'titan-bridge-check', perPage: 5 });

    expect(sentBody.variables?.type).toBe('ANIME');
    expect(sentBody.variables?.search).toBe('titan-bridge-check');
    expect(sentBody.variables?.perPage).toBe(5);
    expect(result.kind).toBe('anime');
    expect(result.items[0]?.externalIds?.mal).toBe(16498);
  }, 15000);

  it('manga aramasında NOVEL formatlı kayıtları eler, light_novel NOVEL ister', async () => {
    let sentBody: { variables?: Record<string, unknown> } = {};
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      sentBody = JSON.parse(String(init.body ?? '{}'));
      return stubResponse({
        body: {
          data: {
            Page: {
              pageInfo: { currentPage: 1, hasNextPage: false },
              media: [
                mediaNode({ id: 31, idMal: 111, type: 'MANGA', format: 'MANGA', title: { romaji: 'Manga One' } }),
                mediaNode({ id: 32, idMal: 112, type: 'MANGA', format: 'NOVEL', title: { romaji: 'Novel One' } }),
              ],
            },
          },
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const manga = await searchAniList({ kind: 'manga', query: 'bridge-manga-check', perPage: 5 });
    expect(sentBody.variables?.type).toBe('MANGA');
    expect(manga.items.map((item) => item.title.romaji)).toEqual(['Manga One']);

    const novel = await searchAniList({ kind: 'light_novel', query: 'bridge-novel-check', perPage: 5 });
    expect(sentBody.variables?.format).toBe('NOVEL');
    expect(novel.items.map((item) => item.title.romaji)).toEqual(['Novel One']);
    expect(novel.items[0]?.kind).toBe('light_novel');
  }, 20000);

  it('FINISHED listesi durum filtreli gider; sezon trendi (TRENDING NOW) filtresiz kalır', async () => {
    const bodies: Array<{ query?: string; variables?: Record<string, unknown> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        bodies.push(JSON.parse(String(init.body ?? '{}')));
        return stubResponse({
          body: {
            data: {
              Page: {
                pageInfo: { currentPage: 1, hasNextPage: false },
                media: [mediaNode()],
              },
            },
          },
        });
      }),
    );

    // Günün Önerileri havuzu: durum filtreli, popülerlik sıralı, 30'luk.
    const finished = await fetchAniListList({ sort: 'POPULARITY_DESC', status: 'FINISHED', perPage: 30 });
    expect(finished).toHaveLength(1);
    expect(bodies[0]?.variables?.status).toBe('FINISHED');
    expect(bodies[0]?.variables?.sort).toEqual(['POPULARITY_DESC']);
    expect(bodies[0]?.variables?.perPage).toBe(30);
    expect(bodies[0]?.query).toContain('$status: MediaStatus');
    expect(bodies[0]?.query).toContain('status: $status');

    // TRENDING NOW kaynağı değişmedi: aynı testte çağrılsa bile sorgusunda
    // durum değişkeni/filtresi yoktur; devam eden sezon eserleri elenmez.
    const seasonal = await fetchSeasonalTrendingAnime(12);
    expect(seasonal.items).toHaveLength(1);
    expect(bodies[1]?.variables?.status).toBeUndefined();
    expect(bodies[1]?.query).not.toContain('$status');
    expect(bodies[1]?.query).not.toContain('status:');
    expect(bodies[1]?.query).toContain('sort: TRENDING_DESC');
  }, 20000);

  it('MAL id bulunamazsa (404) kaydet dönmek yerine null döner', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stubResponse({ ok: false, status: 404, body: { errors: [{ message: 'Not Found' }] } })),
    );

    await expect(getAniListMediaByMalId(999999999)).resolves.toBeNull();
  }, 15000);
});
