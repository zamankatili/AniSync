import { describe, expect, it } from 'vitest';
import type { UnifiedMedia } from '../../types/unified';
import { toLegacyAnime } from './animeBridge';

/**
 * `toLegacyAnime` köprüsü: AniList/Jikan `UnifiedMedia` → eski `Anime`.
 * Kritik sözleşme: `mal_id` gerçek MAL kimliği, `anilist_id` YALNIZCA
 * gerçek AniList kimliği olabilir (Jikan kaynağında `sourceId` MAL
 * kimliğidir — eskiden `anilist_id` alanına da yazılıyordu).
 */
const baseMedia = (overrides: Partial<UnifiedMedia> = {}): UnifiedMedia =>
  ({
    id: 'anilist:21',
    source: 'anilist',
    sourceId: '21',
    kind: 'anime',
    title: { romaji: 'Shingeki no Kyojin', english: 'Attack on Titan', native: '進撃の巨人' },
    displayTitle: 'Attack on Titan',
    synopsis: 'Humanity fights titans.',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg', color: '#fff' },
    banner: 'b.jpg',
    format: 'TV',
    status: 'FINISHED',
    season: 'SPRING',
    seasonYear: 2013,
    startDate: { year: 2013, month: 4, day: 7 },
    episodes: 25,
    averageScore: 85,
    genres: ['Action', 'Drama'],
    tags: [],
    studios: [{ id: 11, name: 'Wit Studio' }],
    relations: [],
    externalLinks: [],
    updatedAt: 1700000000,
    externalIds: { anilist: 21, mal: 16498 },
    trailer: { id: 'LH1K2n5N5nY', site: 'youtube' },
    ...overrides,
  }) as UnifiedMedia;

describe('toLegacyAnime — kimlikler', () => {
  it('AniList kaynağında mal/anilist kimliklerini korur', () => {
    const anime = toLegacyAnime(baseMedia());
    expect(anime.mal_id).toBe(16498);
    expect(anime.anilist_id).toBe(21);
  });

  it('Jikan kaynağında sourceId MAL kimliğini anilist_id alanına YAZMAZ', () => {
    const anime = toLegacyAnime(
      baseMedia({
        id: 'jikan:anime:16498',
        source: 'jikan',
        sourceId: '16498',
        externalIds: undefined,
      }),
    );
    expect(anime.mal_id).toBe(0);
    expect(anime.anilist_id).toBeUndefined();
  });

  it('fallback MAL kimliği yalnızca mal_id alanını doldurur', () => {
    const anime = toLegacyAnime(
      baseMedia({ externalIds: { anilist: 21, mal: undefined } }),
      9999,
    );
    expect(anime.mal_id).toBe(9999);
    expect(anime.anilist_id).toBe(21);
  });

  it('AniList kaynağında externalIds yoksa sourceId anilist_id olur', () => {
    const anime = toLegacyAnime(baseMedia({ externalIds: undefined }));
    expect(anime.anilist_id).toBe(21);
    expect(anime.mal_id).toBe(0);
  });
});

describe('toLegacyAnime — alan eşleme', () => {
  it('title romaji, title_english İngilizce başlığı taşır', () => {
    const anime = toLegacyAnime(baseMedia());
    expect(anime.title).toBe('Shingeki no Kyojin');
    expect(anime.title_english).toBe('Attack on Titan');
  });

  it('images jpg/webp aynı kapakları paylaşır (medium/large)', () => {
    const anime = toLegacyAnime(baseMedia());
    expect(anime.images.jpg.image_url).toBe('m.jpg');
    expect(anime.images.jpg.large_image_url).toBe('l.jpg');
    expect(anime.images.webp.image_url).toBe('m.jpg');
    expect(anime.images.webp.large_image_url).toBe('l.jpg');
  });

  it('skor 0–100 birleşik puandan 0–10 ölçeğine çevrilir; yoksa null', () => {
    expect(toLegacyAnime(baseMedia({ averageScore: 87 })).score).toBe(8.7);
    expect(toLegacyAnime(baseMedia({ averageScore: null })).score).toBeNull();
  });

  it('yıl seasonYear yoksa startDate yılından gelir', () => {
    const anime = toLegacyAnime(
      baseMedia({ seasonYear: null, startDate: { year: 2019, month: 10, day: 7 } }),
    );
    expect(anime.year).toBe(2019);
  });

  it('season küçük harfe iner, durum eski Jikan metnine döner', () => {
    const anime = toLegacyAnime(baseMedia());
    expect(anime.season).toBe('spring');
    expect(anime.status).toBe('Finished Airing');
    expect(toLegacyAnime(baseMedia({ status: 'RELEASING' })).status).toBe('Currently Airing');
    expect(toLegacyAnime(baseMedia({ status: 'NOT_YET_RELEASED' })).status).toBe('Not yet aired');
  });

  it('türler ve stüdyolar korunur; YouTube fragmanı embed URL üretir', () => {
    const anime = toLegacyAnime(baseMedia());
    expect(anime.genres.map((g) => g.name)).toEqual(['Action', 'Drama']);
    expect(anime.studios).toEqual([{ mal_id: 11, name: 'Wit Studio' }]);
    expect(anime.trailer?.youtube_id).toBe('LH1K2n5N5nY');
    expect(anime.trailer?.embed_url).toBe('https://www.youtube.com/embed/LH1K2n5N5nY');
  });

  it('YouTube dışı fragman eski modele taşınmaz', () => {
    const anime = toLegacyAnime(baseMedia({ trailer: { id: 'x', site: 'vimeo' } }));
    expect(anime.trailer).toBeUndefined();
  });
});
