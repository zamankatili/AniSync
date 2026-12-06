/**
 * Seri dondurma — saf karar mantığı (03 §5.7.1; Kalıcılık Faz 1 çekirdeği).
 *
 * Kurallar:
 *  - Her takvim ayında 1 yeni hak doğar; kullanılmayan hak birikir, stok
 *    `FREEZE_MAX_STOCK` (2) ile sınırlıdır (03 kabul kriteri: tavan 2).
 *  - Hak yalnız **kaçırılan gün**ü köprüler: otomatik köprü `gap == 2`
 *    (dün oynanmamış) durumunda tek kaçırılan günü kapsar. Kayıp/yenilgi
 *    dondurma ile kurtarılmaz; 2+ kaçırılan gün otomatik köprülenmez.
 *  - Tüketim kaçırılan gün anahtarıyla `usedLog`'a yazılır; aynı gün iki
 *    kez sayılmaz (idempotent — quiz yükleme + bitiş hesapları üst üste
 *    binsede ikinci çağrı "zaten köprülenmiş" döner, hak yeniden düşmez).
 *  - Manuel kullanım (`consumeFreezeForDay`) panelin "bugün dondur" fiili içindir:
 *    çağran tek kaçırılan gün anahtarını verir; mantık burada saklıdır.
 *
 * Durumun *saklanması* burada değildir — `useXpStore` aktif kapsam altında
 * tutar (bkz. söz. raporu); bu modül yalnız hesaplar ve doğrulukla budar.
 */

import {
  addDaysToDayKey,
  diffDayKeys,
  isValidDayKey,
  monthKeyOfDayKey,
} from './dayKey';

export const FREEZE_GRANT_PER_MONTH = 1;
export const FREEZE_MAX_STOCK = 2;
/** `usedLog` için makul üst sınır; eski tüketimler gizliden kırpılır. */
const USED_LOG_LIMIT = 400;

export interface StreakFreezeState {
  /** Kullanılabilir hak adedi (0..FREEZE_MAX_STOCK). */
  stock: number;
  /** Stokun son yenilendiği ay (YYYY-MM); ilk kullanımda null. */
  monthKey: string | null;
  /** Hakkın tüketildiği kaçırılan gün anahtarları (YYYY-MM-DD). */
  usedLog: string[];
}

export const EMPTY_STREAK_FREEZE_STATE: StreakFreezeState = {
  stock: 0,
  monthKey: null,
  usedLog: [],
};

const MONTH_KEY_RE = /^\d{4}-\d{2}$/;
const isMonthKey = (value: unknown): value is string =>
  typeof value === 'string' && MONTH_KEY_RE.test(value);

/** Bozuk/yarım durumu güvenli hâle getirir (stok kırpılır, log tekilleştirilir). */
export function sanitizeStreakFreezeState(raw: unknown): StreakFreezeState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_STREAK_FREEZE_STATE, usedLog: [] };
  const source = raw as Partial<StreakFreezeState>;
  const stockRaw = Number(source.stock);
  const stock = Number.isFinite(stockRaw)
    ? Math.min(FREEZE_MAX_STOCK, Math.max(0, Math.floor(stockRaw)))
    : 0;
  const seen = new Set<string>();
  const usedLog: string[] = [];
  if (Array.isArray(source.usedLog)) {
    for (const entry of source.usedLog) {
      if (isValidDayKey(entry) && !seen.has(entry)) {
        seen.add(entry);
        usedLog.push(entry);
      }
    }
  }
  usedLog.sort();
  return {
    stock,
    monthKey: isMonthKey(source.monthKey) ? source.monthKey : null,
    usedLog: usedLog.slice(-USED_LOG_LIMIT),
  };
}

function monthsBetween(fromMonth: string, toMonth: string): number {
  const [fy, fm] = fromMonth.split('-').map(Number);
  const [ty, tm] = toMonth.split('-').map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

/**
 * Ay yenilemesi: `todayKey` ayı, saklı aydan yeniyse geçen ay başına 1 hak
 * ekler (birikim tavanı 2). İlk görülen ayda 1 hak doğar. Aynı ay / saat
 * geri ise durum aynen döner (idempotent).
 */
export function ensureMonthlyFreezeGrant(
  state: StreakFreezeState,
  todayKey: string,
): StreakFreezeState {
  const clean = sanitizeStreakFreezeState(state);
  if (!isValidDayKey(todayKey)) return clean;
  const month = monthKeyOfDayKey(todayKey);
  if (clean.monthKey === month) return clean;
  if (clean.monthKey && month < clean.monthKey) return clean; // saat geri — hak üretme
  const elapsed = clean.monthKey ? monthsBetween(clean.monthKey, month) : 1;
  if (elapsed <= 0) return clean;
  return {
    ...clean,
    stock: Math.min(FREEZE_MAX_STOCK, clean.stock + elapsed * FREEZE_GRANT_PER_MONTH),
    monthKey: month,
  };
}

/** Yenileme sonrası kullanılabilir hak adedi. */
export function availableFreezeCount(state: StreakFreezeState, todayKey: string): number {
  return ensureMonthlyFreezeGrant(state, todayKey).stock;
}

export interface FreezeConsumeResult {
  state: StreakFreezeState;
  /** Bu çağrıda hak gerçekten tüketildi mi. */
  consumed: boolean;
  /** Gün daha önce tüketilmiş mi (tekrar çağrıda hak düşmez). */
  alreadyConsumed: boolean;
  /** Çağrı sonrası kalan hak. */
  remaining: number;
}

/**
 * Tek kaçırılan gün için hak tüketir (manuel kullanım API'sinin çekirdeği).
 * Kaçırılan gün bugünden önce olmak zorunda; bugün/gelecek dondurulamaz.
 */
export function consumeFreezeForDay(
  state: StreakFreezeState,
  missedDayKey: string,
  todayKey: string,
): FreezeConsumeResult {
  const granted = ensureMonthlyFreezeGrant(state, todayKey);
  if (!isValidDayKey(missedDayKey) || !isValidDayKey(todayKey)) {
    return { state: granted, consumed: false, alreadyConsumed: false, remaining: granted.stock };
  }
  if (diffDayKeys(missedDayKey, todayKey) < 1) {
    return { state: granted, consumed: false, alreadyConsumed: false, remaining: granted.stock };
  }
  if (granted.usedLog.includes(missedDayKey)) {
    return { state: granted, consumed: false, alreadyConsumed: true, remaining: granted.stock };
  }
  if (granted.stock <= 0) {
    return { state: granted, consumed: false, alreadyConsumed: false, remaining: 0 };
  }
  const next: StreakFreezeState = {
    ...granted,
    stock: granted.stock - 1,
    usedLog: [...granted.usedLog, missedDayKey].sort().slice(-USED_LOG_LIMIT),
  };
  return { state: next, consumed: true, alreadyConsumed: false, remaining: next.stock };
}

export interface FreezeBridgeResult {
  state: StreakFreezeState;
  /** Seri, kaçırılan gün köprülenerek korunuyor mu. */
  bridged: boolean;
  /** Köprü daha önceki bir çağrıda yapılmıştı (hak yeniden düşmedi). */
  alreadyBridged: boolean;
  /** Son aktif günden bugüne fark (gün); bilinemezse NaN. */
  gapDays: number;
  /** Köprülenen kaçırılan gün (gap == 2 ise dünün anahtarı). */
  missedDayKey: string | null;
  /** Çağrı sonrası kalan hak. */
  remaining: number;
}

/**
 * Otomatik uygulama noktası: son aktif gün ile bugün arasında tek kaçırılan
 * gün (`gap == 2`) varsa ve hak varsa tüketip seriyi köprüler. Diğer tüm
 * boşluklarda seri çağrana aittir (gap 1: seri zaten canlı; gap > 2: köprü
 * yok, çağıran seriyi başlatır). Ay yenilemesi her durumda uygulanır.
 */
export function bridgeStreakGapWithFreeze(
  state: StreakFreezeState,
  lastActiveDayKey: string | null,
  todayKey: string,
): FreezeBridgeResult {
  const granted = ensureMonthlyFreezeGrant(state, todayKey);
  const base = (): FreezeBridgeResult => ({
    state: granted,
    bridged: false,
    alreadyBridged: false,
    gapDays: lastActiveDayKey && isValidDayKey(lastActiveDayKey) && isValidDayKey(todayKey)
      ? diffDayKeys(lastActiveDayKey, todayKey)
      : Number.NaN,
    missedDayKey: null,
    remaining: granted.stock,
  });

  if (!lastActiveDayKey || !isValidDayKey(lastActiveDayKey) || !isValidDayKey(todayKey)) {
    return base();
  }
  const gapDays = diffDayKeys(lastActiveDayKey, todayKey);
  if (gapDays !== 2) return { ...base(), gapDays };

  const missedDayKey = addDaysToDayKey(todayKey, -1);
  const result = consumeFreezeForDay(granted, missedDayKey, todayKey);
  return {
    state: result.state,
    bridged: result.consumed || result.alreadyConsumed,
    alreadyBridged: result.alreadyConsumed,
    gapDays,
    missedDayKey,
    remaining: result.remaining,
  };
}

/**
 * Misafir → hesap birleştirmesi: tüketim logları birleşir (aynı gün iki kez
 * sayılmaz), stok şişirilmez — iki kapsamın da hakkı aynı takvimden doğduğu
 * için büyük olan korunur (tavan 2 ile kırpılır); ay anahtarı ileri olan kazanır.
 */
export function mergeStreakFreezeStates(
  account: StreakFreezeState,
  guest: StreakFreezeState,
): StreakFreezeState {
  const a = sanitizeStreakFreezeState(account);
  const b = sanitizeStreakFreezeState(guest);
  const usedLog = [...new Set([...a.usedLog, ...b.usedLog])].sort().slice(-USED_LOG_LIMIT);
  const monthKey =
    a.monthKey && b.monthKey ? (a.monthKey > b.monthKey ? a.monthKey : b.monthKey)
    : (a.monthKey ?? b.monthKey);
  return {
    stock: Math.min(FREEZE_MAX_STOCK, Math.max(a.stock, b.stock)),
    monthKey,
    usedLog,
  };
}
