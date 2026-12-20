import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchJikan } from './jikan';

/**
 * Jikan arama eşlemesi ve 429 davranışı (mock fetch).
 * Sözleşme: Jikan skoru 0–10 → birleşik model 0–100; kapak jpg öncelikli (MAL webp CDN 404'leri);
 * sayfalama `pagination` alanından; 429'da backoff'lu retry.
 * Not: modül durumları (limiter/önbellek) test dosyası boyunca yaşar —
 * her test benzersiz sorgu kullanır.
 */
const stubResponse = (init: { ok?: boolean; status?: number; body?: unknown } = {}) =>
  ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    headers: { get: () => null },
    json: async () => init.body ?? {},
  }) as unknown as Response;

const jikanItem = {
  mal_id: 5114,
  title: 'Hagane no Renkinjutsushi: Brotherhood',
  title_english: 'Fullmetal Alchemist: Brotherhood',
  title_japanese: '鋼の錬金術師',
  synopsis: 'Two brothers search for the Philosopher Stone.',
  images: {
    jpg: { image_url: 'jpg.jpg', large_image_url: 'jpg-l.jpg' },
    webp: { image_url: 'webp.jpg', large_image_url: 'webp-l.jpg' },
  },
  score: 9.1,
  episodes: 64,
  status: 'Finished Airing',
  type: 'TV',
  year: 2009,
  season: 'spring',
  genres: [{ mal_id: 1, name: 'Action' }],
  studios: [{ mal_id: 4, name: 'Bones' }],
  popularity: 1,
  members: 3000000,
  url: 'https://myanimelist.net/anime/5114',
};

describe('searchJikan — eşleme', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('skoru 0–100 ölçeğine çevirir, kapakta jpg’i seçer, sayfalamayı taşır', async () => {
    const fetchMock = vi.fn(async (_url: string) =>
      stubResponse({
        body: {
          data: [jikanItem],
          pagination: { current_page: 2, has_next_page: true, last_visible_page: 9 },
        },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchJikan({ kind: 'anime', query: 'fullmetal-bridge-check', page: 2, limit: 5 });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/anime?q=fullmetal-bridge-check');
    expect(url).toContain('sfw=true');
    expect(url).toContain('limit=5');
    expect(url).toContain('page=2');

    expect(result.page).toBe(2);
    expect(result.hasNextPage).toBe(true);
    expect(result.source).toBe('jikan');

    const [item] = result.items;
    expect(item.id).toBe('jikan:anime:5114');
    expect(item.displayTitle).toBe('Fullmetal Alchemist: Brotherhood');
    expect(item.title.romaji).toBe('Hagane no Renkinjutsushi: Brotherhood');
    expect(item.averageScore).toBe(91); // 9.1 × 10
    expect(item.cover?.large).toBe('jpg-l.jpg');
    expect(item.cover?.medium).toBe('jpg.jpg');
    expect(item.genres).toEqual(['Action']);
    expect(item.episodes).toBe(64);
    expect(item.seasonYear).toBe(2009);
    // MAL kimliği birleşik modelde de taşınır: seçici eşleştirmesi buna dayanır.
    expect(item.externalIds).toEqual({ mal: 5114 });
  });

  it('boş sorguda ağa çıkmadan boş sonuç döner', async () => {
    const fetchMock = vi.fn(async () => stubResponse());
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchJikan({ kind: 'anime', query: '   ' });
    expect(result.items).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('429 sonrası backoff ile yeniden deneyip başarıyı döner', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(stubResponse({ ok: false, status: 429 }))
      .mockResolvedValueOnce(
        stubResponse({ body: { data: [jikanItem], pagination: { current_page: 1, has_next_page: false } } }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await searchJikan({ kind: 'anime', query: 'fullmetal-retry-check' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.items[0]?.id).toBe('jikan:anime:5114');
  }, 20000);
});
