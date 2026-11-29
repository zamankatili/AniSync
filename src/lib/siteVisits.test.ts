import { beforeEach, describe, expect, it } from 'vitest';
import {
  SITE_VISIT_STORAGE_KEY,
  countDeviceVisits,
  getVisitDayKey,
  getVisitRangeStarts,
  markVisitDay,
  readVisitDays,
} from './siteVisits';

const makeStorage = () => {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
  };
};

describe('siteVisits helpers', () => {
  let storage: ReturnType<typeof makeStorage>;

  beforeEach(() => {
    storage = makeStorage();
  });

  it('uses the viewer local calendar for the day key', () => {
    expect(getVisitDayKey(new Date(2026, 10, 29, 0, 5))).toBe('2026-11-29');
    expect(getVisitDayKey(new Date(2026, 10, 29, 23, 55))).toBe('2026-11-29');
  });

  it('starts weeks on Monday and months/years on their first local day', () => {
    // 29 Kasım 2026 Pazar → hafta başı 23 Kasım Pazartesi.
    const sunday = new Date(2026, 10, 29, 18, 0);
    const starts = getVisitRangeStarts(sunday);

    expect(new Date(starts.day).getDay()).toBe(0);
    expect(getVisitDayKey(new Date(starts.week))).toBe('2026-11-23');
    expect(getVisitDayKey(new Date(starts.month))).toBe('2026-11-01');
    expect(getVisitDayKey(new Date(starts.year))).toBe('2026-01-01');
  });

  it('records one visit per device per local day', () => {
    const morning = new Date(2026, 10, 29, 9, 0);
    const evening = new Date(2026, 10, 29, 22, 0);
    const nextDay = new Date(2026, 10, 30, 1, 0);

    expect(markVisitDay(morning, storage).isNew).toBe(true);
    expect(markVisitDay(evening, storage).isNew).toBe(false);
    expect(readVisitDays(storage)).toEqual(['2026-11-29']);
    expect(markVisitDay(nextDay, storage).isNew).toBe(true);
    expect(readVisitDays(storage)).toEqual(['2026-11-29', '2026-11-30']);
  });

  it('ignores malformed or duplicated stored history', () => {
    storage.setItem(SITE_VISIT_STORAGE_KEY, JSON.stringify(['2026-11-29', 'nope', 42, '2026-11-29']));
    expect(readVisitDays(storage)).toEqual(['2026-11-29']);

    storage.setItem(SITE_VISIT_STORAGE_KEY, '{broken');
    expect(readVisitDays(storage)).toEqual([]);
  });

  it('survives storage that throws', () => {
    const broken = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(readVisitDays(broken)).toEqual([]);
    expect(markVisitDay(new Date(2026, 10, 29), broken)).toEqual({
      dayKey: '2026-11-29',
      days: ['2026-11-29'],
      isNew: true,
    });
  });

  it('counts device-only visits across all periods', () => {
    const days = ['2025-12-31', '2026-01-02', '2026-11-01', '2026-11-23', '2026-11-28', '2026-11-29'];
    const now = new Date(2026, 10, 29, 20, 0);
    const counts = countDeviceVisits(days, getVisitRangeStarts(now), now);

    expect(counts).toEqual({ day: 1, week: 3, month: 4, year: 5, total: 6 });
  });
});
