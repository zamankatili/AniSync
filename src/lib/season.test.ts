import { describe, expect, it } from 'vitest';
import { getAnimeSeason } from './season';

/**
 * `getAnimeSeason` AniList `MediaSeason`/`seasonYear` ile bire bir çalışır:
 * WINTER = Aralık–Şubat, SPRING = Mart–Mayıs, SUMMER = Haziran–Ağustos,
 * FALL = Eylül–Kasım (docs.anilist.co). Yıl kritik noktası Aralık:
 * Aralık, BİR SONRAKİ yılın kışına aittir ("Winter 2017 would also include
 * December 2016 releases"). Eskiden Aralık aynı yıla yazılıyordu; Aralık
 * ayında sezon sorgusu bir önceki kışın listesine düşüyordu.
 */
const at = (year: number, monthIndex: number): Date => new Date(year, monthIndex, 15, 12, 0, 0);

describe('getAnimeSeason — AniList sezon sınırları', () => {
  it('Ocak/Şubat kışı içinde bulunduğu yıla yazar', () => {
    expect(getAnimeSeason(at(2026, 0))).toMatchObject({ season: 'WINTER', seasonYear: 2026 });
    expect(getAnimeSeason(at(2026, 1))).toMatchObject({ season: 'WINTER', seasonYear: 2026 });
  });

  it('Aralık kışını BİR SONRAKİ yıla yazar (mevsim kayması düzeltmesi)', () => {
    const info = getAnimeSeason(at(2026, 11));
    expect(info.season).toBe('WINTER');
    expect(info.seasonYear).toBe(2027);
    expect(info.labelEN).toBe('Winter 2027');
    expect(info.labelTR).toBe('2027 Kış');
  });

  it('Mart–Mayıs SPRING, Haziran–Ağustos SUMMER, Eylül–Kasım FALL', () => {
    expect(getAnimeSeason(at(2026, 2)).season).toBe('SPRING');
    expect(getAnimeSeason(at(2026, 4))).toMatchObject({ season: 'SPRING', seasonYear: 2026 });
    expect(getAnimeSeason(at(2026, 5)).season).toBe('SUMMER');
    expect(getAnimeSeason(at(2026, 7))).toMatchObject({ season: 'SUMMER', seasonYear: 2026 });
    expect(getAnimeSeason(at(2026, 8)).season).toBe('FALL');
    expect(getAnimeSeason(at(2026, 10))).toMatchObject({ season: 'FALL', seasonYear: 2026 });
  });

  it('slug ve etiketler yılla birlikte tutarlı', () => {
    const dec = getAnimeSeason(at(2026, 11));
    expect(dec.slug).toBe('winter');
    expect(dec.labelJA).toBe('2027年冬');
    expect(getAnimeSeason(at(2026, 8))).toMatchObject({ slug: 'fall', labelEN: 'Fall 2026' });
  });
});
