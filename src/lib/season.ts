/**
 * Dinamik anime sezonu hesabı (kış/ilkbahar/yaz/sonbahar).
 * Hardcoded "2026 Sonbahar" gibi etiketleri türetmek için tek kaynak.
 */
export type AnimeSeasonKey = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export interface AnimeSeasonInfo {
  season: AnimeSeasonKey;
  seasonYear: number;
  /** API'lerde kullanılan küçük harfli ad (winter|spring|summer|fall) */
  slug: 'winter' | 'spring' | 'summer' | 'fall';
  labelTR: string;
  labelEN: string;
  labelJA: string;
  labelFR: string;
}

const SEASON_LABELS: Record<AnimeSeasonKey, { slug: AnimeSeasonInfo['slug']; tr: string; en: string; ja: string; fr: string }> = {
  WINTER: { slug: 'winter', tr: 'Kış', en: 'Winter', ja: '冬', fr: 'Hiver' },
  SPRING: { slug: 'spring', tr: 'İlkbahar', en: 'Spring', ja: '春', fr: 'Printemps' },
  SUMMER: { slug: 'summer', tr: 'Yaz', en: 'Summer', ja: '夏', fr: 'Été' },
  FALL:   { slug: 'fall',   tr: 'Sonbahar', en: 'Fall', ja: '秋', fr: 'Automne' },
};

export function getAnimeSeason(date: Date = new Date()): AnimeSeasonInfo {
  const month = date.getMonth(); // 0-11
  const season: AnimeSeasonKey =
    month <= 1 || month === 11 ? 'WINTER' :
    month <= 4 ? 'SPRING' :
    month <= 7 ? 'SUMMER' : 'FALL';

  // AniList MediaSeason kuralı (docs.anilist.co): WINTER = Aralık–Şubat,
  // SPRING = Mart–Mayıs, SUMMER = Haziran–Ağustos, FALL = Eylül–Kasım.
  // Yıl: Aralık, BİR SONRAKİ yılın kışına aittir ("Winter 2017 would also
  // include December 2016 releases" — AniList `seasonYear` açıklaması).
  // Eskiden Aralık için aynı yıl kullanılıyordu; böylece Aralık ayında
  // sorgu bir önceki kışın (Ocak–Mart) listesine düşüyordu.
  const seasonYear = month === 11 ? date.getFullYear() + 1 : date.getFullYear();
  const labels = SEASON_LABELS[season];

  return {
    season,
    seasonYear,
    slug: labels.slug,
    labelTR: `${seasonYear} ${labels.tr}`,
    labelEN: `${labels.en} ${seasonYear}`,
    labelJA: `${seasonYear}年${labels.ja}`,
    labelFR: `${labels.fr} ${seasonYear}`,
  };
}

/** Aktif dile göre sezon etiketi (ör. “Sonbahar 2026”, “Fall 2026”, “2026年秋”). */
export function getAnimeSeasonLabel(lang: string | undefined, date: Date = new Date()): string {
  const info = getAnimeSeason(date);
  switch ((lang || 'tr').slice(0, 2).toLowerCase()) {
    case 'ja':
      return info.labelJA;
    case 'fr':
      return info.labelFR;
    case 'en':
      return info.labelEN;
    default:
      return info.labelTR;
  }
}


