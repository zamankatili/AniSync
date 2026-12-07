/**
 * Günün Önerileri — AniList'te POPULARITY_DESC + status=FINISHED havuzundan
 * günün seçkisi (yalnız yayınlanmış/bitmiş eserler, `fetchAniListList`).
 *
 * Zevk sinyali seçilen türlerden ve izleme listesindeki durum/puanlardan
 * türetilir; aynı ana tür peş peşe gelmesin diye basit çeşitlilik uygulanır.
 * Sinyal yoksa gün-indeksi ile liste kaydırılır (her gün farklı ama tutarlı).
 * Uydurma yok: kapak/puan/bölüm/genres hepsi canlı kayıttan gelir.
 * Seçim mantığının kendisi `lib/dailyPicks` içindeki saf katmandadır;
 * havuz bir kez daha `filterFinishedPicks` ile bitmiş eserlere indirgenir,
 * böylece havuz kaynağı karışık durum dönse bile öneri yalnız bitişten olur.
 */
import { useCallback, useEffect, useState } from 'react';
import { fetchAniListList } from '../lib/api/anilist';
import { selectDailyPicks } from '../lib/dailyPicks';
import type { UnifiedMedia } from '../types/unified';
import { useTasteProfile } from './useTasteProfile';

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

    // 15 dk TTL'li paylaşılan AniList önbelleği `fetchAniListList` içinde
    // durum/sıra/perPage içeren ayrı bir anahtarla kullanılır; sezon
    // trendi ("TRENDING NOW") kendi anahtarıyla etkilenmeden kalır.
    fetchAniListList({ sort: 'POPULARITY_DESC', status: 'FINISHED', perPage: 30 })
      .then((pool) => {
        if (cancelled) return;
        const selection = selectDailyPicks(pool, { count, weights, hasSignal });
        setItems(selection.items);
        setPersonalized(selection.personalized);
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
