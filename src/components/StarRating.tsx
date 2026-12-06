import React, { useRef, useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { db } from '../firebase';
import { doc, getDoc, runTransaction } from 'firebase/firestore';
import { useCurrentUser } from '../hooks/useAppStoreSelectors';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useToastStore } from '../store/useToastStore';

export const StarRating = ({ animeId }: { animeId: number }) => {
  const currentUser = useCurrentUser();
  const { addToast } = useToastStore();
  const [userRating, setUserRating] = useState<number | null>(null);
  const [averageRating, setAverageRating] = useState<number>(0);
  const [totalRatings, setTotalRatings] = useState<number>(0);
  const [hoveredStar, setHoveredStar] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const fetchGenRef = useRef(0);
  const { t } = useAppTranslation();

  useEffect(() => {
    fetchRatings();
  }, [animeId, currentUser]);

  const fetchRatings = async () => {
    const gen = ++fetchGenRef.current;
    setLoading(true);
    try {
      const animeRef = doc(db, 'animeRatings', animeId.toString());
      const animeDoc = await getDoc(animeRef);
      if (gen !== fetchGenRef.current) return;

      if (animeDoc.exists()) {
        const data = animeDoc.data();
        setAverageRating(data.averageRating || 0);
        setTotalRatings(data.totalRatings || 0);
      } else {
        setAverageRating(0);
        setTotalRatings(0);
      }

      if (currentUser) {
        const userRatingRef = doc(db, `animeRatings/${animeId}/ratings`, currentUser.uid);
        const userRatingDoc = await getDoc(userRatingRef);
        if (gen !== fetchGenRef.current) return;
        if (userRatingDoc.exists()) {
          setUserRating(userRatingDoc.data().rating);
        } else {
          setUserRating(null);
        }
      }
    } catch (e) {
      console.error(e);
    }
    if (gen === fetchGenRef.current) setLoading(false);
  };

  const handleRate = async (rating: number) => {
    if (loading || submitting) return;
    if (!currentUser) {
      addToast(t('login_required'), 'error');
      return;
    }
    setSubmitting(true);

    // Optimistic UI update
    const oldRating = userRating;
    const oldAvg = averageRating;
    const oldTotal = totalRatings;
    setUserRating(rating);

    try {
      const userRatingRef = doc(db, `animeRatings/${animeId}/ratings`, currentUser.uid);
      const animeRef = doc(db, 'animeRatings', animeId.toString());

      // Transaction: tek kullanıcı tek oy; özet sayaç atomik güncellenir (O(1), yarışsız).
      const result = await runTransaction(db, async (tx) => {
        const userSnap = await tx.get(userRatingRef);
        const animeSnap = await tx.get(animeRef);

        const prevRating = userSnap.exists() ? Number(userSnap.data().rating) || 0 : 0;
        const data = animeSnap.exists() ? animeSnap.data() : {};
        const prevTotal = Number(data.totalRatings) || 0;
        // Eski kayıtlarda sumRatings yoksa ortalamadan türet.
        const prevSum = typeof data.sumRatings === 'number'
          ? data.sumRatings
          : (Number(data.averageRating) || 0) * prevTotal;

        const newTotal = prevRating > 0 ? prevTotal : prevTotal + 1;
        const newSum = prevSum - prevRating + rating;
        const avg = newTotal > 0 ? newSum / newTotal : 0;

        tx.set(userRatingRef, { rating, updatedAt: new Date().toISOString() });
        tx.set(animeRef, { averageRating: avg, totalRatings: newTotal, sumRatings: newSum }, { merge: true });
        return { avg, newTotal };
      });

      setAverageRating(result.avg);
      setTotalRatings(result.newTotal);
      addToast(t('rating_saved'), 'success');
    } catch (e) {
      console.error(e);
      setUserRating(oldRating); // Backtrack
      setAverageRating(oldAvg);
      setTotalRatings(oldTotal);
      addToast(t('rating_error'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex items-center gap-6 bg-white p-4 border-4 border-black neo-shadow">
      <div className="flex flex-col items-center justify-center min-w-[80px]">
        <span className="font-black uppercase tracking-widest text-[10px] text-neutral-500 mb-1">{t('rating_average')}</span>
        <span className="font-black text-3xl leading-none">{loading ? '-' : (totalRatings > 0 ? averageRating.toFixed(1) : '—')}</span>
        <span className="font-bold text-[10px] text-neutral-500 uppercase tracking-widest mt-1">{totalRatings} {t('ratings')}</span>
      </div>
      <div className="w-1 h-14 bg-black/10" />
      <div className="flex flex-col justify-center">
        <span className="font-black uppercase tracking-widest text-[10px] text-neutral-500 mb-2 pl-1 block">{t('your_rating')}</span>
        <div className="flex gap-1" role="radiogroup" aria-label={t('your_rating')} onMouseLeave={() => setHoveredStar(null)}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={userRating === star}
              aria-label={`${star} / 5`}
              disabled={loading || submitting}
              onClick={() => handleRate(star)}
              onMouseEnter={() => setHoveredStar(star)}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
            >
              <Star
                size={32}
                strokeWidth={2.5}
                className={`transition-colors ${(hoveredStar !== null ? star <= hoveredStar : userRating !== null && star <= userRating) ? 'text-rose-500 fill-rose-500' : 'text-neutral-200'}`}
              />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
