// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({ db: {} }));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => false })),
}));

vi.mock('../context/AppStore', () => ({
  useAppStore: () => ({ activePoll: null, currentUser: null }),
}));

vi.mock('../hooks/useAppStoreSelectors', () => ({
  useCurrentUser: () => null,
  useActivePoll: () => null,
  useUserProfile: () => ({ name: '' }),
  useWatchlist: () => [],
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    currentLang: 'en',
  }),
}));

import {
  DAILY_QUESTS_COLLAPSED_KEY,
  deriveDailyQuests,
  parseDleDailyState,
  parseGuestPollVote,
  readDailyQuestsCollapsed,
  writeDailyQuestsCollapsed,
  xpRuleBaseXp,
  type DailyQuestsInput,
} from './DailyQuestsPanel';

const baseInput = (): DailyQuestsInput => ({
  poll: { available: true, voted: false, rewardXp: null },
  challenge: { completed: 0, total: 6, isFullyDone: false },
  music: { completed: false, played: false },
  dle: { finished: false, played: false, winXp: 20, finishXp: 5 },
  panelRewardXp: null,
});

describe('deriveDailyQuests', () => {
  it('hiçbiri bitmemişse 4 görev de bekliyor olur', () => {
    const derived = deriveDailyQuests(baseInput());
    expect(derived.quests.map((q) => q.id)).toEqual(['poll', 'challenge', 'music', 'dle']);
    expect(derived.doneCount).toBe(0);
    expect(derived.totalCount).toBe(4);
    expect(derived.allDone).toBe(false);
  });

  it('anket yoksa görev listeden düşer (tamamlanamaz görev gösterilmez)', () => {
    const input = baseInput();
    input.poll.available = false;
    const derived = deriveDailyQuests(input);
    expect(derived.quests.map((q) => q.id)).toEqual(['challenge', 'music', 'dle']);
    expect(derived.totalCount).toBe(3);
  });

  it('oy verilmiş anket tamamlanmış sayılır, ödül tablosu aynen taşınır', () => {
    const input = baseInput();
    input.poll.voted = true;
    input.poll.rewardXp = 10;
    const derived = deriveDailyQuests(input);
    const poll = derived.quests.find((q) => q.id === 'poll');
    expect(poll?.done).toBe(true);
    expect(poll?.rewardXp).toBe(10);
    expect(derived.doneCount).toBe(1);
  });

  it('meydan okuma 3/6 ile bitmiş sayılmaz; günün tamamı (6/6) gerekir', () => {
    const partial = baseInput();
    partial.challenge = { completed: 3, total: 6, isFullyDone: false };
    const partialQuest = deriveDailyQuests(partial).quests.find((q) => q.id === 'challenge');
    expect(partialQuest?.done).toBe(false);
    expect(partialQuest?.progress).toEqual({ done: 3, total: 6 });

    const full = baseInput();
    full.challenge = { completed: 6, total: 6, isFullyDone: true };
    expect(deriveDailyQuests(full).quests.find((q) => q.id === 'challenge')?.done).toBe(true);
  });

  it('müzik ve DLE birbirinden bağımsız tamamlanır', () => {
    const input = baseInput();
    input.music = { completed: true, played: true };
    input.dle = { finished: true, played: true, winXp: 40, finishXp: 5 };
    const derived = deriveDailyQuests(input);
    expect(derived.quests.find((q) => q.id === 'music')?.done).toBe(true);
    const dle = derived.quests.find((q) => q.id === 'dle');
    expect(dle?.done).toBe(true);
    expect(dle?.winXp).toBe(40);
    expect(dle?.finishXp).toBe(5);
  });

  it('oynanmış ama bitmemiş oyun bekliyor + played olarak işaretlenir', () => {
    const input = baseInput();
    input.dle = { finished: false, played: true, winXp: 20, finishXp: 5 };
    const dle = deriveDailyQuests(input).quests.find((q) => q.id === 'dle');
    expect(dle?.done).toBe(false);
    expect(dle?.played).toBe(true);
  });

  it('hepsi bitince allDone olur ve panel ödülü (varsa) aynen taşınır', () => {
    const input = baseInput();
    input.poll.voted = true;
    input.challenge = { completed: 6, total: 6, isFullyDone: true };
    input.music = { completed: true, played: true };
    input.dle = { finished: true, played: true, winXp: 20, finishXp: 5 };
    input.panelRewardXp = 15;
    const derived = deriveDailyQuests(input);
    expect(derived.doneCount).toBe(4);
    expect(derived.allDone).toBe(true);
    expect(derived.panelRewardXp).toBe(15);
  });

  it('panel ödülü tabloda yoksa null kalır (uydurma bonus üretilmez)', () => {
    const derived = deriveDailyQuests(baseInput());
    expect(derived.panelRewardXp).toBeNull();
  });
});

describe('parseDleDailyState', () => {
  it('kayıt yoksa boş durum döner', () => {
    expect(parseDleDailyState(null)).toEqual({ played: false, finished: false, won: false });
  });

  it('bozuk kayıt boş durum döner', () => {
    expect(parseDleDailyState('{bozuk')).toEqual({ played: false, finished: false, won: false });
    expect(parseDleDailyState(JSON.stringify({ foo: 1 }))).toEqual({
      played: false,
      finished: false,
      won: false,
    });
  });

  it('tahmin yapılmış ama oyun sürüyorsa played, finished değil', () => {
    const raw = JSON.stringify({ guesses: ['Luffy'], isCorrect: false, isGameOver: false });
    expect(parseDleDailyState(raw)).toEqual({ played: true, finished: false, won: false });
  });

  it('doğru tahminde won + finished', () => {
    const raw = JSON.stringify({ guesses: ['Luffy'], isCorrect: true, isGameOver: true });
    expect(parseDleDailyState(raw)).toEqual({ played: true, finished: true, won: true });
  });

  it('hak bittiyse finished ama won değil', () => {
    const raw = JSON.stringify({ guesses: ['a', 'b'], isCorrect: false, isGameOver: true });
    expect(parseDleDailyState(raw)).toEqual({ played: true, finished: true, won: false });
  });

  it('günün karakteriyle uyuşmayan eski kayıt yok sayılır', () => {
    const raw = JSON.stringify({
      characterId: 'char_old',
      guesses: ['a'],
      isCorrect: true,
      isGameOver: true,
    });
    expect(parseDleDailyState(raw, 'char_new')).toEqual({ played: false, finished: false, won: false });
    expect(parseDleDailyState(raw, 'char_old').finished).toBe(true);
  });
});

describe('parseGuestPollVote', () => {
  it('bugünün kaydı oy sayılır', () => {
    const raw = JSON.stringify({ date: '6/12/2026', optionId: 'a' });
    expect(parseGuestPollVote(raw, '6/12/2026')).toBe(true);
  });

  it('dünün kaydı oy sayılmaz, bozuk kayıt da sayılmaz', () => {
    expect(parseGuestPollVote(JSON.stringify({ date: '6/11/2026' }), '6/12/2026')).toBe(false);
    expect(parseGuestPollVote('{bozuk', '6/12/2026')).toBe(false);
    expect(parseGuestPollVote(null, '6/12/2026')).toBe(false);
  });
});

describe('xpRuleBaseXp', () => {
  it('tablodaki aksiyonun tabanını döner', () => {
    expect(xpRuleBaseXp('daily_login')).toBe(10);
    expect(xpRuleBaseXp('game_finish')).toBe(20);
  });

  it('tabloda olmayan aksiyon için null döner (ödül gösterilmez)', () => {
    expect(xpRuleBaseXp('panel_olmayan_aksiyon')).toBeNull();
  });
});

describe('küçültme tercihi', () => {
  const fakeStorage = (initial: Record<string, string> = {}) => {
    const map = new Map(Object.entries(initial));
    return {
      map,
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
    };
  };

  it('varsayılan açık (küçültülmemiş)', () => {
    expect(readDailyQuestsCollapsed(fakeStorage())).toBe(false);
    expect(readDailyQuestsCollapsed(fakeStorage({ [DAILY_QUESTS_COLLAPSED_KEY]: '0' }))).toBe(false);
  });

  it('yazılan tercih okunur', () => {
    const storage = fakeStorage();
    writeDailyQuestsCollapsed(true, storage);
    expect(readDailyQuestsCollapsed(storage)).toBe(true);
    writeDailyQuestsCollapsed(false, storage);
    expect(readDailyQuestsCollapsed(storage)).toBe(false);
  });

  it('depolama hata verirse varsayılanlara düşer', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readDailyQuestsCollapsed(broken)).toBe(false);
    expect(() => writeDailyQuestsCollapsed(true, broken)).not.toThrow();
  });
});
