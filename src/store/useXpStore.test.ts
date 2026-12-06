import { beforeEach, describe, expect, it } from 'vitest';
import { getLocalDayKey } from '../lib/dayKey';
import { selectActiveFreeze, selectActiveSnapshot, useXpStore } from './useXpStore';

const resetStore = () => {
  useXpStore.setState({ scopes: {}, freezes: {}, activeScope: 'guest' });
};

describe('creditXp — önceden kazanılmış alacaklar için tek defter yazısı', () => {
  beforeEach(resetStore);

  it('tutar ana deftere yazılır ve aynı anahtar ikinci kez ödemez', () => {
    const first = useXpStore.getState().creditXp({
      key: 'weekly_challenge_migration:v1',
      amount: 150,
      day: '2026-06-15',
    });
    expect(first.awarded).toBe(150);
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(150);

    const second = useXpStore.getState().creditXp({
      key: 'weekly_challenge_migration:v1',
      amount: 150,
      day: '2026-06-15',
    });
    expect(second.awarded).toBe(0);
    expect(second.status).toBe('duplicate');
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(150);
  });

  it('bozuk tutar/anahtar geçersiz sayılır', () => {
    expect(useXpStore.getState().creditXp({ key: '', amount: 10 }).status).toBe('invalid');
    expect(useXpStore.getState().creditXp({ key: 'k', amount: 0 }).status).toBe('invalid');
    expect(useXpStore.getState().creditXp({ key: 'k', amount: -5 }).status).toBe('invalid');
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(0);
  });

  it('gün verilmezse yerel gün anahtarını kullanır (UTC değil)', () => {
    useXpStore.getState().creditXp({ key: 'k1', amount: 10 });
    const snapshot = selectActiveSnapshot(useXpStore.getState());
    expect(snapshot.entries[0].day).toBe(getLocalDayKey());
  });
});

describe('seri dondurma — store entegrasyonu', () => {
  beforeEach(resetStore);

  it('ensureFreezeGrant ay hakkını doğurur ve tekrarı idempotenttir', () => {
    const first = useXpStore.getState().ensureFreezeGrant('2026-06-10');
    expect(first.stock).toBe(1);
    expect(useXpStore.getState().ensureFreezeGrant('2026-06-20').stock).toBe(1);
    expect(useXpStore.getState().ensureFreezeGrant('2026-07-01').stock).toBe(2);
    expect(selectActiveFreeze(useXpStore.getState()).stock).toBe(2);
  });

  it('useFreeze kaçırılan günü tüketir; aynı gün ikinci kez düşmez', () => {
    useXpStore.getState().ensureFreezeGrant('2026-06-10');
    const used = useXpStore.getState().useFreeze('2026-06-09', '2026-06-10');
    expect(used.consumed).toBe(true);
    expect(used.remaining).toBe(0);

    const again = useXpStore.getState().useFreeze('2026-06-09', '2026-06-10');
    expect(again.consumed).toBe(false);
    expect(again.alreadyConsumed).toBe(true);
  });

  it('bridgeStreakGap tek kaçırılan günü köprüler ve hak düşer', () => {
    useXpStore.getState().ensureFreezeGrant('2026-06-15');
    const result = useXpStore.getState().bridgeStreakGap({
      lastDayKey: '2026-06-13',
      todayKey: '2026-06-15',
    });
    expect(result.bridged).toBe(true);
    expect(result.state.usedLog).toEqual(['2026-06-14']);
    expect(selectActiveFreeze(useXpStore.getState()).stock).toBe(0);
  });

  it('bridgeStreakGap hak yokken köprülemez', () => {
    useXpStore.setState({
      freezes: { guest: { stock: 0, monthKey: '2026-06', usedLog: [] } },
    });
    const result = useXpStore.getState().bridgeStreakGap({
      lastDayKey: '2026-06-13',
      todayKey: '2026-06-15',
    });
    expect(result.bridged).toBe(false);
  });
});
