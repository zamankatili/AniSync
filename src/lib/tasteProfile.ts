/**
 * Zevk profili — önerileri besleyen tek, saf hesaplama katmanı.
 *
 * Kaynaklar (hepsi kullanıcının kendi verisi):
 *   - onboarding/DNA anketinde seçilen `favoriteGenres`
 *   - izleme listesindeki durumlar ve kullanıcı puanları
 *
 * "AI" veya gizli bir eşleştirme iddiası yoktur: ağırlıklar açık ve
 * deterministiktir. Yorum/beğeni gibi topluluk sinyalleri buraya girmez.
 */
import type { WatchStatus } from '../types';
import { normalizeGenreKey } from './genreNames';

export type TasteWeights = Record<string, number>;

export interface TasteWatchItem {
  status: WatchStatus;
  userScore: number;
  anime?: { genres?: Array<{ name: string }> } | null;
}

export interface TasteInput {
  favoriteGenres?: string[] | null;
  watchlist?: TasteWatchItem[] | null;
}

/** Bir türe verilen ağırlık. Skor 0-10; 8+ güçlü olumlu sinyal. */
function statusWeight(status: WatchStatus): number {
  if (status === 'completed') return 2;
  if (status === 'watching') return 1;
  // plan_to_watch niyettir, kanıtlanmış zevk değildir; on_hold/dropped nötr.
  return 0;
}

export function buildTasteWeights(input: TasteInput): TasteWeights {
  const weights: TasteWeights = {};

  const add = (name: string, amount: number) => {
    const key = normalizeGenreKey(name);
    if (!key || amount <= 0) return;
    weights[key] = (weights[key] ?? 0) + amount;
  };

  for (const genre of input.favoriteGenres ?? []) add(genre, 3);

  for (const item of input.watchlist ?? []) {
    const base = statusWeight(item.status);
    const bonus = item.userScore >= 8 ? 1 : 0;
    const weight = base + bonus;
    if (weight <= 0) continue;
    for (const genre of item.anime?.genres ?? []) add(genre?.name ?? '', weight);
  }

  return weights;
}

export function tasteSignature(weights: TasteWeights): string {
  return Object.entries(weights)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}:${value}`)
    .join('|');
}

export function topTasteKeys(weights: TasteWeights, limit = 3): string[] {
  return Object.entries(weights)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([key]) => key);
}

/** Bir eserin türlerinin zevk profiliyle toplam eşleşme puanı. */
export function scoreGenres(genres: string[], weights: TasteWeights): number {
  const seen = new Set<string>();
  let score = 0;
  for (const genre of genres ?? []) {
    const key = normalizeGenreKey(genre);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    score += weights[key] ?? 0;
  }
  return score;
}

/** Profil eşleştirmesi için gereken en küçük, herkese açık alan kümesi. */
export interface TasteMatchProfile {
  uid: string;
  name?: string;
  handle?: string;
  avatarSeed?: string;
  photoURL?: string;
  bio?: string;
  favoriteGenres?: string[] | null;
}

export interface TasteMatch extends TasteMatchProfile {
  /** İki profilde de bulunan kanonik türler; önem sırasına göre. */
  sharedKeys: string[];
  /** Zevk ağırlıklarının toplamı; yüzde değil, ham eşleşme skoru. */
  score: number;
}

export function findTasteMatches(
  profiles: TasteMatchProfile[],
  selfUid: string | null | undefined,
  weights: TasteWeights,
  limit = 8,
): TasteMatch[] {
  return profiles
    .filter((profile) => profile.uid && profile.uid !== selfUid)
    .map((profile) => {
      const keys = Array.from(
        new Set((profile.favoriteGenres ?? []).map(normalizeGenreKey).filter(Boolean)),
      );
      const sharedKeys = keys
        .filter((key) => (weights[key] ?? 0) > 0)
        .sort((a, b) => (weights[b] ?? 0) - (weights[a] ?? 0) || a.localeCompare(b));
      return {
        ...profile,
        sharedKeys,
        score: sharedKeys.reduce((sum, key) => sum + (weights[key] ?? 0), 0),
      };
    })
    .filter((match) => match.sharedKeys.length > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.sharedKeys.length - a.sharedKeys.length ||
        (a.handle || a.name || '').localeCompare(b.handle || b.name || ''),
    )
    .slice(0, limit);
}

export interface RankedItem<T> {
  item: T;
  score: number;
  /** Aynı anahtar bir daha sayılmasın diye kanonik türler. */
  keys: string[];
}

export function rankByTaste<T>(
  items: T[],
  getGenres: (item: T) => string[],
  weights: TasteWeights,
): Array<RankedItem<T>> {
  return items
    .map((item) => {
      const raw = getGenres(item) ?? [];
      const keys = Array.from(new Set(raw.map(normalizeGenreKey).filter(Boolean)));
      return { item, keys, score: scoreGenres(raw, weights) };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Aynı ana türden peş peşe üç öneri çıkmaması için basit çeşitlilik.
 * Puan sırasını korur; yalnızca ilk turda ana tür tekrarını atlar, ikinci
 * turda kalan boş yerleri yine puan sırasıyla doldurur.
 */
export function pickDiverse<T>(ranked: Array<RankedItem<T>>, count: number): T[] {
  const chosen: T[] = [];
  const usedPrimary = new Set<string>();

  for (const entry of ranked) {
    if (chosen.length >= count) break;
    const primary = entry.keys[0];
    if (primary && usedPrimary.has(primary)) continue;
    chosen.push(entry.item);
    if (primary) usedPrimary.add(primary);
  }

  for (const entry of ranked) {
    if (chosen.length >= count) break;
    if (!chosen.includes(entry.item)) chosen.push(entry.item);
  }

  return chosen;
}
