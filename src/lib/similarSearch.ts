/**
 * Benzer anime seçici için dayanıklı arama zinciri.
 *
 * Sorun: AniList `search` kısa/standart sorgularda iyi çalışır ama uzun
 * Japonca romaji başlıklarda tek yazım farkına takılır. Örnek:
 * "Dungeon ni Deai o Motomeru no wa Machigatteiru Darō ka" (o + ō) 0 sonuç
 * verirken "…wo…Darou…" ve ilk-3-kelime önekleri sonuç verir.
 *
 * Çözüm: sorgu varyantlarını sırayla dener (orijinal → aksansız →
 * "o"→"wo" parçacık varyantı → ilk 3 kelime öneki), ilk dolu sonucu
 * kullanır; hepsi boşsa Jikan'ı (MAL veritabanı) dener. Hiçbiri sonuç
 * vermezse son hatayı fırlatır (çağıran hata/boş ayrımını yapsın).
 */
import { searchAniList } from './api/anilist';
import { searchJikan } from './api/jikan';
import { toLegacyAnime } from './api/animeBridge';
import type { UnifiedMedia } from '../types/unified';
import type { Anime } from '../types';

export const stripDiacritics = (value: string): string =>
  value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Denenecek sorgu varyantları (sıra önemli; yinelenenler elenir). */
export const buildSearchVariants = (raw: string): string[] => {
  const original = raw.trim().replace(/\s+/g, ' ');
  if (!original) return [];
  const stripped = stripDiacritics(original);
  // Japonca parçacık "o", kütüphane kayıtlarında genellikle "wo" yazılır.
  const woVariant = stripped.replace(/\s+o\s+/gi, ' wo ');
  const words = stripped.split(' ').filter(Boolean);
  const prefix3 = words.slice(0, 3).join(' ');
  const prefix2 = words.slice(0, 2).join(' ');
  const all = [original, stripped, woVariant, prefix3, prefix2];
  return all.filter((v, i) => v && all.indexOf(v) === i);
};

const toPickerAnime = (items: UnifiedMedia[]): Anime[] =>
  items
    .filter((item) => typeof item.externalIds?.mal === 'number' && Number(item.externalIds!.mal) > 0)
    .map((item) => toLegacyAnime(item, item.externalIds!.mal as number))
    .slice(0, 6);

/**
 * Seçici için anime arar: AniList varyantları → Jikan yedeği.
 * Sonuç yoksa [] döner; tüm denemeler hata verirse son hatayı fırlatır.
 */
export const searchAnimeForPicker = async (
  rawQuery: string,
  signal?: AbortSignal,
): Promise<Anime[]> => {
  const query = rawQuery.trim();
  if (!query) return [];

  let lastError: unknown = null;

  for (const variant of buildSearchVariants(query)) {
    if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('Aborted');
    try {
      const result = await searchAniList({ kind: 'anime', query: variant, page: 1, perPage: 12, signal });
      const mapped = toPickerAnime(result.items);
      if (mapped.length > 0) return mapped;
    } catch (err) {
      if (signal?.aborted) throw err;
      lastError = err;
    }
  }

  // Jikan (MAL) yedeği: Japonca başlıklarda AniList'ten daha hoşgörülü.
  try {
    const jikan = await searchJikan({ kind: 'anime', query, limit: 12, signal });
    const mapped = toPickerAnime(jikan.items);
    if (mapped.length > 0) return mapped;
  } catch (err) {
    if (signal?.aborted) throw err;
    lastError ??= err;
  }

  if (lastError) throw lastError;
  return [];
};
