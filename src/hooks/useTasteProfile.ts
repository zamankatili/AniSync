import { useMemo } from 'react';
import { useAppStore } from '../context/AppStore';
import { buildTasteWeights, tasteSignature, topTasteKeys } from '../lib/tasteProfile';

/**
 * Kullanıcının kendi verisinden türetilen zevk profili.
 * Firestore'a yazmaz; öneri bileşenleri aynı sinyali kullanır.
 */
export function useTasteProfile() {
  const { userProfile, watchlist } = useAppStore();
  const favorites = userProfile.favoriteGenres ?? [];
  const favKey = favorites.slice().sort().join('|');

  const weights = useMemo(
    () => buildTasteWeights({ favoriteGenres: favorites, watchlist }),
    // favKey, içerik kimliği yerine kararlı bir primitif kullanır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [favKey, watchlist],
  );

  const signature = useMemo(() => tasteSignature(weights), [weights]);
  const keys = useMemo(() => topTasteKeys(weights, 10), [weights]);

  return { weights, signature, keys, hasSignal: keys.length > 0 };
}
