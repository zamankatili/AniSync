/**
 * AniList GraphQL istemcisi.
 *
 * AniList, birincil kaynağımızdır: güncel sezon verisi, ilişkiler, puanlar ve
 * çoklu dil başlıkları tek istekte gelir. Anahtar gerektirmez.
 *
 * Not: AniList dakikada ~90 istek sınırı uygular. `createRateLimiter` ile
 * istekler arasında güvenli bir aralık bırakıyoruz.
 */

import { abortReason, fetchJson, createRateLimiter, HttpError } from './http';
import { createTtlCache, dedupe } from './cache';
import type { MediaKind, MediaSearchResult, UnifiedMedia } from '../../types/unified';
import { stripHtml } from '../../types/unified';
import { getAnimeSeason } from '../season';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const limiter = createRateLimiter(700);
const cache = createTtlCache<unknown>({ ttlMs: 15 * 60 * 1000 });

const MEDIA_CORE = `
  fragment MediaCore on Media {
    id
    idMal
    type
    format
    isAdult
    title { romaji english native }
    description(asHtml: false)
    coverImage { extraLarge large medium color }
    bannerImage
    status
    season
    seasonYear
    startDate { year month day }
    countryOfOrigin
    episodes
    chapters
    volumes
    duration
    averageScore
    popularity
    genres
    studios(isMain: true) { nodes { id name } }
    relations {
      edges {
        relationType
        node {
          id
          type
          format
          title { romaji english native }
          coverImage { medium }
        }
      }
    }
    externalLinks { site url type }
    trailer { id site }
    updatedAt
  }
`;

interface AniListTitle {
  romaji?: string | null;
  english?: string | null;
  native?: string | null;
}

interface AniListMediaNode {
  id: number;
  idMal?: number | null;
  type: 'ANIME' | 'MANGA';
  format?: string | null;
  isAdult?: boolean;
  title: AniListTitle;
  description?: string | null;
  coverImage?: {
    extraLarge?: string | null;
    large?: string | null;
    medium?: string | null;
    color?: string | null;
  } | null;
  bannerImage?: string | null;
  status?: string | null;
  season?: string | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null; month?: number | null; day?: number | null } | null;
  countryOfOrigin?: string | null;
  episodes?: number | null;
  chapters?: number | null;
  volumes?: number | null;
  duration?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  genres?: string[] | null;
  studios?: { nodes?: { id: number; name: string }[] | null } | null;
  relations?: {
    edges?: {
      relationType: string;
      node: {
        id: number;
        type: 'ANIME' | 'MANGA';
        format?: string | null;
        title: AniListTitle;
        coverImage?: { medium?: string | null } | null;
      };
    }[] | null;
  } | null;
  externalLinks?: { site: string; url: string; type?: string | null }[] | null;
  trailer?: { id?: string | null; site?: string | null } | null;
  updatedAt?: number | null;
}

interface AniListPageResponse {
  data?: {
    Page?: {
      pageInfo?: { total?: number; currentPage?: number; lastPage?: number; hasNextPage?: boolean } | null;
      media?: AniListMediaNode[] | null;
    } | null;
    Media?: AniListMediaNode | null;
  } | null;
  errors?: { message?: string }[] | null;
}

function detectKind(node: AniListMediaNode): MediaKind {
  if (node.type === 'ANIME') return 'anime';
  return node.format === 'NOVEL' ? 'light_novel' : 'manga';
}

export function mapAniListMedia(node: AniListMediaNode): UnifiedMedia {
  const title = {
    romaji: node.title?.romaji ?? undefined,
    english: node.title?.english ?? undefined,
    native: node.title?.native ?? undefined,
  };

  const relations = (node.relations?.edges ?? []).map((edge) => ({
    id: `anilist:${edge.node.id}`,
    kind: detectKind({ ...edge.node, isAdult: false } as AniListMediaNode),
    relationType: edge.relationType,
    title: {
      romaji: edge.node.title?.romaji ?? undefined,
      english: edge.node.title?.english ?? undefined,
      native: edge.node.title?.native ?? undefined,
    },
    cover: edge.node.coverImage?.medium ?? undefined,
  }));

  return {
    id: `anilist:${node.id}`,
    source: 'anilist',
    sourceId: String(node.id),
    kind: detectKind(node),
    title,
    displayTitle: title.english || title.romaji || title.native || '—',
    synopsis: stripHtml(node.description),
    cover: {
      small: node.coverImage?.medium ?? undefined,
      medium: node.coverImage?.large ?? undefined,
      large: node.coverImage?.extraLarge ?? node.coverImage?.large ?? undefined,
      color: node.coverImage?.color ?? undefined,
    },
    banner: node.bannerImage ?? undefined,
    format: node.format ?? undefined,
    status: node.status ?? undefined,
    season: node.season ?? undefined,
    seasonYear: node.seasonYear ?? null,
    startDate: node.startDate ?? undefined,
    countryOfOrigin: node.countryOfOrigin ?? undefined,
    episodes: node.episodes ?? null,
    chapters: node.chapters ?? null,
    volumes: node.volumes ?? null,
    duration: node.duration ?? null,
    averageScore: node.averageScore ?? null,
    popularity: node.popularity ?? null,
    genres: (node.genres ?? []).filter(Boolean),
    tags: [],
    studios: (node.studios?.nodes ?? []).map((studio) => ({ id: studio.id, name: studio.name })),
    relations,
    externalLinks: (node.externalLinks ?? []).map((link) => ({
      site: link.site,
      url: link.url,
      type: link.type ?? undefined,
    })),
    trailer: node.trailer?.id
      ? {
          id: node.trailer.id,
          site: node.trailer.site ?? undefined,
        }
      : undefined,
    updatedAt: node.updatedAt ? node.updatedAt * 1000 : Date.now(),
    externalIds: {
      anilist: node.id,
      mal: node.idMal ?? undefined,
    },
  };
}

function assertNoErrors(payload: { errors?: { message?: string }[] | null }, context: string): void {
  if (payload?.errors?.length) {
    const message = payload.errors.map((e) => e.message).filter(Boolean).join('; ') || 'Bilinmeyen AniList hatası';
    throw new Error(`AniList: ${context} — ${message}`);
  }
}

/**
 * AniList "kayıt yok" yanıtını ayırt eder. AniList bulunamayan Media için
 * gövdede `errors: [{ message: 'Not Found' }]` döner; HTTP durumu da 404
 * olabilir — bu durumda `fetchJson` gövdeyi parse etmeden HttpError fırlatır.
 * İkisi de "yok" sayılır; diğer hatalar (429/5xx/ağ) yukarı fırlatılır.
 */
function isAniListNotFound(error: unknown): boolean {
  if (error instanceof HttpError) return error.status === 404;
  return error instanceof Error && /not found/i.test(error.message);
}

async function graphql<T extends { errors?: { message?: string }[] | null }>(
  query: string,
  variables: Record<string, unknown>,
  context: string,
  signal?: AbortSignal
): Promise<T> {
  if (signal?.aborted) throw abortReason(signal);
  await limiter();

  const payload = await fetchJson<T>(
    ANILIST_ENDPOINT,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query: `${MEDIA_CORE}\n${query}`, variables }),
    },
    { timeoutMs: 10000, retries: 2, signal }
  );

  assertNoErrors(payload, context);
  return payload;
}

const KIND_TO_ANILIST_TYPE: Partial<Record<MediaKind, 'ANIME' | 'MANGA'>> = {
  anime: 'ANIME',
  manga: 'MANGA',
  light_novel: 'MANGA',
};

/**
 * AniList menşe ülkesi. `CN` = Çin (donghua/manhua), `JP` = Japonya,
 * `KR` = Kore (manhwa), `TW` = Tayvan.
 */
export type AniListCountry = 'CN' | 'JP' | 'KR' | 'TW';

export interface AniListSearchParams {
  query?: string;
  kind: 'anime' | 'manga' | 'light_novel';
  page?: number;
  perPage?: number;
  hideAdult?: boolean;
  /** AniList tür adları (ör. ['Action', 'Fantasy']); boşsa uygulanmaz. */
  genreIn?: string[];
  /**
   * Menşe ülke filtresi (`countryOfOrigin`). Boşsa tüm ülkeler gelir.
   * Çin için `CN`: donghua (`kind: 'anime'`) ve manhua (`kind: 'manga'`).
   */
  country?: AniListCountry;
  signal?: AbortSignal;
}

/**
 * AniList aramasının GraphQL belgesini ve değişkenlerini üretir.
 *
 * Saf fonksiyon — ağ çağrısı yapmaz; ülke/tür filtrelerinin sorguya doğru
 * biçimde yansıdığı ayrı test edilebilir. Filtre argümanları yalnızca
 * kullanıldığında eklenir; gereksiz değişken GraphQL tarafında hataya yol
 * açabilir.
 */
export function buildAniListSearchQuery(input: {
  search: string;
  type: 'ANIME' | 'MANGA';
  page: number;
  perPage: number;
  hideAdult: boolean;
  genres: string[];
  country?: AniListCountry;
  format?: string;
}): { query: string; variables: Record<string, unknown> } {
  const useSearch = input.search.length > 0;
  const genreArg = input.genres.length > 0 ? ', $genres: [String]' : '';
  const genreInArg = input.genres.length > 0 ? ', genre_in: $genres' : '';
  const countryArg = input.country ? ', $country: CountryCode' : '';
  const countryFilter = input.country ? ', countryOfOrigin: $country' : '';

  const query = useSearch
    ? `
        query ($search: String, $type: MediaType, $page: Int, $perPage: Int, $isAdult: Boolean, $format: MediaFormat${genreArg}${countryArg}) {
          Page(page: $page, perPage: $perPage) {
            pageInfo { total currentPage lastPage hasNextPage }
            media(search: $search, type: $type, isAdult: $isAdult, format: $format, sort: SEARCH_MATCH${genreInArg}${countryFilter}) {
              ...MediaCore
            }
          }
        }
      `
    : `
        query ($type: MediaType, $page: Int, $perPage: Int, $isAdult: Boolean, $format: MediaFormat${genreArg}${countryArg}) {
          Page(page: $page, perPage: $perPage) {
            pageInfo { total currentPage lastPage hasNextPage }
            media(type: $type, isAdult: $isAdult, format: $format, sort: POPULARITY_DESC${genreInArg}${countryFilter}) {
              ...MediaCore
            }
          }
        }
      `;

  const variables: Record<string, unknown> = {
    type: input.type,
    page: input.page,
    perPage: input.perPage,
    isAdult: input.hideAdult ? false : undefined,
  };
  if (useSearch) variables.search = input.search;
  if (input.format) variables.format = input.format;
  if (input.genres.length > 0) variables.genres = input.genres;
  if (input.country) variables.country = input.country;

  return { query, variables };
}

/**
 * AniList'te arama yapar. `query` boşsa popülerlik sırasına göre listeler.
 */
export async function searchAniList(params: AniListSearchParams): Promise<MediaSearchResult> {
  const { query = '', kind, page = 1, perPage = 20, hideAdult = true, genreIn, country, signal } = params;
  const type = KIND_TO_ANILIST_TYPE[kind];
  if (!type) throw new Error(`AniList desteklenmeyen tür: ${kind}`);

  const trimmed = query.trim();
  const genres = Array.isArray(genreIn) ? Array.from(new Set(genreIn.map((g) => g.trim()).filter(Boolean))) : [];
  // AniList'te NOVEL ayrı bir formattır; light novel sonuçlarını sunucu tarafında süz.
  const format = kind === 'light_novel' ? 'NOVEL' : undefined;
  const cacheKey = `search:${kind}:${trimmed.toLowerCase()}:${page}:${perPage}:${hideAdult ? 'sfw' : 'all'}:${genres.join('|')}:${country ?? 'all'}`;

  // Sinyal paylaşılan üretime değil `dedupe`'e verilir: bir çağıran iptal
  // etse bile aynı aramayı bekleyen diğerleri sonuç alır, sonuç önbelleğe girer.
  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as MediaSearchResult | null;
    if (cached) return cached;

    const { query: queryDoc, variables } = buildAniListSearchQuery({
      search: trimmed,
      type,
      page,
      perPage,
      hideAdult,
      genres,
      country,
      format,
    });

    const payload = await graphql<AniListPageResponse>(
      queryDoc,
      variables,
      `arama (${kind}${country ? `/${country}` : ''})`,
      undefined
    );

    const media = payload.data?.Page?.media ?? [];
    const filtered =
      kind === 'light_novel'
        ? media.filter((node) => node.format === 'NOVEL')
        : kind === 'manga'
          ? media.filter((node) => node.format !== 'NOVEL')
          : media;

    const result: MediaSearchResult = {
      items: filtered.map(mapAniListMedia),
      page: payload.data?.Page?.pageInfo?.currentPage ?? page,
      hasNextPage: Boolean(payload.data?.Page?.pageInfo?.hasNextPage),
      kind,
      source: 'anilist',
    };

    cache.set(cacheKey, result);
    return result;
  }, signal);
}

/**
 * Tek bir AniList kaydını kimliğine göre getirir. Kayıt yoksa (AniList
 * "Not Found"/404) `null` döner — imzanın söz verdiği gibi; ağ hataları
 * fırlatılır. Eşzamanlı aynı-id istekleri tekilleştirilir.
 */
export async function getAniListMedia(id: number, signal?: AbortSignal): Promise<UnifiedMedia | null> {
  if (!Number.isFinite(id) || id <= 0) return null;
  const cacheKey = `detail:${id}`;

  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as UnifiedMedia | null;
    if (cached) return cached;

    let payload: AniListPageResponse;
    try {
      payload = await graphql<AniListPageResponse>(
        `query ($id: Int) { Media(id: $id) { ...MediaCore } }`,
        { id },
        `detay (${id})`,
        undefined
      );
    } catch (error) {
      if (isAniListNotFound(error)) return null;
      throw error;
    }

    const node = payload.data?.Media;
    if (!node) return null;

    const media = mapAniListMedia(node);
    cache.set(cacheKey, media);
    return media;
  }, signal);
}

/**
 * MyAnimeList kimliğinden AniList kaydı getirir.
 * Jikan erişilemediğinde eski `/anime/:id` sayfaları için yedek yol.
 */
export async function getAniListMediaByMalId(malId: number, signal?: AbortSignal): Promise<UnifiedMedia | null> {
  if (!Number.isFinite(malId) || malId <= 0) return null;
  const cacheKey = `detail:mal:${malId}`;

  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as UnifiedMedia | null;
    if (cached) return cached;

    let payload: AniListPageResponse;
    try {
      payload = await graphql<AniListPageResponse>(
        `query ($idMal: Int, $type: MediaType) { Media(idMal: $idMal, type: $type) { ...MediaCore } }`,
        { idMal: malId, type: 'ANIME' },
        `detay (MAL ${malId})`,
        undefined
      );
    } catch (error) {
      if (isAniListNotFound(error)) return null;
      throw error;
    }

    const node = payload.data?.Media;
    if (!node) return null;

    const media = mapAniListMedia(node);
    cache.set(cacheKey, media);
    return media;
  }, signal);
}

/**
 * MyAnimeList kimliklerini toplu çözümler (50'lik dilimler, `idMal_in`).
 * Import akışında kapak, özet ve skor zenginleştirmesi içindir; bir dilim
 * başarısız olursa diğerleri korunur (kısmi sonuç Map'i).
 */
export async function getAniListByMalIds(
  malIds: number[],
  signal?: AbortSignal
): Promise<Map<number, UnifiedMedia>> {
  const unique = Array.from(new Set(malIds.filter((id) => Number.isFinite(id) && id > 0)));
  const out = new Map<number, UnifiedMedia>();
  if (unique.length === 0) return out;

  for (let index = 0; index < unique.length; index += 50) {
    if (signal?.aborted) throw abortReason(signal);
    const chunk = unique.slice(index, index + 50);
    try {
      const payload = await graphql<AniListPageResponse>(
        `query ($ids: [Int]) {
          Page(page: 1, perPage: 50) {
            media(idMal_in: $ids, type: ANIME) {
              ...MediaCore
            }
          }
        }`,
        { ids: chunk },
        `toplu MAL (${chunk.length})`,
        signal
      );
      for (const node of payload.data?.Page?.media ?? []) {
        if (typeof node.idMal === 'number') {
          out.set(node.idMal, mapAniListMedia(node));
        }
      }
    } catch (error) {
      // İptal, dilim hatası DEĞİLDİR: çağıran iptal ettiyse kalan
      // dilimlere ağa çıkmadan hemen çık.
      if (signal?.aborted) throw error;
      // Dilim başarısız olursa bu kısmı MAL verisiyle geçeriz; import kopmaz.
    }
  }

  return out;
}

/**
 * Onboarding önerileri: seçilen türlere (genre_in) göre ANİME kayıtları.
 * Önce TRENDING_DESC; kombinasyon sonuçsuz kalırsa POPULARITY_DESC'e düşer.
 * Sonuç 0 ise boş dizi döner — kıyağa örnek yok, dürüst boş durum.
 */
export async function fetchRecommendationsByGenres(
  genres: string[],
  perPage = 8
): Promise<UnifiedMedia[]> {
  const cleaned = Array.from(new Set(genres.map((g) => g.trim()).filter(Boolean))).slice(0, 5);
  if (cleaned.length === 0) return [];

  const queryDoc = `
    query ($genres: [String], $perPage: Int, $sort: [MediaSort]) {
      Page(page: 1, perPage: $perPage) {
        media(type: ANIME, genre_in: $genres, isAdult: false, sort: $sort) {
          ...MediaCore
        }
      }
    }
  `;

  // Eşzamanlı aynı-tür istekleri tekilleştir (ör. çift mount); TTL
  // önbelleği YOK — onboarding tek seferliktir, bayat liste gerekmez.
  return dedupe(`anilist:genre-recs:${cleaned.join('|')}:${perPage}`, async () => {
    for (const sort of ['TRENDING_DESC', 'POPULARITY_DESC']) {
      const payload = await graphql<AniListPageResponse>(
        queryDoc,
        { genres: cleaned, perPage, sort: [sort] },
        `tür önerileri (${cleaned.join(', ')} · ${sort})`
      );
      const media = payload.data?.Page?.media ?? [];
      if (media.length > 0) {
        return media.map(mapAniListMedia);
      }
    }
    return [];
  });
}

export type AniListListSort = 'TRENDING_DESC' | 'POPULARITY_DESC' | 'SCORE_DESC';

export interface AniListListSpec {
  sort: AniListListSort;
  status?: 'RELEASING' | 'NOT_YET_RELEASED' | 'FINISHED';
  season?: 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';
  seasonYear?: number;
  format?: 'TV' | 'MOVIE';
  genreIn?: string[];
  perPage?: number;
}

/**
 * Ana sayfa / Top Listeler kartları için AniList listesi.
 *
 * Jikan dakikada 60 istek ve saniyede 3 istek sınırı koyuyor; sayfa aynı anda
 * 8 kart yüklediğinde bazıları 429 alıp boş kalıyordu. AniList birincil
 * kaynak olduğu için önce buradan okuyoruz; sonuç yoksa çağıran taraf Jikan'a
 * düşebilir. Boş sonuç uydurma veriyle doldurulmaz.
 */
export async function fetchAniListList(spec: AniListListSpec, signal?: AbortSignal): Promise<UnifiedMedia[]> {
  const {
    sort,
    status,
    season,
    seasonYear,
    format,
    genreIn = [],
    perPage = 10,
  } = spec;

  const genres = Array.from(new Set(genreIn.map((g) => g.trim()).filter(Boolean)));
  const cacheKey = `list:${sort}:${status ?? ''}:${season ?? ''}:${seasonYear ?? ''}:${format ?? ''}:${genres.join('|')}:${perPage}`;

  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as UnifiedMedia[] | null;
    if (cached) return cached;

    const payload = await graphql<AniListPageResponse>(
      `
        query ($perPage: Int, $sort: [MediaSort], $status: MediaStatus, $season: MediaSeason, $seasonYear: Int, $format: MediaFormat, $genres: [String]) {
          Page(page: 1, perPage: $perPage) {
            media(
              type: ANIME
              isAdult: false
              sort: $sort
              status: $status
              season: $season
              seasonYear: $seasonYear
              format: $format
              genre_in: $genres
            ) {
              ...MediaCore
            }
          }
        }
      `,
      {
        perPage,
        sort: [sort],
        status,
        season,
        seasonYear,
        format,
        genres: genres.length > 0 ? genres : undefined,
      },
      `liste (${sort})`,
      undefined
    );

    const media = (payload.data?.Page?.media ?? []).map(mapAniListMedia);
    cache.set(cacheKey, media);
    return media;
  }, signal);
}

export interface AniListRecommendationEntry {
  /** AniList topluluğu tarafından verilen öneri oyu (gerçek sayı). */
  rating: number;
  media: UnifiedMedia;
}

interface AniListRecommendationsResponse {
  data?: {
    Media?: {
      recommendations?: {
        nodes?: { rating?: number | null; mediaRecommendation?: AniListMediaNode | null }[] | null;
      } | null;
    } | null;
  } | null;
  errors?: { message?: string }[] | null;
}

/**
 * AniList `Media.recommendations` — "bunu sevenler bunu da seviyor".
 * `sort: RATING_DESC` ile gerçek topluluk oylamasına göre sıralanır.
 * Sonuç boşsa boş dizi döner (uydurma değil, dürüst boş durum).
 */
export async function getAniListRecommendationsByMalId(
  malId: number,
  perPage = 8,
  signal?: AbortSignal
): Promise<AniListRecommendationEntry[]> {
  const queryDoc = `
    query ($idMal: Int, $perPage: Int) {
      Media(idMal: $idMal, type: ANIME) {
        recommendations(page: 1, perPage: $perPage, sort: RATING_DESC) {
          nodes {
            rating
            mediaRecommendation {
              ...MediaCore
            }
          }
        }
      }
    }
  `;

  // Eşzamanlı tekilleştirme var, TTL önbelleği YOK: oylar canlı değişir ve
  // hata sonrası tekrar deneme taze istek yapmalıdır (hata önbelleğe de girmez).
  return dedupe(`anilist:recommendations:${malId}:${perPage}`, async () => {
    const payload = await graphql<AniListRecommendationsResponse>(
      queryDoc,
      { idMal: malId, perPage },
      `öneriler (MAL ${malId})`,
      undefined
    );

    const raw = payload.data?.Media?.recommendations?.nodes ?? [];
    const out: AniListRecommendationEntry[] = [];
    for (const node of raw) {
      if (!node?.mediaRecommendation) continue;
      out.push({ rating: Math.max(0, node.rating ?? 0), media: mapAniListMedia(node.mediaRecommendation) });
    }
    return out;
  }, signal);
}

/** Sezonluk / popüler listeler için kısayol. */
export async function getAniListTrending(
  kind: 'anime' | 'manga' | 'light_novel' = 'anime',
  page = 1,
  perPage = 20
): Promise<MediaSearchResult> {
  return searchAniList({ kind, page, perPage });
}

export interface AniListPopularCharacter {
  /** Global kimlik: `anilist:character:123` */
  id: string;
  anilistId: number;
  name: string;
  nativeName?: string;
  image?: string;
  animeTitle?: string;
  favourites: number;
}

/**
 * AniList'te en çok favorilenen karakterler (canlı).
 * MultiMedya merkezindeki karakter keşfi için kullanılır; sabit liste yok.
 */
export async function fetchPopularCharacters(perPage = 8): Promise<AniListPopularCharacter[]> {
  const cacheKey = `characters:popular:${perPage}`;

  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as AniListPopularCharacter[] | null;
    if (cached) return cached;

    await limiter();
    const payload = await fetchJson<{
      data?: {
        Page?: {
          characters?: {
            id: number;
            name?: { full?: string | null; native?: string | null } | null;
            image?: { large?: string | null; medium?: string | null } | null;
            favourites?: number | null;
            media?: {
              nodes?: { title?: { romaji?: string | null; english?: string | null } | null }[] | null;
            } | null;
          }[] | null;
        } | null;
      } | null;
      errors?: { message?: string }[] | null;
    }>(
      ANILIST_ENDPOINT,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: `
            query ($perPage: Int) {
              Page(page: 1, perPage: $perPage) {
                characters(sort: FAVOURITES_DESC) {
                  id
                  name { full native }
                  image { large medium }
                  favourites
                  media(type: ANIME, perPage: 1, sort: POPULARITY_DESC) {
                    nodes { title { romaji english } }
                  }
                }
              }
            }
          `,
          variables: { perPage },
        }),
      },
      { timeoutMs: 10000, retries: 2 },
    );

    if (payload?.errors?.length) {
      throw new Error(`AniList: popüler karakterler — ${payload.errors.map((e) => e.message).join('; ')}`);
    }

    const characters = payload.data?.Page?.characters ?? [];
    const result: AniListPopularCharacter[] = [];
    for (const character of characters) {
      const title = character.media?.nodes?.[0]?.title;
      const name = character.name?.full || character.name?.native || '';
      if (!character.id || !name) continue;
      result.push({
        id: `anilist:character:${character.id}`,
        anilistId: character.id,
        name,
        nativeName: character.name?.native ?? undefined,
        image: character.image?.large || character.image?.medium || undefined,
        animeTitle: title?.english || title?.romaji || undefined,
        favourites: character.favourites ?? 0,
      });
    }

    cache.set(cacheKey, result);
    return result;
  });
}

/**
 * GÜNCEL SEZONUN trend animeleri (AniList `season + seasonYear`, TRENDING_DESC).
 * Keşfet sayfasındaki "TRENDING NOW" bölümü budur — klasikler değildir.
 * Sezon, çağrıldığı tarihe göre dinamik hesaplanır.
 */
export async function fetchSeasonalTrendingAnime(perPage = 12, signal?: AbortSignal): Promise<MediaSearchResult> {
  const season = getAnimeSeason();
  const cacheKey = `season-trending:${season.season}:${season.seasonYear}:${perPage}`;

  return dedupe(`anilist:${cacheKey}`, async () => {
    const cached = cache.get(cacheKey) as MediaSearchResult | null;
    if (cached) return cached;

    const queryDoc = `
      query ($season: MediaSeason, $year: Int, $perPage: Int) {
        Page(page: 1, perPage: $perPage) {
          pageInfo { total currentPage lastPage hasNextPage }
          media(type: ANIME, season: $season, seasonYear: $year, sort: TRENDING_DESC, isAdult: false) {
            ...MediaCore
          }
        }
      }
    `;

    const variables = { season: season.season, year: season.seasonYear, perPage };
    const payload = await graphql<AniListPageResponse>(queryDoc, variables, `sezon-trendleri (${season.labelEN})`);

    const media = payload.data?.Page?.media ?? [];
    const result: MediaSearchResult = {
      items: media.map(mapAniListMedia),
      page: 1,
      hasNextPage: Boolean(payload.data?.Page?.pageInfo?.hasNextPage),
      kind: 'anime',
      source: 'anilist',
    };

    cache.set(cacheKey, result);
    return result;
  }, signal);
}
