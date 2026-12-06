import { describe, expect, it } from 'vitest';
import {
  EMPTY_STREAK_FREEZE_STATE,
  FREEZE_MAX_STOCK,
  availableFreezeCount,
  bridgeStreakGapWithFreeze,
  ensureMonthlyFreezeGrant,
  mergeStreakFreezeStates,
  sanitizeStreakFreezeState,
  consumeFreezeForDay,
  type StreakFreezeState,
} from './streakFreeze';

describe('ensureMonthlyFreezeGrant — hak doğumu ve ay yenilemesi', () => {
  it('ilk ayda 1 hak doğurur', () => {
    const next = ensureMonthlyFreezeGrant(EMPTY_STREAK_FREEZE_STATE, '2026-06-10');
    expect(next.stock).toBe(1);
    expect(next.monthKey).toBe('2026-06');
  });

  it('aynı ayda tekrar çağrı idempotent: hak yeniden doğmaz', () => {
    const first = ensureMonthlyFreezeGrant(EMPTY_STREAK_FREEZE_STATE, '2026-06-10');
    expect(ensureMonthlyFreezeGrant(first, '2026-06-28').stock).toBe(1);
  });

  it('yeni ayda hak yenilenir ve birikir; tavan 2', () => {
    let state = ensureMonthlyFreezeGrant(EMPTY_STREAK_FREEZE_STATE, '2026-06-15');
    state = ensureMonthlyFreezeGrant(state, '2026-07-01');
    expect(state.stock).toBe(2);
    // Kullanılmayan hak sessizce şişmez: stok 2'de durur, ay anahtarı ilerler.
    state = ensureMonthlyFreezeGrant(state, '2026-09-01');
    expect(state.stock).toBe(FREEZE_MAX_STOCK);
    expect(state.monthKey).toBe('2026-09');
  });

  it('yıl sınırında ay farkı doğru: Aralık -> Ocak 1 hak', () => {
    const state = ensureMonthlyFreezeGrant(
      { stock: 0, monthKey: '2026-12', usedLog: [] },
      '2027-01-05',
    );
    expect(state.stock).toBe(1);
    expect(state.monthKey).toBe('2027-01');
  });

  it('saat geri ise hak üretilmez', () => {
    const state = ensureMonthlyFreezeGrant(
      { stock: 1, monthKey: '2026-06', usedLog: [] },
      '2026-05-20',
    );
    expect(state.stock).toBe(1);
    expect(state.monthKey).toBe('2026-06');
  });
});

describe('consumeFreezeForDay — manuel kullanım ve hak tükenmesi', () => {
  const granted: StreakFreezeState = { stock: 1, monthKey: '2026-06', usedLog: [] };

  it('kaçırılan gün için hak tüketir ve loga yazar', () => {
    const result = consumeFreezeForDay(granted, '2026-06-14', '2026-06-15');
    expect(result.consumed).toBe(true);
    expect(result.remaining).toBe(0);
    expect(result.state.usedLog).toEqual(['2026-06-14']);
  });

  it('aynı gün ikinci kez tüketilmez (idempotent)', () => {
    const first = consumeFreezeForDay(granted, '2026-06-14', '2026-06-15');
    const second = consumeFreezeForDay(first.state, '2026-06-14', '2026-06-15');
    expect(second.consumed).toBe(false);
    expect(second.alreadyConsumed).toBe(true);
    expect(second.state.stock).toBe(0);
  });

  it('hak bittiğinde tüketmez', () => {
    const empty: StreakFreezeState = { stock: 0, monthKey: '2026-06', usedLog: [] };
    const result = consumeFreezeForDay(empty, '2026-06-14', '2026-06-15');
    expect(result.consumed).toBe(false);
    expect(result.remaining).toBe(0);
    expect(result.state.usedLog).toEqual([]);
  });

  it('bugün/gelecek gün dondurulamaz', () => {
    expect(consumeFreezeForDay(granted, '2026-06-15', '2026-06-15').consumed).toBe(false);
    expect(consumeFreezeForDay(granted, '2026-06-16', '2026-06-15').consumed).toBe(false);
  });

  it('yeni ayda hak yenilendiğinde tekrar tüketilebilir', () => {
    const spent = consumeFreezeForDay(granted, '2026-06-14', '2026-06-15').state;
    const july = consumeFreezeForDay(spent, '2026-07-01', '2026-07-02');
    expect(july.consumed).toBe(true);
    expect(july.state.stock).toBe(0);
    expect(availableFreezeCount(july.state, '2026-07-02')).toBe(0);
    expect(availableFreezeCount(july.state, '2026-08-01')).toBe(1);
  });
});

describe('bridgeStreakGapWithFreeze — otomatik köprü', () => {
  const withRight: StreakFreezeState = { stock: 1, monthKey: '2026-06', usedLog: [] };

  it('tek kaçırılan gün (gap 2) seriyi hakla köprüler', () => {
    const result = bridgeStreakGapWithFreeze(withRight, '2026-06-13', '2026-06-15');
    expect(result.bridged).toBe(true);
    expect(result.gapDays).toBe(2);
    expect(result.missedDayKey).toBe('2026-06-14');
    expect(result.remaining).toBe(0);
    expect(result.state.usedLog).toEqual(['2026-06-14']);
  });

  it('dondurulan gün seriyi bozmaz: aynı köprü ikinci çağrıda hak yeniden düşmez', () => {
    const first = bridgeStreakGapWithFreeze(withRight, '2026-06-13', '2026-06-15');
    const second = bridgeStreakGapWithFreeze(first.state, '2026-06-13', '2026-06-15');
    expect(second.bridged).toBe(true);
    expect(second.alreadyBridged).toBe(true);
    expect(second.state.stock).toBe(0);
    expect(second.state.usedLog).toHaveLength(1);
  });

  it('hak yoksa gap 2 köprülenmez', () => {
    const empty: StreakFreezeState = { stock: 0, monthKey: '2026-06', usedLog: [] };
    const result = bridgeStreakGapWithFreeze(empty, '2026-06-13', '2026-06-15');
    expect(result.bridged).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it('gap 1 köprüye gerek duymaz ve hak tüketmez', () => {
    const result = bridgeStreakGapWithFreeze(withRight, '2026-06-14', '2026-06-15');
    expect(result.bridged).toBe(false);
    expect(result.gapDays).toBe(1);
    expect(result.state.stock).toBe(1);
  });

  it('2+ kaçırılan gün otomatik köprülenmez', () => {
    const result = bridgeStreakGapWithFreeze(withRight, '2026-06-12', '2026-06-15');
    expect(result.bridged).toBe(false);
    expect(result.gapDays).toBe(3);
    expect(result.state.stock).toBe(1);
  });

  it('son aktif gün yoksa köprü yok ama ay hakkı yine de doğar', () => {
    const result = bridgeStreakGapWithFreeze(EMPTY_STREAK_FREEZE_STATE, null, '2026-06-15');
    expect(result.bridged).toBe(false);
    expect(result.gapDays).toBeNaN();
    expect(result.state.stock).toBe(1);
  });

  it('yenilgi köprülenmez: köprü yalnız aradaki günü kapatır (çağıranın kararı)', () => {
    // bridge, "dün oynanmadı"yı söyler; kaybettiği günün serisini 0'lamak
    // çağıranın (quiz) mevcut davranışıdır — freeze kayba uygulanmaz.
    const bridged = bridgeStreakGapWithFreeze(withRight, '2026-06-13', '2026-06-15');
    expect(bridged.bridged).toBe(true);
    expect(bridged.state.usedLog).toEqual(['2026-06-14']);
  });
});

describe('sanitize + merge', () => {
  it('bozuk durumu güvenli hâle getirir: stok kırpılır, log tekilleştirilir', () => {
    const clean = sanitizeStreakFreezeState({
      stock: 99,
      monthKey: 'bozuk',
      usedLog: ['2026-06-14', '2026-06-14', 'x', '2026-06-13'],
    });
    expect(clean.stock).toBe(FREEZE_MAX_STOCK);
    expect(clean.monthKey).toBeNull();
    expect(clean.usedLog).toEqual(['2026-06-13', '2026-06-14']);
    expect(sanitizeStreakFreezeState(null)).toEqual(EMPTY_STREAK_FREEZE_STATE);
  });

  it('merge: tüketimler birleşir, stok şişmez', () => {
    const account: StreakFreezeState = { stock: 1, monthKey: '2026-06', usedLog: ['2026-06-10'] };
    const guest: StreakFreezeState = { stock: 1, monthKey: '2026-06', usedLog: ['2026-06-09'] };
    const merged = mergeStreakFreezeStates(account, guest);
    expect(merged.usedLog).toEqual(['2026-06-09', '2026-06-10']);
    expect(merged.stock).toBe(1);
  });
});
