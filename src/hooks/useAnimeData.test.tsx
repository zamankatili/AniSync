// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import type { Anime } from '../types';
import { useAnimeData } from './useAnimeData';

/**
 * Hook veri katmanı sözleşmesi (mock fetch):
 * - `fetchByCriteria` (ülkesiz, yalnızca tür): AniList çökerse Jikan
 *   yedeğine DÜŞER (eskiden hata yedeği atlayıp çağırana fırlıyordu).
 * - `fetchByCriteria` eşleşmesiz katalogda ilgisiz "popüler klasikleri"
 *   sonuç gibi DÖNMEZ — boş liste döner, çağıran dürüst boş durum gösterir.
 * - `fetchSimilarAnime`: hatayı yutmaz, reddeder (hata ≠ boş sonuç).
 */

const stubResponse = (init: { ok?: boolean; status?: number; body?: unknown } = {}) =>
  ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    headers: { get: () => null },
    json: async () => init.body ?? {},
  }) as unknown as Response;

const jikanAnime = {
  mal_id: 424242,
  title: 'Jikan Fallback Anime',
  title_english: 'Jikan Fallback Anime',
  images: { jpg: { image_url: 'm.jpg', large_image_url: 'l.jpg' }, webp: { image_url: 'm.jpg', large_image_url: 'l.jpg' } },
  synopsis: '',
  score: 7.5,
  episodes: 12,
  status: 'Finished Airing',
  genres: [{ mal_id: 1, name: 'Action' }],
  year: 2020,
};

describe('useAnimeData.fetchByCriteria (ülkesiz tür filtresi)', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AniList hata verirse Jikan yedeğinin sonucunu döner', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(String(url));
        if (String(url).includes('graphql.anilist.co')) {
          return stubResponse({ ok: false, status: 500, body: {} });
        }
        return stubResponse({ body: { data: [jikanAnime] } });
      }),
    );

    const { result } = renderHook(() => useAnimeData());
    const holder: { value: Anime[] | null } = { value: null };
    await act(async () => {
      holder.value = await result.current.fetchByCriteria([1]);
    });

    expect(urls.some((u) => u.includes('graphql.anilist.co'))).toBe(true);
    expect(urls.some((u) => u.includes('api.jikan.moe'))).toBe(true);
    expect(holder.value?.map((a) => a.mal_id)).toEqual([424242]);
  }, 30000);

  it('bilinmeyen türde ilgisiz popüler listeyi sonuç gibi dönmez (boş döner)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stubResponse({ body: { data: [] } })),
    );

    const { result } = renderHook(() => useAnimeData());
    let out: Anime[] | null = null;
    await act(async () => {
      out = await result.current.fetchByCriteria([999999]);
    });

    expect(out).toEqual([]);
  }, 15000);
});

describe('useAnimeData.fetchSimilarAnime', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('AniList hatasında boş dizi YALANI yerine reddeder', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => stubResponse({ body: { errors: [{ message: 'Rate limit exceeded' }] } })),
    );

    const { result } = renderHook(() => useAnimeData());
    await expect(result.current.fetchSimilarAnime(16498)).rejects.toThrow(/öneriler/);
  }, 15000);
});
