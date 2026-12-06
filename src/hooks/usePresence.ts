import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getCountFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  filterOnlineMembers,
  formatLocalDayKey,
  getLocalDayStart,
  getPresenceBucket,
  mapPresencePublicDoc,
  PRESENCE_HEARTBEAT_MS,
  PRESENCE_QUERY_LIMIT,
  PRESENCE_WINDOW_MS,
  type OnlineMember,
} from '../lib/presence';

/**
 * Giriş yapmış kullanıcının kalp atışını tazeler: tam `lastSeen` özel
 * `users/{uid}` dokümanına, kaba aktivite kovası/gün anahtarı halka açık
 * `usersPublic/{uid}` aynasına yazılır (G-01).
 * Yalnızca sekme görünürken ve çevrimiçiyken yazar; misafirler hiç yazmaz.
 */
export function usePresenceHeartbeat(uid: string | null | undefined): void {
  useEffect(() => {
    if (!uid) return;

    let cancelled = false;
    let lastWriteAt = 0;

    const write = (force: boolean) => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (auth.currentUser?.uid !== uid) return;

      const now = Date.now();
      if (!force && now - lastWriteAt < PRESENCE_HEARTBEAT_MS / 2) return;
      lastWriteAt = now;

      const batch = writeBatch(db);
      batch.set(doc(db, `users/${uid}`), { lastSeen: serverTimestamp() }, { merge: true });
      batch.set(
        doc(db, `usersPublic/${uid}`),
        { activeBucket: getPresenceBucket(now), activeDay: formatLocalDayKey() },
        { merge: true },
      );
      void batch.commit().catch(() => {
        // Presence is best-effort: offline, ban or rules failures must not break the UI.
      });
    };

    write(true);
    const interval = window.setInterval(() => write(false), PRESENCE_HEARTBEAT_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') write(true);
    };
    const onOnline = () => write(true);

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [uid]);
}

/**
 * Son 5 dakikada görülen üyeleri canlı dinler. Zamanlayıcı, yeni snapshot
 * gelmese bile bayat kayıtları listeden düşürür.
 */
export function useOnlineMembers(): {
  members: OnlineMember[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
} {
  const [rawMembers, setRawMembers] = useState<OnlineMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Son 5 dk içindeki kova(lar): pencere kenarındaki üye bir önceki
    // kovada da olabilir; kesin eleme mapPresencePublicDoc'ta yapılır.
    const cutoffBucket = getPresenceBucket(Date.now() - PRESENCE_WINDOW_MS);
    const onlineQuery = query(
      collection(db, 'usersPublic'),
      where('activeBucket', '>=', cutoffBucket),
      orderBy('activeBucket', 'desc'),
      limit(PRESENCE_QUERY_LIMIT),
    );

    const unsubscribe = onSnapshot(
      onlineQuery,
      (snapshot) => {
        if (cancelled) return;
        const stamp = Date.now();
        const next: OnlineMember[] = [];
        snapshot.forEach((snapshotDoc) => {
          const member = mapPresencePublicDoc(snapshotDoc.id, snapshotDoc.data(), stamp);
          if (member) next.push(member);
        });
        setRawMembers(next);
        setNow(stamp);
        setLoading(false);
        setError(null);
      },
      (listenerError) => {
        if (cancelled) return;
        console.warn('Online members listener failed:', listenerError);
        setLoading(false);
        setError(listenerError instanceof Error ? listenerError.message : 'presence-unavailable');
      },
    );

    const tick = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      cancelled = true;
      unsubscribe();
      window.clearInterval(tick);
    };
  }, [retryNonce]);

  const members = useMemo(() => filterOnlineMembers(rawMembers, now), [rawMembers, now]);
  const refresh = () => {
    setLoading(true);
    setRetryNonce((n) => n + 1);
  };
  return { members, loading, error, refresh };
}

/** Aynı sayfada birden çok kart aynı sayacı isterse tek sorgu paylaşılır. */
const ACTIVE_TODAY_TTL_MS = 30_000;
let activeTodayCache: { dayStart: number; at: number; count: number } | null = null;
let activeTodayInFlight: { dayStart: number; promise: Promise<number> } | null = null;

async function fetchActiveTodayCount(dayStart: number): Promise<number> {
  const cached = activeTodayCache;
  if (cached && cached.dayStart === dayStart && Date.now() - cached.at < ACTIVE_TODAY_TTL_MS) {
    return cached.count;
  }
  if (activeTodayInFlight && activeTodayInFlight.dayStart === dayStart) {
    return activeTodayInFlight.promise;
  }

  const promise = (async () => {
    const snapshot = await getCountFromServer(
      query(collection(db, 'usersPublic'), where('activeDay', '==', formatLocalDayKey(new Date(dayStart)))),
    );
    const count = snapshot.data().count;
    activeTodayCache = { dayStart, at: Date.now(), count };
    return count;
  })();

  const flight = { dayStart, promise };
  activeTodayInFlight = flight;
  try {
    return await promise;
  } finally {
    if (activeTodayInFlight === flight) activeTodayInFlight = null;
  }
}

/**
 * Bugün (izleyicinin yerel gününde) en az bir kez görülen girişli üyelerin
 * sayısı. Aggregation sorgusu kullanır; üye dokümanlarını indirmez.
 */
export function useActiveTodayCount(): {
  count: number;
  loading: boolean;
  error: string | null;
} {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const load = async () => {
      if (cancelled || inFlight) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!cancelled) {
          // Çevrimdışıyken 0 göstermek yanıltıcı olur; elimizde önbellek yoksa gizle.
          if (activeTodayCache) setCount(activeTodayCache.count);
          else setError('presence-offline');
          setLoading(false);
        }
        return;
      }

      inFlight = true;
      try {
        const nextCount = await fetchActiveTodayCount(getLocalDayStart());
        if (!cancelled) {
          setCount(nextCount);
          setError(null);
        }
      } catch (listenerError) {
        if (!cancelled) {
          console.warn('Active-today count failed:', listenerError);
          setError(listenerError instanceof Error ? listenerError.message : 'presence-unavailable');
        }
      } finally {
        if (!cancelled) setLoading(false);
        inFlight = false;
      }
    };

    void load();
    const interval = window.setInterval(() => void load(), 60_000);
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

  return { count, loading, error };
}
