import { describe, expect, it, vi } from 'vitest';
import { addDaysToDayKey, getLocalDayKey } from '../lib/dayKey';
import { XP_STORAGE_KEY } from './useXpStore';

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

async function loadQuizWithSavedStreak(freezeStock: number) {
  vi.resetModules();
  const map = installLocalStorageStub();
  const today = getLocalDayKey();
  const savedQuiz = {
    dailyLastPlayed: addDaysToDayKey(today, -2),
    dailyGuesses: [],
    dailyCompleted: false,
    dailyWon: false,
    dailyCurrentStage: 0,
    dailyStreak: 5,
    arcadeHighScore: 0,
    completedChallenges: {},
    stats: { totalPlayed: 4, totalWins: 4, currentStreak: 5, maxStreak: 5, arcadeHighScore: 0 },
  };
  map.set('anisync_music_quiz_state', JSON.stringify(savedQuiz));
  map.set(
    XP_STORAGE_KEY,
    JSON.stringify({
      version: 3,
      scopes: {},
      freezes: {
        guest: { stock: freezeStock, monthKey: today.slice(0, 7), usedLog: [] },
      },
    }),
  );
  const quiz = await import('./useQuizStore');
  const xp = await import('./useXpStore');
  return { quiz, xp, today, map };
}

describe('quiz serisi — yüklemede bayat sayı + dondurma köprüsü', () => {
  it('dün oynanmamış + hak var: yüklemede seri korunur, hak düşer', async () => {
    const { quiz, xp, today } = await loadQuizWithSavedStreak(1);
    expect(quiz.useQuizStore.getState().dailyStreak).toBe(5);
    const freeze = xp.selectActiveFreeze(xp.useXpStore.getState());
    expect(freeze.usedLog).toContain(addDaysToDayKey(today, -1));
    expect(freeze.stock).toBe(0);
  });

  it('dün oynanmamış + hak yok: yüklemede bayat seri 0a iner (en iyi seri korunur)', async () => {
    const { quiz } = await loadQuizWithSavedStreak(0);
    const state = quiz.useQuizStore.getState();
    expect(state.dailyStreak).toBe(0);
    expect(state.stats.currentStreak).toBe(0);
    expect(state.stats.maxStreak).toBe(5);
  });

  it('köprülenmiş seride bugünkü galibiyet seriyi büyütür, hak ikinci kez düşmez', async () => {
    const { quiz, xp, today } = await loadQuizWithSavedStreak(1);
    const state = quiz.useQuizStore.getState();
    const won = state.submitDailyGuess(state.dailySong.animeTitle);
    expect(won).toBe(true);

    const after = quiz.useQuizStore.getState();
    expect(after.dailyStreak).toBe(6);
    expect(after.dailyLastPlayed).toBe(today);
    const freeze = xp.selectActiveFreeze(xp.useXpStore.getState());
    expect(freeze.stock).toBe(0);
    expect(freeze.usedLog).toEqual([addDaysToDayKey(today, -1)]);
  });
});
