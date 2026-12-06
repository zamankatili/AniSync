/**
 * AniList `Media.recommendations` — topluluk önerileri.
 *
 * Her sonuç, animeyi animeye bağlayan gerçek topluluk oylamasıdır (`rating`).
 * Uydurma "eşleşme yüzdesi" ya da küratör görevi gören sabit cümleler kullanılmaz;
 * sonuç boşsa boş dizi döner (dürüst boş durum).
 *
 * Hata davranışı: ağ/GraphQL hatası YUTULMAZ — fonksiyon reddeder (throw).
 * Eskiden hata `[]` olarak döndüğü için çağıran taraf hatayı gerçek boş
 * sonuçtan ayıramıyor, kullanıcıya kalıcı "öneri yok" durumu gösteriliyordu.
 */
import type { Anime } from '../types';
import { getAniListRecommendationsByMalId, type AniListRecommendationEntry } from './api/anilist';
import { toLegacyAnime } from './api/animeBridge';

export interface SimilarRecommendation {
  anime: Anime;
  /** AniList `rating` — topluluğun bu öneriye verdiği gerçek oy. */
  votes: number;
  genres: string[];
}

/**
 * Ham AniList önerilerini ekrana uygun biçime çevirir (saf fonksiyon).
 * MAL kimliği olmayan kayıtlar elenir (uygulama MAL kimliğiyle çalışır),
 * aynı seri iki kez listelenmez; AniList zaten `RATING_DESC` sıraladığı
 * için ilk görünen (en yüksek oy) korunur.
 */
export function mapSimilarRecommendations(
  raw: AniListRecommendationEntry[],
  limit = 6,
): SimilarRecommendation[] {
  const seen = new Set<number>();
  const out: SimilarRecommendation[] = [];
  for (const { rating, media } of raw) {
    const malId = media.externalIds?.mal;
    if (typeof malId !== 'number' || !Number.isFinite(malId) || malId <= 0 || seen.has(malId)) {
      continue;
    }
    seen.add(malId);
    out.push({
      anime: toLegacyAnime(media, malId),
      votes: rating,
      genres: media.genres.slice(0, 3),
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function fetchSimilarRecommendations(malId: number, limit = 6): Promise<SimilarRecommendation[]> {
  if (!Number.isFinite(malId) || malId <= 0) {
    throw new Error(`Geçersiz MAL kimliği: ${malId}`);
  }
  // Hata burada yutulmaz: çağıran taraf (SimilarAnimeFinder) hata durumunu
  // gerçek boş sonuçtan ayırt edip kullanıcıya tekrar deneme sunar.
  const raw = await getAniListRecommendationsByMalId(malId, Math.max(limit, 12));
  return mapSimilarRecommendations(raw, limit);
}
