import { useEffect } from 'react';
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { diffDayKeys, getLocalDayKey } from '../lib/dayKey';
import { useState } from 'react';

/**
 * Günün Anketi — Firestore `polls` koleksiyonundan güne göre tek anketi
 * çözer ve dinler.
 *
 * P-10: Önceden her ziyaretçi `limit(100)` ile tüm anket koleksiyonunu canlı
 * dinleyip günü istemcide seçiyordu. Artık yalnız toplam sayı (agregasyon)
 * alınır, `pollIndex == gün % sayı` eşleşen tek doküman dinlenir. Koleksiyon
 * boşsa anket gizlenir (tohumlama admin panelindedir).
 */
export const useDailyPoll = () => {
  const [activePoll, setActivePoll] = useState<any>(null);

  useEffect(() => {
    let alive = true;
    let unsubscribe: (() => void) | undefined;

    const fallbackToFirstPoll = async () => {
      try {
        const firstSnap = await getDocs(
          query(collection(db, 'polls'), orderBy('pollIndex'), limit(1)),
        );
        if (!alive) return;
        const firstDoc = firstSnap.docs[0];
        setActivePoll(firstDoc ? { id: firstDoc.id, ...firstDoc.data() } : null);
      } catch (err) {
        console.warn('Polls fallback read warning:', err);
      }
    };

    (async () => {
      try {
        const countSnap = await getCountFromServer(collection(db, 'polls'));
        if (!alive) return;
        const pollCount = countSnap.data().count;
        if (pollCount <= 0) {
          setActivePoll(null);
          return;
        }
        // Yerel gün indeksi: rotasyon yerel gece yarısında döner (UTC değil).
        const daysSinceEpoch = diffDayKeys('1970-01-01', getLocalDayKey());
        const targetIndex = daysSinceEpoch % pollCount;
        const activeQuery = query(
          collection(db, 'polls'),
          where('pollIndex', '==', targetIndex),
          limit(1),
        );
        unsubscribe = onSnapshot(
          activeQuery,
          (snapshot) => {
            if (!alive) return;
            const docSnap = snapshot.docs[0];
            if (docSnap) {
              setActivePoll({ id: docSnap.id, ...docSnap.data() });
            } else {
              void fallbackToFirstPoll();
            }
          },
          (error) => {
            console.warn('Polls listener permission or network error (using local fallback):', error);
          },
        );
      } catch (err) {
        console.warn('Polls sync warning:', err);
      }
    })();

    return () => {
      alive = false;
      unsubscribe?.();
    };
  }, []);

  return activePoll;
};
