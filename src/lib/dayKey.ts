/**
 * Tek yerel gün kaynağı (Kalıcılık Faz 1, 03 §3.2/D3'ün görev sözleşmesindeki
 * yerel-gün uyarlaması).
 *
 * Tüm günlük/serisel hesaplar buraya dayanır: `getLocalDayKey` cihazın yerel
 * takvimine göre YYYY-MM-DD üretir. UTC (`toISOString`) tabanlı anahtarlar
 * gece yarısı sınırında yerel günden ayrıştığı için kullanılmaz.
 *
 * Anahtar aritmetiği (`addDaysToDayKey`/`diffDayKeys`) anahtarın kendisinden
 * (öğlen UTC) hesaplanır; takvim ay/yıl sınırlarında ve artık günde doğrudur.
 */

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDayKey(value: unknown): value is string {
  if (typeof value !== 'string' || !DAY_KEY_RE.test(value)) return false;
  const parsed = Date.parse(`${value}T12:00:00Z`);
  if (Number.isNaN(parsed)) return false;
  // 2026-02-31 gibi taşmış tarihleri reddet: geri yazılan anahtar aynı olmalı.
  return new Date(parsed).toISOString().slice(0, 10) === value;
}

function assertValidDayKey(value: string): void {
  if (!isValidDayKey(value)) {
    throw new RangeError(`Invalid day key (expected YYYY-MM-DD): ${value}`);
  }
}

/** Verilen anın yerel takvim günü (YYYY-MM-DD). Varsayılan: şimdi. */
export function getLocalDayKey(date: Date = new Date()): string {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new RangeError('Invalid date for local day key');
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** YYYY-MM ay anahtarı (dondurma hakkı yenilemesi içindir). */
export function monthKeyOfDayKey(dayKey: string): string {
  assertValidDayKey(dayKey);
  return dayKey.slice(0, 7);
}

function dayKeyToUtcNoonMs(dayKey: string): number {
  assertValidDayKey(dayKey);
  return Date.parse(`${dayKey}T12:00:00Z`);
}

/** b − a (gün). Geçersiz anahtarlardan biri NaN döner (çağıran karar verir). */
export function diffDayKeys(a: string, b: string): number {
  if (!isValidDayKey(a) || !isValidDayKey(b)) return Number.NaN;
  return Math.round((dayKeyToUtcNoonMs(b) - dayKeyToUtcNoonMs(a)) / (24 * 60 * 60 * 1000));
}

/** Gün anahtarına gün ekler/çıkarır; ay/yıl/artık sınırları takvimden gelir. */
export function addDaysToDayKey(dayKey: string, days: number): string {
  const base = dayKeyToUtcNoonMs(dayKey);
  if (!Number.isFinite(days)) throw new RangeError(`Invalid day offset: ${days}`);
  const date = new Date(base + Math.trunc(days) * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

/** Bir önceki günün anahtarı. */
export function previousDayKey(dayKey: string): string {
  return addDaysToDayKey(dayKey, -1);
}
