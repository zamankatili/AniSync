import { describe, expect, it } from 'vitest';
import { toDateSafe, getReadableTextColor, formatRelativeTime } from './utils';

describe('toDateSafe', () => {
  it('reads a Firestore-like Timestamp via toDate()', () => {
    const date = new Date('2026-11-10T12:00:00.000Z');
    const ts = { toDate: () => date, seconds: 0, nanoseconds: 0 };
    expect(toDateSafe(ts)?.toISOString()).toBe(date.toISOString());
  });

  it('reads a plain { seconds, nanoseconds } object (anonymous chat messages)', () => {
    const ms = 1762780800000; // 2025-11-10T12:00:00Z
    const value = { seconds: Math.floor(ms / 1000), nanoseconds: 250_000_000 };
    expect(toDateSafe(value)?.getTime()).toBe(Math.floor(ms / 1000) * 1000 + 250);
  });

  it('accepts Date and ISO strings', () => {
    expect(toDateSafe(new Date('2026-01-02T03:04:05Z'))?.toISOString()).toBe('2026-01-02T03:04:05.000Z');
    expect(toDateSafe('2026-01-02T03:04:05Z')?.toISOString()).toBe('2026-01-02T03:04:05.000Z');
  });

  it('returns null for invalid / missing values instead of throwing', () => {
    expect(toDateSafe(undefined)).toBeNull();
    expect(toDateSafe(null)).toBeNull();
    expect(toDateSafe('not-a-date')).toBeNull();
    expect(toDateSafe({})).toBeNull();
    expect(toDateSafe({ toDate: () => { throw new Error('boom'); } })).toBeNull();
    expect(toDateSafe({ toDate: () => new Date('invalid') })).toBeNull();
  });
});


describe('getReadableTextColor', () => {
  it('returns black on bright accents and white on dark accents', () => {
    expect(getReadableTextColor('#f59e0b')).toBe('#000000'); // amber dawn
    expect(getReadableTextColor('#d946ef')).toBe('#000000'); // fuchsia twilight
    expect(getReadableTextColor('#06b6d4')).toBe('#000000'); // cyan midnight
    expect(getReadableTextColor('#e11d48')).toBe('#ffffff'); // rose noon
  });

  it('handles missing hash prefix and odd input gracefully', () => {
    expect(getReadableTextColor('06b6d4')).toBe('#000000');
    expect(getReadableTextColor('not-a-color')).toBe('#ffffff');
  });
});

describe('formatRelativeTime', () => {
  const SEC = 1_000;
  const MIN = 60 * SEC;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;
  const ago = (ms: number) => new Date(Date.now() - ms);

  // Kısa damga tablosu: [30sn, 12dk, 3sa, 3g, 14g(2h), 60g(2a), 400g(1y)]
  const offsets = [30 * SEC, 12 * MIN, 3 * HOUR, 3 * DAY, 14 * DAY, 60 * DAY, 400 * DAY];
  const expected: Record<string, string[]> = {
    tr: ['şimdi', '12d', '3s', '3g', '2h', '2a', '1y'],
    en: ['now', '12m', '3h', '3d', '2w', '2mo', '1y'],
    ja: ['今', '12分', '3時間', '3日', '2週', '2ヶ月', '1年'],
    fr: ['maintenant', '12min', '3h', '3j', '2sem', '2mois', '1an'],
  };

  for (const [lang, stamps] of Object.entries(expected)) {
    it(`returns short stamps for ${lang}`, () => {
      offsets.forEach((offset, i) => {
        expect(formatRelativeTime(ago(offset), lang), `${lang} @${offset}`).toBe(stamps[i]);
      });
    });
  }

  it('defaults to tr and falls back to tr for unknown languages', () => {
    expect(formatRelativeTime(ago(12 * MIN))).toBe('12d');
    expect(formatRelativeTime(ago(12 * MIN), undefined)).toBe('12d');
    expect(formatRelativeTime(ago(12 * MIN), 'de')).toBe('12d');
    expect(formatRelativeTime(ago(12 * MIN), '')).toBe('12d');
  });

  it('normalizes region-cased language tags', () => {
    expect(formatRelativeTime(ago(12 * MIN), 'en-US')).toBe('12m');
    expect(formatRelativeTime(ago(3 * DAY), 'JA')).toBe('3日');
    expect(formatRelativeTime(ago(30 * SEC).toISOString(), 'fr-FR')).toBe('maintenant');
    expect(formatRelativeTime(Date.now() - 12 * MIN, 'en')).toBe('12m');
  });

  it('respects bucket boundaries (TR)', () => {
    const cases: Array<[number, string]> = [
      [59 * SEC, 'şimdi'],
      [60 * SEC, '1d'],
      [59 * MIN, '59d'],
      [60 * MIN, '1s'],
      [23 * HOUR, '23s'],
      [24 * HOUR, '1g'],
      [6 * DAY, '6g'],
      [7 * DAY, '1h'],
      [27 * DAY, '3h'],
      [28 * DAY, '1a'], // floor(28/30)=0 tuzağı: ay 1'e sabitlenir
      [359 * DAY, '11a'],
      [360 * DAY, '1y'], // floor(360/365)=0 tuzağı: yıl 1'e sabitlenir
      [800 * DAY, '2y'],
    ];
    for (const [offset, stamp] of cases) {
      expect(formatRelativeTime(ago(offset), 'tr'), `@${offset}`).toBe(stamp);
    }
  });

  it('returns empty string for invalid dates', () => {
    expect(formatRelativeTime('not-a-date', 'tr')).toBe('');
    expect(formatRelativeTime('')).toBe('');
  });
});
