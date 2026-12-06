/**
 * Site ziyaret sayacı için yerel gün/takvim yardımcıları.
 *
 * Gizlilik kuralları:
 *  - Firestore'a `at` (serverTimestamp) ve isteğe bağlı kaba ülke/bölge
 *    kodu yazılır; uid, IP, UA yok (kodlar /api/geo kenar başlıklarından).
 *  - Cihaz, kendi yerel gününde yalnızca bir kayıt gönderir; tekrar ziyaret
 *    localStorage'daki gün anahtarıyla engellenir.
 *  - Firestore okunamazsa aynı yerel gün kayıtlarından "bu cihaz" sayımı
 *    yapılır; topluluk sayısıymış gibi gösterilmez.
 */

export const SITE_VISIT_STORAGE_KEY = 'anisync_site_visits_v1';
const VISIT_HISTORY_LIMIT = 5000;
const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type VisitPeriod = 'day' | 'week' | 'month' | 'year' | 'total';
export const VISIT_PERIODS: readonly VisitPeriod[] = ['day', 'week', 'month', 'year', 'total'];

export interface VisitRangeStarts {
  day: number;
  /** Pazartesi 00:00 (izleyicinin yerel saati). */
  week: number;
  month: number;
  year: number;
}

export interface VisitCounts {
  day: number | null;
  week: number | null;
  month: number | null;
  year: number | null;
  total: number | null;
}

type VisitStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** İzleyicinin yerel takvimine göre YYYY-MM-DD. */
export function getVisitDayKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Gün/hafta/ay/yıl başlangıçları (epoch ms) — izleyicinin yerel saat diliminde. */
export function getVisitRangeStarts(now: Date = new Date()): VisitRangeStarts {
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const weekdayIndex = (dayStart.getDay() + 6) % 7; // Pazartesi = 0
  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - weekdayIndex);

  return {
    day: dayStart.getTime(),
    week: weekStart.getTime(),
    month: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
    year: new Date(now.getFullYear(), 0, 1).getTime(),
  };
}

export function readVisitDays(storage: VisitStorage = localStorage): string[] {
  try {
    const raw = storage.getItem(SITE_VISIT_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const days = parsed.filter(
      (value): value is string => typeof value === 'string' && DAY_KEY_PATTERN.test(value),
    );
    return Array.from(new Set(days)).sort().slice(-VISIT_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export interface MarkVisitResult {
  dayKey: string;
  days: string[];
  /** Bu cihazın o gün ilk ziyaretiyse true. */
  isNew: boolean;
}

/** Yerel günü kaydeder (en fazla bir kez) ve gün geçmişini döner. */
export function markVisitDay(now: Date = new Date(), storage: VisitStorage = localStorage): MarkVisitResult {
  const dayKey = getVisitDayKey(now);
  const days = readVisitDays(storage);
  if (days.includes(dayKey)) return { dayKey, days, isNew: false };

  const next = [...days, dayKey].sort().slice(-VISIT_HISTORY_LIMIT);
  try {
    storage.setItem(SITE_VISIT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* Depolama kapalıysa yine de bu oturumda bir kez yazılır. */
  }
  return { dayKey, days: next, isNew: true };
}

/** Yalnızca bu cihazın yerel gün kayıtlarından dönem sayıları üretir. */
export function countDeviceVisits(
  days: string[],
  starts: VisitRangeStarts,
  now: Date = new Date(),
): VisitCounts {
  const dayKey = getVisitDayKey(now);
  const weekKey = getVisitDayKey(new Date(starts.week));
  const monthKey = getVisitDayKey(new Date(starts.month));
  const yearKey = getVisitDayKey(new Date(starts.year));

  return {
    day: days.filter((key) => key >= dayKey).length,
    week: days.filter((key) => key >= weekKey).length,
    month: days.filter((key) => key >= monthKey).length,
    year: days.filter((key) => key >= yearKey).length,
    total: days.length,
  };
}
