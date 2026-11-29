import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  getCountFromServer,
  query,
  serverTimestamp,
  Timestamp,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  countDeviceVisits,
  getVisitDayKey,
  getVisitRangeStarts,
  markVisitDay,
  readVisitDays,
  VISIT_PERIODS,
  type VisitCounts,
  type VisitRangeStarts,
} from '../lib/siteVisits';

export type SiteVisitSource = 'community' | 'device';

interface SiteVisitState {
  counts: VisitCounts;
  source: SiteVisitSource;
  loading: boolean;
}

const EMPTY_COUNTS: VisitCounts = { day: null, week: null, month: null, year: null, total: null };
const COUNT_CACHE_TTL_MS = 30_000;
const REFRESH_MS = 5 * 60_000;

/** Aynı gün birden fazla kart/StrictMode olsa da tek yazım denemesi yapılır. */
let attemptedVisitDay: string | null = null;

async function recordDailyVisit(dayKey: string): Promise<void> {
  if (attemptedVisitDay === dayKey) return;
  attemptedVisitDay = dayKey;
  try {
    await addDoc(collection(db, 'siteVisits'), { at: serverTimestamp() });
  } catch {
    // Ziyaret sayacı isteğe bağlı: rules/offline hatası UI'yı bozmasın.
  }
}

let countCache: { key: string; at: number; counts: VisitCounts } | null = null;
let countFlight: { key: string; promise: Promise<VisitCounts> } | null = null;

function rangeKey(starts: VisitRangeStarts): string {
  return `${starts.day}|${starts.week}|${starts.month}|${starts.year}`;
}

async function fetchCommunityCounts(starts: VisitRangeStarts): Promise<VisitCounts> {
  const key = rangeKey(starts);
  const cached = countCache;
  if (cached && cached.key === key && Date.now() - cached.at < COUNT_CACHE_TTL_MS) {
    return cached.counts;
  }
  if (countFlight && countFlight.key === key) return countFlight.promise;

  const promise = (async () => {
    const entries = await Promise.all(
      VISIT_PERIODS.map(async (period): Promise<[typeof period, number]> => {
        const start = period === 'total' ? null : starts[period];
        const base = collection(db, 'siteVisits');
        const ref = start === null ? base : query(base, where('at', '>=', Timestamp.fromMillis(start)));
        const snapshot = await getCountFromServer(ref);
        return [period, snapshot.data().count];
      }),
    );

    const counts: VisitCounts = { ...EMPTY_COUNTS };
    for (const [period, count] of entries) counts[period] = count;
    countCache = { key, at: Date.now(), counts };
    return counts;
  })();

  const flight = { key, promise };
  countFlight = flight;
  try {
    return await promise;
  } finally {
    if (countFlight === flight) countFlight = null;
  }
}

/**
 * Topluluk ziyaret sayıları. Firestore okunamıyorsa aynı cihazın yerel gün
 * kayıtlarına düşer ve `source: 'device'` döner; sayılar karıştırılmaz.
 */
export function useSiteVisits(): SiteVisitState {
  const [state, setState] = useState<SiteVisitState>({ counts: EMPTY_COUNTS, source: 'community', loading: true });

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const load = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;

      const now = new Date();
      const dayKey = getVisitDayKey(now);
      const starts = getVisitRangeStarts(now);
      const { isNew } = markVisitDay(now);
      if (isNew) void recordDailyVisit(dayKey);

      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offline) {
        if (!cancelled) {
          setState({ counts: countDeviceVisits(readVisitDays(), starts, now), source: 'device', loading: false });
        }
        inFlight = false;
        return;
      }

      try {
        const counts = await fetchCommunityCounts(starts);
        if (!cancelled) setState({ counts, source: 'community', loading: false });
      } catch {
        if (!cancelled) {
          setState({ counts: countDeviceVisits(readVisitDays(), starts, now), source: 'device', loading: false });
        }
      } finally {
        inFlight = false;
      }
    };

    void load();
    const interval = window.setInterval(() => void load(), REFRESH_MS);
    const onFocus = () => void load();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void load();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return state;
}

export default useSiteVisits;
