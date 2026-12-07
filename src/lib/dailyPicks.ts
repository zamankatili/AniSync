/**
 * Günün Önerileri — saf seçim katmanı.
 *
 * Havuz kaynağı (AniList) değişse de seçim kuralı aynıdır: önce yalnız
 * bitmiş (`finished`) eserler aday olur; sonra zevk sıralaması +
 * `pickDiverse` ya da sinyal yoksa gün-indeksi kaydırması uygulanır.
 * Bu modül ağ / React bilmez; hook yalnızca bunu çağırır.
 */
import { normalizeMediaStatus } from '../types/unified';
import { pickDiverse, rankByTaste, type TasteWeights } from './tasteProfile';

/** Saf seçim için gereken en küçük aday şekli (`UnifiedMedia` bunu sağlar). */
export interface DailyPickCandidate {
  status?: string | null;
  genres: string[];
}

/**
 * Aday havuzunu yalnız bitmiş eserlere indirger.
 *
 * Durum ham metni kaynaktan kaynağa değiştiği için karşılaştırma
 * `normalizeMediaStatus` üzerinden yapılır: AniList `FINISHED` kadar
 * Jikan tarzı `Finished Airing` de `finished` sayılır. Havuzda bitmiş
 * eser yoksa boş dizi döner — çağıran dürüst boş duruma düşer.
 */
export function filterFinishedPicks<T extends DailyPickCandidate>(items: readonly T[]): T[] {
  return items.filter((item) => normalizeMediaStatus(item.status) === 'finished');
}

export interface SelectDailyPicksOptions {
  count?: number;
  weights?: TasteWeights;
  hasSignal?: boolean;
  /** Gün kaydırma indeksi; varsayılan bugün (UTC gün sayısı). Testler sabitler. */
  dayIndex?: number;
}

export interface DailyPickSelection<T> {
  items: T[];
  personalized: boolean;
}

/**
 * Bitmiş havuzdan günün seçimini üretir. Sıralama kuralı eskisiyle aynı:
 * zevk sinyali isabet ediyorsa puan sırası + çeşitlilik; edilmiyorsa
 * gün-indeksi ile kaydırılmış liste + çeşitlilik (aynı gün tutarlı).
 */
export function selectDailyPicks<T extends DailyPickCandidate>(
  items: readonly T[],
  options: SelectDailyPicksOptions = {},
): DailyPickSelection<T> {
  const {
    count = 3,
    weights = {},
    hasSignal = false,
    dayIndex = Math.floor(Date.now() / 86400000),
  } = options;

  const finished = filterFinishedPicks(items);
  const ranked = rankByTaste(finished, (item) => item.genres, weights);
  const hasMatches = hasSignal && ranked.length > 0 && ranked[0].score > 0;

  if (hasMatches) {
    return { items: pickDiverse(ranked, count), personalized: true };
  }

  // Sinyal yoksa gün-indeksi ile kaydır; aynı gün herkeste tutarlı.
  const base = Math.max(1, ranked.length);
  const offset = dayIndex % base;
  const rotated = [...ranked.slice(offset), ...ranked.slice(0, offset)];
  return { items: pickDiverse(rotated, count), personalized: false };
}
