import { describe, it, expect } from 'vitest';
import {
  getDailyMaarif,
  getDayOfYear,
  getLocalDateKey,
  getMonthDayKey,
  pickLocalized,
} from './maarif';
import { ANIME_QUOTES } from '../data/animeQuotes';
import { OTAKU_MEMORIALS } from '../data/otakuMemorials';
import { OTAKU_ON_THIS_DAY } from '../data/otakuOnThisDay';

const LANGS = ['tr', 'en', 'ja', 'fr'] as const;

/**
 * TR'de yaz saati yok ama ziyaretçi her saat diliminden gelebilir. Node
 * `process.env.TZ` değişikliğini çalışma anında uygular (uygulamayan
 * platformlarda test yine geçer, yalnız DST dalını koşmaz).
 */
function withTimeZone<T>(timeZone: string, run: () => T): T {
  const previous = process.env.TZ;
  process.env.TZ = timeZone;
  try {
    return run();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

const quoteIndex = (date: Date): number =>
  ANIME_QUOTES.findIndex((quote) => quote.id === getDailyMaarif(date).quote.id);

describe('maarif', () => {
  it('returns the same leaf for the same local day', () => {
    const morning = new Date(2026, 6, 20, 8, 0, 0);
    const night = new Date(2026, 6, 20, 23, 59, 0);
    expect(getDailyMaarif(morning)).toEqual(getDailyMaarif(night));
  });

  it('finds curated on-this-day events', () => {
    const leaf = getDailyMaarif(new Date(2026, 6, 20));
    expect(leaf.monthDay).toBe('07-20');
    expect(leaf.event?.date).toBe('07-20');
  });

  it('falls back to the season note when no event exists', () => {
    const leaf = getDailyMaarif(new Date(2026, 10, 23));
    expect(leaf.monthDay).toBe('11-23');
    expect(leaf.event).toBeNull();
    expect(leaf.memorial).toBeNull();
    expect(leaf.seasonNote.tr).toContain('Güz');
  });

  it('finds memorial entries on their anniversary', () => {
    const leaf = getDailyMaarif(new Date(2026, 1, 9));
    expect(leaf.monthDay).toBe('02-09');
    expect(leaf.memorial?.name).toBe('Osamu Tezuka');
    expect(leaf.memorial?.deathYear).toBe(1989);
  });

  it('returns the event and the memorial together when both share a day', () => {
    for (const [month, day, memorialName] of [
      [4, 5, 'Isao Takahata'],
      [10, 4, 'Gunpei Yokoi'],
    ] as const) {
      const leaf = getDailyMaarif(new Date(2026, month - 1, day));
      expect(leaf.monthDay).toBe(`${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
      expect(leaf.event?.date).toBe(leaf.monthDay);
      expect(leaf.memorial?.name).toBe(memorialName);
    }
  });

  it('handles the leap day even though no entry is curated for it', () => {
    const leaf = getDailyMaarif(new Date(2028, 1, 29));
    expect(leaf.dateKey).toBe('2028-02-29');
    expect(leaf.monthDay).toBe('02-29');
    expect(leaf.event).toBeNull();
    expect(leaf.memorial).toBeNull();
    expect(leaf.quote.id.length).toBeGreaterThan(0);
    expect(leaf.seasonNote.tr).toContain('Kış');
  });

  it('normalizes BCP-47 locale tags instead of falling back to English', () => {
    const value = { tr: 'Türkçe', en: 'English', ja: '日本語', fr: 'Français' };
    expect(pickLocalized(value, 'tr-TR')).toBe('Türkçe');
    expect(pickLocalized(value, 'ja-JP')).toBe('日本語');
    expect(pickLocalized(value, 'fr_FR')).toBe('Français');
    expect(pickLocalized(value, 'de-DE')).toBe('English');
  });

  it('falls back to English for empty or unknown languages', () => {
    const value = { tr: 'Türkçe', en: 'English', ja: '日本語', fr: 'Français' };
    expect(pickLocalized(value, '')).toBe('English');
    expect(pickLocalized(value, 'TR')).toBe('Türkçe');
    expect(pickLocalized(value, 'ja_JP')).toBe('日本語');
    expect(pickLocalized({ ...value, tr: '' }, 'tr')).toBe('English');
  });

  it('formats stable local date keys', () => {
    const date = new Date(2026, 0, 5);
    expect(getLocalDateKey(date)).toBe('2026-01-05');
    expect(getMonthDayKey(date)).toBe('01-05');
    expect(getMonthDayKey(new Date(2028, 1, 29))).toBe('02-29');
  });
});

describe('getDayOfYear', () => {
  it('returns the calendar day of the year for known dates', () => {
    expect(getDayOfYear(new Date(2026, 0, 1))).toBe(1);
    expect(getDayOfYear(new Date(2026, 2, 29))).toBe(88); // AB yaz saati geçişi
    expect(getDayOfYear(new Date(2026, 6, 1))).toBe(182);
    expect(getDayOfYear(new Date(2026, 9, 25))).toBe(298); // AB kış saati geçişi
    expect(getDayOfYear(new Date(2026, 11, 31))).toBe(365);
    expect(getDayOfYear(new Date(2028, 1, 29))).toBe(60); // artık gün
    expect(getDayOfYear(new Date(2028, 11, 31))).toBe(366);
    expect(getDayOfYear(new Date(2029, 0, 1))).toBe(1);
  });

  it('increments by exactly one for every day, even across DST transitions', () => {
    withTimeZone('Europe/Berlin', () => {
      for (const [year, length] of [[2026, 365], [2028, 366]] as const) {
        const cursor = new Date(year, 0, 1);
        for (let expected = 1; expected <= length; expected++) {
          expect(getDayOfYear(cursor), `${year}-${cursor.getMonth() + 1}-${cursor.getDate()}`).toBe(expected);
          cursor.setDate(cursor.getDate() + 1);
        }
      }
    });
  });

  it('is independent of the time of day on DST transition days', () => {
    withTimeZone('Europe/Berlin', () => {
      for (const [month, day] of [[2, 29], [2, 30], [9, 25], [9, 26]] as const) {
        const midnight = new Date(2026, month, day);
        const lastMinute = new Date(2026, month, day, 23, 59, 59, 999);
        expect(getDayOfYear(lastMinute)).toBe(getDayOfYear(midnight));
      }
    });
  });
});

describe('daily quote rotation', () => {
  it('advances by exactly one quote per day across New Year', () => {
    for (const [from, to] of [
      [new Date(2026, 11, 31), new Date(2027, 0, 1)],
      [new Date(2028, 11, 31), new Date(2029, 0, 1)],
    ]) {
      expect(quoteIndex(to)).toBe((quoteIndex(from) + 1) % ANIME_QUOTES.length);
    }
  });

  it('advances by exactly one quote per day across the leap day', () => {
    expect(quoteIndex(new Date(2028, 1, 29))).toBe((quoteIndex(new Date(2028, 1, 28)) + 1) % ANIME_QUOTES.length);
    expect(quoteIndex(new Date(2028, 2, 1))).toBe((quoteIndex(new Date(2028, 1, 29)) + 1) % ANIME_QUOTES.length);
  });
});

describe('curated maarif data', () => {
  const isValidMonthDay = (value: string): boolean => {
    if (!/^\d{2}-\d{2}$/.test(value)) return false;
    const [month, day] = value.split('-').map(Number);
    if (month < 1 || month > 12 || day < 1) return false;
    // 2024 artık yıl: 02-29 gerçek bir takvim anahtarı olarak kabul edilir.
    const probe = new Date(Date.UTC(2024, month - 1, day));
    return probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  };

  it('uses unique, real MM-DD keys in each dataset', () => {
    const quoteIds = ANIME_QUOTES.map((quote) => quote.id);
    expect(new Set(quoteIds).size).toBe(quoteIds.length);

    for (const dates of [
      OTAKU_ON_THIS_DAY.map((event) => event.date),
      OTAKU_MEMORIALS.map((entry) => entry.date),
    ]) {
      expect(new Set(dates).size).toBe(dates.length);
      for (const date of dates) expect(isValidMonthDay(date), date).toBe(true);
    }
  });

  it('localizes every record into all four languages', () => {
    for (const quote of ANIME_QUOTES) {
      for (const lang of LANGS) expect(quote.text[lang].trim()).not.toBe('');
    }
    for (const event of OTAKU_ON_THIS_DAY) {
      for (const lang of LANGS) expect(event.text[lang].trim()).not.toBe('');
    }
    for (const entry of OTAKU_MEMORIALS) {
      for (const lang of LANGS) {
        expect(entry.role[lang].trim()).not.toBe('');
        expect(entry.text[lang].trim()).not.toBe('');
      }
    }
  });

  it('only links well-formed https sources', () => {
    const sources = [
      ...OTAKU_ON_THIS_DAY.map((event) => event.source),
      ...OTAKU_MEMORIALS.map((entry) => entry.source),
    ].filter((source): source is { label: string; url: string } => Boolean(source));

    expect(sources.length).toBeGreaterThan(0);
    for (const source of sources) {
      expect(source.label.trim()).not.toBe('');
      expect(() => new URL(source.url)).not.toThrow();
      expect(new URL(source.url).protocol).toBe('https:');
    }
  });

  it('surfaces every curated date through getDailyMaarif', () => {
    // Artık yıl kullanılır ki 02-29 kaydı eklendiğinde de doğru güne düşsün.
    for (const event of OTAKU_ON_THIS_DAY) {
      const [month, day] = event.date.split('-').map(Number);
      expect(getDailyMaarif(new Date(2028, month - 1, day)).event).toBe(event);
    }
    for (const entry of OTAKU_MEMORIALS) {
      const [month, day] = entry.date.split('-').map(Number);
      expect(getDailyMaarif(new Date(2028, month - 1, day)).memorial).toBe(entry);
    }
  });
});
