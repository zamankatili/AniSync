/**
 * Günün Önerileri — bu sezonun CANLI AniList trendlerinden günün seçkisi.
 *
 * Zevk sinyali seçilen türlerden ve izleme listesindeki durum/puanlardan
 * türetilir; aynı ana tür peş peşe gelmesin diye basit çeşitlilik uygulanır.
 * Sinyal yoksa gün-indeksi ile liste kaydırılır (her gün farklı ama tutarlı).
 * Uydurma yok: kapak/puan/bölüm/genres hepsi canlı kayıttan gelir.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchSeasonalTrendingAnime } from '../lib/api/anilist';
import type { UnifiedMedia } from '../types/unified';
import { useTasteProfile } from './useTasteProfile';
import { pickDiverse, rankByTaste } from '../lib/tasteProfile';

export type PicksState = 'loading' | 'ready' | 'error';

export interface UseDailyPicksResult {
  items: UnifiedMedia[];
  /** Kullanıcı tür seçti ve isabet eden eşleşmeler var. */
  personalized: boolean;
  state: PicksState;
  refresh: () => void;
}

export function useDailyPicks(count = 3): UseDailyPicksResult {
  const { weights, signature, hasSignal } = useTasteProfile();
  const [items, setItems] = useState<UnifiedMedia[]>([]);
  const [personalized, setPersonalized] = useState(false);
  const [state, setState] = useState<PicksState>('loading');
  const [nonce, setNonce] = useState(0);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState('loading');

    fetchSeasonalTrendingAnime(24)
      .then((result) => {
        if (cancelled) return;
        const ranked = rankByTaste(result.items, (item) => item.genres, weights);
        const hasMatches = hasSignal && ranked.length > 0 && ranked[0].score > 0;
        let picked: UnifiedMedia[];

        if (hasMatches) {
          picked = pickDiverse(ranked, count);
        } else {
          // Sinyal yoksa gün-indeksi ile kaydır; aynı gün herkeste tutarlı.
          const dayIndex = Math.floor(Date.now() / 86400000);
          const base = Math.max(1, ranked.length);
          const offset = dayIndex % base;
          const rotated = [...ranked.slice(offset), ...ranked.slice(0, offset)];
          picked = pickDiverse(rotated, count);
        }

        setItems(picked);
        setPersonalized(hasMatches);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });

    return () => {
      cancelled = true;
    };
    // `signature` zevk ağırlıklarının kararlı özetidir; her render'da değişmez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, hasSignal, count, nonce]);

  return { items, personalized, state, refresh };
}
