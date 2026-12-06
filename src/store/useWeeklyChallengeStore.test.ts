import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { WEEKLY_50_CHALLENGE_BANK } from '../data/weeklyChallengeBank';
import { addDaysToDayKey, getLocalDayKey } from '../lib/dayKey';

// Zustand persist + göç bayrağı için bellek içi localStorage taklidi.
function installLocalStorageStub() {
  const map = new Map<string, string>();
  const stub: Storage = {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
  vi.stubGlobal('localStorage', stub);
  return map;
}

type WeeklyModule = typeof import('./useWeeklyChallengeStore');
type XpModule = typeof import('./useXpStore');

let weekly: WeeklyModule;
let xp: XpModule;
let storageMap: Map<string, string>;

beforeAll(async () => {
  storageMap = installLocalStorageStub();
  weekly = await import('./useWeeklyChallengeStore');
  xp = await import('./useXpStore');
  // onRehydrateStorage mikro görevi tamamlansın (açılış göçü).
  await Promise.resolve();
  await Promise.resolve();
});

const resetAll = () => {
  storageMap.clear();
  xp.useXpStore.setState({ scopes: {}, freezes: {}, activeScope: 'guest' });
  weekly.useWeeklyChallengeStore.setState({
    answers: {},
    streakDays: 0,
    lastCompletedDateStr: null,
    totalChallengeXp: 0,
  });
};

describe('geçmiş totalChallengeXp havuzu — tek seferlik göç', () => {
  beforeEach(resetAll);

  it('havuzu ana deftere taşır, havuzu sıfırlar ve bayrağı yazar', () => {
    weekly.useWeeklyChallengeStore.setState({ totalChallengeXp: 150 });

    const result = weekly.migrateLegacyWeeklyXpOnce();

    expect(result.amount).toBe(150);
    expect(result.alreadyMigrated).toBe(false);
    expect(weekly.useWeeklyChallengeStore.getState().totalChallengeXp).toBe(0);
    expect(xp.selectActiveSnapshot(xp.useXpStore.getState()).totalXp).toBe(150);
    expect(storageMap.get(weekly.WEEKLY_XP_MIGRATION_FLAG_KEY)).toContain('"amount":150');
  });

  it('ikinci çağrı ödemez (bayrak tek seferlikliği)', () => {
    weekly.useWeeklyChallengeStore.setState({ totalChallengeXp: 80 });
    weekly.migrateLegacyWeeklyXpOnce();

    const second = weekly.migrateLegacyWeeklyXpOnce();

    expect(second.alreadyMigrated).toBe(true);
    expect(second.amount).toBe(0);
    expect(xp.selectActiveSnapshot(xp.useXpStore.getState()).totalXp).toBe(80);
  });

  it('bayrak silinse bile defter anahtarı çift ödemeyi engeller', () => {
    weekly.useWeeklyChallengeStore.setState({ totalChallengeXp: 80 });
    weekly.migrateLegacyWeeklyXpOnce();

    storageMap.delete(weekly.WEEKLY_XP_MIGRATION_FLAG_KEY);
    weekly.useWeeklyChallengeStore.setState({ totalChallengeXp: 80 });
    const retry = weekly.migrateLegacyWeeklyXpOnce();

    expect(retry.amount).toBe(0);
    expect(weekly.useWeeklyChallengeStore.getState().totalChallengeXp).toBe(0);
    expect(xp.selectActiveSnapshot(xp.useXpStore.getState()).totalXp).toBe(80);
  });
});

describe('yeni kazançlar — ana deftere kredi', () => {
  beforeEach(() => {
    resetAll();
    // Göçü önceden yapılmış say: havuz bu testlerde ana deftere ayrıca yazılmasın.
    storageMap.set(weekly.WEEKLY_XP_MIGRATION_FLAG_KEY, '{"amount":0,"awarded":0,"at":0}');
  });

  function firstQuestionOfDay0() {
    const question = WEEKLY_50_CHALLENGE_BANK.find((q) => q.dayIndex === 0)!;
    const correct = question.options.find((o) => o.isCorrect);
    return { question, optionId: (correct ?? question.options[0]).id };
  }

  it('ilk cevap XPsi ana deftere yazılır; tekrar cevap ödemez', () => {
    const { question, optionId } = firstQuestionOfDay0();
    const first = weekly.useWeeklyChallengeStore.getState().answerQuestion(question.id, optionId);
    expect(first.isFirstAnswer).toBe(true);
    const afterFirst = xp.selectActiveSnapshot(xp.useXpStore.getState()).totalXp;
    expect(afterFirst).toBe(first.xpEarned);
    expect(weekly.useWeeklyChallengeStore.getState().totalChallengeXp).toBe(first.xpEarned);

    weekly.useWeeklyChallengeStore.getState().answerQuestion(question.id, optionId);
    expect(xp.selectActiveSnapshot(xp.useXpStore.getState()).totalXp).toBe(afterFirst);
  });
});

describe('haftalık seri — yerel gün + dondurma köprüsü', () => {
  beforeEach(() => {
    resetAll();
    storageMap.set(weekly.WEEKLY_XP_MIGRATION_FLAG_KEY, '{"amount":0,"awarded":0,"at":0}');
  });

  function completeDay0() {
    const dayQuestions = WEEKLY_50_CHALLENGE_BANK.filter((q) => q.dayIndex === 0);
    let earnedTotal = 0;
    for (const question of dayQuestions) {
      const correct = question.options.find((o) => o.isCorrect);
      const result = weekly.useWeeklyChallengeStore
        .getState()
        .answerQuestion(question.id, (correct ?? question.options[0]).id);
      earnedTotal += result.xpEarned;
    }
    return earnedTotal;
  }

  it('tek kaçırılan gün dondurma hakkıyla köprülenir: seri sürer', () => {
    const today = getLocalDayKey();
    const twoDaysAgo = addDaysToDayKey(today, -2);
    weekly.useWeeklyChallengeStore.setState({
      streakDays: 3,
      lastCompletedDateStr: twoDaysAgo,
    });
    xp.useXpStore.getState().ensureFreezeGrant(today);

    completeDay0();

    const state = weekly.useWeeklyChallengeStore.getState();
    expect(state.streakDays).toBe(4);
    expect(state.lastCompletedDateStr).toBe(today);
    const freeze = xp.selectActiveFreeze(xp.useXpStore.getState());
    expect(freeze.usedLog).toContain(addDaysToDayKey(today, -1));
    expect(freeze.stock).toBe(0);
  });

  it('hak yoksa boşluk seriyi 1den başlatır', () => {
    const today = getLocalDayKey();
    weekly.useWeeklyChallengeStore.setState({
      streakDays: 3,
      lastCompletedDateStr: addDaysToDayKey(today, -2),
    });
    xp.useXpStore.setState({
      freezes: { guest: { stock: 0, monthKey: today.slice(0, 7), usedLog: [] } },
    });

    completeDay0();

    expect(weekly.useWeeklyChallengeStore.getState().streakDays).toBe(1);
  });

  it('ardışık gün seriyi büyütür (dondurmasız)', () => {
    const today = getLocalDayKey();
    weekly.useWeeklyChallengeStore.setState({
      streakDays: 2,
      lastCompletedDateStr: addDaysToDayKey(today, -1),
    });

    completeDay0();

    expect(weekly.useWeeklyChallengeStore.getState().streakDays).toBe(3);
  });
});
