import { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  getCountFromServer,
  getDocs,
  limit,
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

import {
  normalizeCountryCode,
  normalizeRegionCode,
  summarizeVisitCountries,
  type CountryCount,
  type VisitGeo,
} from '../lib/visitGeo';

export type SiteVisitSource = 'community' | 'device';

interface SiteVisitState {
  counts: VisitCounts;
  source: SiteVisitSource;
  loading: boolean;
}

const EMPTY_COUNTS: VisitCounts = { day: null, week: null, month: null, year: null, total: null };
const COUNT_CACHE_TTL_MS = 30_000;
const REFRESH_MS = 5 * 60_000;

/**
 * G-09: `siteVisits` okuması kurallarda admin'e kapatıldı (bireysel
 * zaman+bölge kayıtları herkese açık listelenemez). Topluluk sayacı bu
 * nedenle kullanıcıya gösterilmez; istemci her zaman bu cihazın yerel
 * kayıtlarını gösterir ve kaynağı "bu cihaz" olarak etiketler. Kayıt yazımı
 * ileride sunucu tarafı toplulaştırma (Admin SDK) için devam eder.
 */
const COMMUNITY_VISITS_ENABLED = false;

/** Aynı gün birden fazla kart/StrictMode olsa da tek yazım denemesi yapılır. */
let attemptedVisitDay: string | null = null;

/**
 * Kaba coğrafyayı `/api/geo` uç noktasından alır (IP yanıta girmez).
 * Uç nokta yoksa/başarısızsa null'lar döner; kayıt yalnız zaman damgasıyla yazılır.
 */
async function fetchVisitGeo(): Promise<VisitGeo> {
  try {
    const response = await fetch('/api/geo', { credentials: 'omit' });
    if (!response.ok) return { country: null, region: null };
    const data = (await response.json()) as Partial<VisitGeo>;
    const country = normalizeCountryCode(data?.country);
    return {
      country,
      region: country ? normalizeRegionCode(data?.region) : null,
    };
  } catch {
    return { country: null, region: null };
  }
}

async function recordDailyVisit(dayKey: string): Promise<void> {
  if (attemptedVisitDay === dayKey) return;
  attemptedVisitDay = dayKey;
  try {
    const geo = await fetchVisitGeo();
    const payload: Record<string, unknown> = { at: serverTimestamp() };
    if (geo.country) payload.country = geo.country;
    if (geo.country && geo.region) payload.region = geo.region;
    await addDoc(collection(db, 'siteVisits'), payload);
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
      if (offline || !COMMUNITY_VISITS_ENABLED) {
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

const COUNTRY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
const COUNTRY_DOC_LIMIT = 2000;

export interface VisitCountriesState {
  /** Ülkeye göre ziyaret sayıları; bilinmeyenler sonda (code: null). */
  countries: CountryCount[];
  /** Pencerede incelenen toplam kayıt (bilinmeyenler dahil). */
  total: number;
  loading: boolean;
}

/**
 * Son 90 günün ziyaret kayıtlarından ülke dağılımı. Tek seferlik
 * sınırlı okuma yapar; sayaçların agregasyon sorgularından ayrıdır.
 * Okuma başarısızsa boş liste döner (bölüm gizlenir).
 */
export function useVisitCountries(enabled = true): VisitCountriesState {
  const [state, setState] = useState<VisitCountriesState>({
    countries: [],
    total: 0,
    loading: enabled && COMMUNITY_VISITS_ENABLED,
  });

  useEffect(() => {
    if (!enabled || !COMMUNITY_VISITS_ENABLED) return;
    let cancelled = false;
    void (async () => {
      try {
        const since = Timestamp.fromMillis(Date.now() - COUNTRY_WINDOW_MS);
        const snap = await getDocs(
          query(collection(db, 'siteVisits'), where('at', '>=', since), limit(COUNTRY_DOC_LIMIT))
        );
        if (cancelled) return;
        const rows = snap.docs.map((docSnap) => ({
          country: (docSnap.data() as { country?: unknown }).country,
        }));
        setState({ countries: summarizeVisitCountries(rows), total: rows.length, loading: false });
      } catch {
        if (!cancelled) setState({ countries: [], total: 0, loading: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return state;
}

export default useSiteVisits;
