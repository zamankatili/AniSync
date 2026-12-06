import { describe, expect, it } from 'vitest';
import {
  addDaysToDayKey,
  diffDayKeys,
  getLocalDayKey,
  isValidDayKey,
  monthKeyOfDayKey,
  previousDayKey,
} from './dayKey';

describe('getLocalDayKey', () => {
  it('yerel gece yarısında gün döner (23:59:59 -> ertesi gün 00:00:00)', () => {
    // Yerel saat kurucusuyla: sonuç test makinesinin saat diliminden bağımsız.
    expect(getLocalDayKey(new Date(2026, 0, 31, 23, 59, 59))).toBe('2026-01-31');
    expect(getLocalDayKey(new Date(2026, 1, 1, 0, 0, 0))).toBe('2026-02-01');
  });

  it('ay sonunda ve yıl sonunda doğru kalır', () => {
    expect(getLocalDayKey(new Date(2026, 11, 31, 23, 59, 59))).toBe('2026-12-31');
    expect(getLocalDayKey(new Date(2027, 0, 1, 0, 0, 0))).toBe('2027-01-01');
  });

  it('iki basamaklı olmayan ayı/günü sıfırla doldurur', () => {
    expect(getLocalDayKey(new Date(2026, 8, 5, 12, 0, 0))).toBe('2026-09-05');
  });

  it('UTC anahtarından farklı olabilir: yerel 01:30 hâlâ aynı yerel gündür', () => {
    // UTC+3'te 01:30 yerel = önceki gün 22:30 UTC. Yerel anahtar 01:30'un günüdür.
    const local = new Date(2026, 5, 15, 1, 30, 0);
    expect(getLocalDayKey(local)).toBe('2026-06-15');
  });

  it('geçersiz tarih reddedilir', () => {
    expect(() => getLocalDayKey(new Date('bozuk'))).toThrow(RangeError);
  });
});

describe('gün anahtarı aritmetiği', () => {
  it('diffDayKeys ay/yıl sınırında doğru sayar', () => {
    expect(diffDayKeys('2026-01-31', '2026-02-01')).toBe(1);
    expect(diffDayKeys('2026-12-31', '2027-01-01')).toBe(1);
    expect(diffDayKeys('2026-01-01', '2026-01-01')).toBe(0);
    expect(diffDayKeys('2026-02-01', '2026-01-31')).toBe(-1);
  });

  it('addDaysToDayKey artık günü (2028 Şubat) doğru işler', () => {
    expect(addDaysToDayKey('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysToDayKey('2028-02-29', 1)).toBe('2028-03-01');
    expect(addDaysToDayKey('2026-02-28', 1)).toBe('2026-03-01');
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28');
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31');
  });

  it('geçersiz gün anahtarları NaN / hata üretir', () => {
    expect(diffDayKeys('bozuk', '2026-01-01')).toBeNaN();
    expect(() => addDaysToDayKey('2026-02-31', 1)).toThrow(RangeError);
    expect(() => addDaysToDayKey('2026-01-01', Number.NaN)).toThrow(RangeError);
  });

  it('isValidDayKey taşmış ve bozuk anahtarları reddeder', () => {
    expect(isValidDayKey('2026-01-31')).toBe(true);
    expect(isValidDayKey('2028-02-29')).toBe(true);
    expect(isValidDayKey('2026-02-29')).toBe(false);
    expect(isValidDayKey('15/06/2026')).toBe(false);
    expect(isValidDayKey(null)).toBe(false);
  });

  it('monthKeyOfDayKey YYYY-MM verir', () => {
    expect(monthKeyOfDayKey('2026-06-15')).toBe('2026-06');
    expect(() => monthKeyOfDayKey('bozuk')).toThrow(RangeError);
  });
});
