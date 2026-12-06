import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase';
import { diffDayKeys, getLocalDayKey } from '../lib/dayKey';

/**
 * Günün Anketi — Firestore `polls` koleksiyonunu dinler ve
 * dakika-tindey bir rotasyonla sıradaki ankete karar verir.
 * Koleksiyon boşsa anket gizlenir (tohumlama admin panelindedir).
 */
export const useDailyPoll = () => {
  const [activePoll, setActivePoll] = useState<any>(null);

  useEffect(() => {
    const pollsRef = query(collection(db, 'polls'), orderBy('pollIndex'), limit(100));
    const unsubscribe = onSnapshot(
      pollsRef,
      (snapshot) => {
        try {
          if (snapshot.empty) {
            // Anketler admin panelinden tohumlanır (normal kullanıcıların yazma izni yok)
            setActivePoll(null);
            return;
          }
          const pollsList: any[] = [];
          snapshot.forEach((doc) => pollsList.push({ id: doc.id, ...doc.data() }));

          // GÜNLÜK rotasyon: aynı gün içinde anket DEĞİŞMEZ (önceki dakika-bazlı
          // rotasyon "Her dakika başka anket" hatasına yol açıyordu)
          // Yerel gün indeksi: rotasyon yerel gece yarısında döner (UTC değil).
          const daysSinceEpoch = diffDayKeys('1970-01-01', getLocalDayKey());
          const current =
            pollsList.find((p) => p.pollIndex === daysSinceEpoch % pollsList.length) ??
            pollsList[0];
          setActivePoll(current);
        } catch (err) {
          console.warn('Polls sync warning:', err);
        }
      },
      (error) => {
        console.warn('Polls listener permission or network error (using local fallback):', error);
      }
    );
    return () => unsubscribe();
  }, []);

  return activePoll;
};
