import { describe, expect, it } from 'vitest';
import { filterFinishedPicks, selectDailyPicks } from './dailyPicks';

/**
 * Günün Önerileri saf seçim sözleşmesi:
 * - Havuz karışık durumlarla gelse bile yalnız bitmiş eserler seçilir.
 * - Jikan tarzı "Finished Airing" metni de AniList `FINISHED` gibi sayılır.
 * - Bitmiş havuz boşsa seçim boş döner (çağıran dürüst boş duruma düşer).
 * - Zevk sıralaması / çeşitlilik / gün-kaydırması davranışı korunur.
 */

interface Fixture {
  id: string;
  status?: string;
  genres: string[];
}

const item = (id: string, status: string | undefined, genres: string[]): Fixture => ({ id, status, genres });

describe('filterFinishedPicks — yalnız bitmiş eserler', () => {
  it('karışık statülü havuzdan yalnız finished olanları döndürür', () => {
    const pool = [
      item('done-anilist', 'FINISHED', ['Action']),
      item('airing', 'RELEASING', ['Action']),
      item('upcoming', 'NOT_YET_RELEASED', ['Drama']),
      item('hiatus', 'HIATUS', ['Fantasy']),
      item('cancelled', 'CANCELLED', ['Comedy']),
      item('unknown', undefined, ['Horror']),
    ];

    expect(filterFinishedPicks(pool).map((p) => p.id)).toEqual(['done-anilist']);
  });

  it('Jikan tarzı "Finished Airing" metnini de finished sayar', () => {
    const pool = [
      item('jikan-done', 'Finished Airing', ['Action']),
      item('jikan-airing', 'Currently Airing', ['Action']),
      item('jikan-not-aired', 'Not yet aired', ['Drama']),
      item('published-done', 'Finished Publishing', ['Fantasy']),
    ];

    expect(filterFinishedPicks(pool).map((p) => p.id)).toEqual(['jikan-done', 'published-done']);
  });

  it('havuz boşsa (ya da hiç bitmiş yoksa) boş döner', () => {
    expect(filterFinishedPicks([])).toEqual([]);
    expect(
      filterFinishedPicks([item('airing', 'RELEASING', ['Action']), item('upcoming', 'NOT_YET_RELEASED', ['Drama'])]),
    ).toEqual([]);
  });
});

describe('selectDailyPicks — seçim havuzu yalnız finished', () => {
  const mixedPool: Fixture[] = [
    item('airing-action', 'RELEASING', ['Action']),
    item('done-action', 'FINISHED', ['Action', 'Drama']),
    item('done-fantasy', 'Finished Airing', ['Fantasy']),
    item('upcoming-drama', 'NOT_YET_RELEASED', ['Drama']),
    item('done-drama', 'FINISHED', ['Drama']),
    item('done-comedy', 'FINISHED', ['Comedy']),
  ];

  it('zevk isabeti olsa bile devam eden eşleşmeyi seçmez, bitmişi seçer', () => {
    const selection = selectDailyPicks(mixedPool, {
      count: 3,
      weights: { action: 3 },
      hasSignal: true,
      dayIndex: 0,
    });

    expect(selection.personalized).toBe(true);
    expect(selection.items.map((p) => p.id)).toEqual(['done-action', 'done-fantasy', 'done-drama']);
    expect(selection.items.some((p) => p.id === 'airing-action')).toBe(false);
  });

  it('sinyal yokken gün-kaydırması yalnız bitmiş havuz üzerinde uygulanır', () => {
    // Bitmiş havuz sırası: done-action, done-fantasy, done-drama, done-comedy.
    // dayIndex=1 → kaydırılmış başlangıç done-fantasy olur.
    const selection = selectDailyPicks(mixedPool, { count: 2, weights: {}, hasSignal: false, dayIndex: 1 });

    expect(selection.personalized).toBe(false);
    expect(selection.items.map((p) => p.id)).toEqual(['done-fantasy', 'done-drama']);
  });

  it('havuz boşsa boş seçim döner ve kişiselleştirilmiş işaretlemez', () => {
    expect(selectDailyPicks([], { count: 3, weights: { action: 3 }, hasSignal: true })).toEqual({
      items: [],
      personalized: false,
    });
    expect(selectDailyPicks([item('only-airing', 'Currently Airing', ['Action'])], { count: 3 })).toEqual({
      items: [],
      personalized: false,
    });
  });
});
