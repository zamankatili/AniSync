// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { normalizeMediaStatus, type UnifiedMedia } from '../types/unified';

/**
 * `useDailyPicks` sözleşmesi (fetch katmanı mock'lu):
 * - Havuz AniList `fetchAniListList` üzerinden status=FINISHED +
 *   POPULARITY_DESC + perPage 30 olarak çekilir (15 dk TTL cache orada).
 * - Mock havuz karışık durumlarla gelse bile yalnız bitmiş eserler seçilir.
 * - Havuzda bitmiş yoksa `ready` + boş liste (dürüst boş durum);
 *   fetch reddederse `error` durumu korunur.
 */

const mocks = vi.hoisted(() => ({
  fetchAniListList: vi.fn(),
}));

vi.mock('../lib/api/anilist', () => ({
  fetchAniListList: mocks.fetchAniListList,
}));

vi.mock('./useTasteProfile', () => ({
  useTasteProfile: () => ({ weights: {}, signature: 'no-signal', keys: [], hasSignal: false }),
}));

import { useDailyPicks } from './useDailyPicks';

const media = (id: string, status: string | undefined, genres: string[] = ['Action']): UnifiedMedia =>
  ({
    id: `anilist:${id}`,
    source: 'anilist',
    sourceId: id,
    kind: 'anime',
    title: { romaji: id },
    displayTitle: id,
    status,
    genres,
    tags: [],
    studios: [],
    relations: [],
    externalLinks: [],
    updatedAt: 0,
  }) as UnifiedMedia;

const mixedPool: UnifiedMedia[] = [
  media('airing-1', 'RELEASING', ['Action']),
  media('done-1', 'FINISHED', ['Action']),
  media('done-2', 'Finished Airing', ['Fantasy']),
  media('upcoming-1', 'NOT_YET_RELEASED', ['Drama']),
  media('done-3', 'FINISHED', ['Drama']),
  media('done-4', 'FINISHED', ['Comedy']),
  media('hiatus-1', 'HIATUS', ['Horror']),
];

describe('useDailyPicks — yalnız bitmiş eserler', () => {
  beforeEach(() => {
    mocks.fetchAniListList.mockReset();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('FINISHED havuzu çeker ve karışık yanıtta yalnız bitmiş eserleri seçer', async () => {
    mocks.fetchAniListList.mockResolvedValue(mixedPool);

    const { result } = renderHook(() => useDailyPicks(3));

    await waitFor(() => expect(result.current.state).toBe('ready'));

    expect(mocks.fetchAniListList).toHaveBeenCalledWith({
      sort: 'POPULARITY_DESC',
      status: 'FINISHED',
      perPage: 30,
    });
    expect(result.current.items).toHaveLength(3);
    expect(result.current.items.every((pick) => normalizeMediaStatus(pick.status) === 'finished')).toBe(true);
    for (const pick of result.current.items) {
      expect(['anilist:done-1', 'anilist:done-2', 'anilist:done-3', 'anilist:done-4']).toContain(pick.id);
    }
    expect(result.current.items.map((pick) => pick.id)).not.toContain('anilist:airing-1');
    expect(result.current.items.map((pick) => pick.id)).not.toContain('anilist:upcoming-1');
  });

  it('bitmiş havuz boşsa ready + boş liste döner (uydurma öneri yok)', async () => {
    mocks.fetchAniListList.mockResolvedValue([media('airing-1', 'RELEASING'), media('upcoming-1', 'NOT_YET_RELEASED')]);

    const { result } = renderHook(() => useDailyPicks(3));

    await waitFor(() => expect(result.current.state).toBe('ready'));
    expect(result.current.items).toEqual([]);
    expect(result.current.personalized).toBe(false);
  });

  it('fetch reddederse state=error korunur', async () => {
    mocks.fetchAniListList.mockRejectedValue(new Error('AniList 429'));

    const { result } = renderHook(() => useDailyPicks(3));

    await waitFor(() => expect(result.current.state).toBe('error'));
    expect(result.current.items).toEqual([]);
  });
});
