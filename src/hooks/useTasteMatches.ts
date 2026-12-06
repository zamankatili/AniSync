import { useEffect, useState } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import { useAppStore } from '../context/AppStore';
import { genreAliasesFor } from '../lib/genreNames';
import { findTasteMatches, type TasteMatch, type TasteMatchProfile } from '../lib/tasteProfile';
import { useTasteProfile } from './useTasteProfile';

export interface UseTasteMatchesResult {
  matches: TasteMatch[];
  loading: boolean;
  error: boolean;
  hasSignal: boolean;
}

/**
 * Aynı zevk sinyaline sahip herkese açık profiller.
 *
 * Yalnızca halka açık `usersPublic/{uid}` aynasının `favoriteGenres`
 * alanında tek alanlı bir sorgu kullanır (özel `users` dokümanı artık
 * başkalarına kapalı — G-01); özel izleme listelerini okumaz,
 * yüzde/tahmin üretmez, takip ilişkisi uydurmaz. Eşleşmeyenler gizlenir;
 * hata durumunda boş liste döner.
 */
export function useTasteMatches(): UseTasteMatchesResult {
  const { currentUser, authLoading } = useAppStore();
  const { weights, signature, keys, hasSignal } = useTasteProfile();
  const [matches, setMatches] = useState<TasteMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const variants = keys.slice(0, 3).flatMap((key) => genreAliasesFor(key)).filter(Boolean);
  // Firestore array-contains-any en fazla 10 değer kabul eder.
  const queryGenres = Array.from(new Set(variants)).slice(0, 10);
  const queryKey = queryGenres.join('|');

  useEffect(() => {
    // Kimlik çözülmeden kendi profili "eşleşme" olarak görünebilir.
    if (authLoading) {
      setMatches([]);
      setLoading(true);
      setError(false);
      return;
    }
    if (!hasSignal || queryGenres.length === 0) {
      setMatches([]);
      setLoading(false);
      setError(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(false);

    const q = query(
      collection(db, 'usersPublic'),
      where('favoriteGenres', 'array-contains-any', queryGenres),
      limit(30),
    );

    getDocs(q)
      .then((snapshot) => {
        if (cancelled) return;
        const profiles: TasteMatchProfile[] = snapshot.docs.map((doc) => ({
          ...(doc.data() as Partial<TasteMatchProfile>),
          uid: doc.id,
        }));
        setMatches(findTasteMatches(profiles, currentUser?.uid, weights, 8));
      })
      .catch(() => {
        if (cancelled) return;
        setMatches([]);
        setError(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // `signature` ağırlıkların kararlı özetidir; nesne kimliği her render'da değişmez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, hasSignal, signature, currentUser?.uid, authLoading]);

  return { matches, loading, error, hasSignal };
}
