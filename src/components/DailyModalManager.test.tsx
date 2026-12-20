// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  pathname: '/',
  getDoc: vi.fn(async (): Promise<{ exists: () => boolean; data: () => { optionId: string } }> => ({
    exists: () => false,
    data: () => ({ optionId: 'a' }),
  })),
  getDayProgress: vi.fn(
    (): { completed: number; total: number; percent: number; isFullyDone: boolean } => ({
      completed: 0,
      total: 3,
      percent: 0,
      isFullyDone: false,
    }),
  ),
  selectDay: vi.fn(),
  appState: {
    activePoll: { id: 'poll-1', question: 'Q', highlight: 'H', options: [] } as unknown,
    currentUser: null as null | { uid: string },
    authLoading: false,
    userProfile: { favoriteGenres: ['Action', 'Fantasy'] } as { favoriteGenres?: string[] },
  },
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: mocks.getDoc,
}));

vi.mock('../firebase', () => ({ db: {} }));

vi.mock('../context/AppStore', () => ({
  useAppStore: () => mocks.appState,
}));

vi.mock('react-router-dom', () => ({
  useLocation: () => ({ pathname: mocks.pathname }),
}));

vi.mock('../store/useWeeklyChallengeStore', () => ({
  useWeeklyChallengeStore: () => ({
    getDayProgress: mocks.getDayProgress,
    selectDay: mocks.selectDay,
  }),
}));

vi.mock('../store/useHowItWorksStore', () => {
  const state = { isOpen: false };
  const hook = (selector?: (s: typeof state) => unknown) => (selector ? selector(state) : state);
  hook.getState = () => state;
  return { useHowItWorksStore: hook };
});

vi.mock('./DailyPollModal', async () => {
  const React = await import('react');
  return {
    DailyPollModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen
        ? React.createElement('div', { 'data-testid': 'poll-modal', role: 'dialog' }, 'poll')
        : null,
  };
});

vi.mock('./DailyChallengeModal', async () => {
  const React = await import('react');
  return {
    DailyChallengeModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen
        ? React.createElement('div', { 'data-testid': 'challenge-modal', role: 'dialog' }, 'challenge')
        : null,
  };
});

vi.mock('./TasteProfileSurveyModal', async () => {
  const React = await import('react');
  return {
    TasteProfileSurveyModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen
        ? React.createElement('div', { 'data-testid': 'taste-modal', role: 'dialog' }, 'taste')
        : null,
  };
});

import { useModalStore } from '../store/useModalStore';
import { DailyModalManager } from './DailyModalManager';

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

const localDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const todayIndex = () => {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
};

describe('DailyModalManager ana sayfa tetikleme kuralı', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.getDoc.mockResolvedValue({ exists: () => false, data: () => ({ optionId: 'a' }) });
    mocks.getDayProgress.mockReturnValue({ completed: 0, total: 3, percent: 0, isFullyDone: false });
    localStorage.clear();
    document.body.innerHTML = '';
    mocks.pathname = '/';
    mocks.appState = {
      activePoll: { id: 'poll-1', question: 'Q', highlight: 'H', options: [] },
      currentUser: null,
      authLoading: false,
      userProfile: { favoriteGenres: ['Action', 'Fantasy'] },
    };
    useModalStore.setState({ stack: [], pendingDaily: null });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('ana sayfada günlük anket modalını otomatik açar', async () => {
    render(<DailyModalManager />);
    expect(screen.queryByTestId('poll-modal')).toBeNull();

    await advance(4500);
    expect(screen.getByTestId('poll-modal')).toBeTruthy();
    expect(useModalStore.getState().stack).toContain('dailyPoll');
  });

  it('keşfet gibi başka sayfalarda otomatik modal açmaz', async () => {
    mocks.pathname = '/discover';
    render(<DailyModalManager />);

    await advance(10000);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(screen.queryByTestId('challenge-modal')).toBeNull();
    expect(screen.queryByTestId('taste-modal')).toBeNull();
    expect(useModalStore.getState().stack).toEqual([]);
  });

  it('kuyruktaki günlük modal başka sayfada açılmaz, ana sayfaya dönünce açılır', async () => {
    mocks.pathname = '/discover';
    useModalStore.setState({ stack: [], pendingDaily: 'dailyPoll' });
    const { rerender } = render(<DailyModalManager />);
    await advance(2000);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(useModalStore.getState().pendingDaily).toBe('dailyPoll');

    mocks.pathname = '/';
    rerender(<DailyModalManager />);
    await advance(0);
    expect(screen.getByTestId('poll-modal')).toBeTruthy();
    expect(useModalStore.getState().pendingDaily).toBeNull();
  });

  it('ana sayfadan ayrılınca açık günlük modalı kapanır', async () => {
    const { rerender } = render(<DailyModalManager />);
    await advance(4500);
    expect(screen.getByTestId('poll-modal')).toBeTruthy();

    mocks.pathname = '/discover';
    rerender(<DailyModalManager />);
    await advance(0);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(useModalStore.getState().stack).toEqual([]);
  });

  it('ana sayfadan ayrılınca o gün için gösterildi işaretlenir; dönüşte yeniden açılmaz', async () => {
    const key = `anisync_daily_modal_shown_${localDateKey()}`;
    const { rerender } = render(<DailyModalManager />);
    await advance(4500);
    expect(screen.getByTestId('poll-modal')).toBeTruthy();
    expect(localStorage.getItem(key)).toBeNull();

    mocks.pathname = '/discover';
    rerender(<DailyModalManager />);
    await advance(0);
    expect(localStorage.getItem(key)).toBe('1');

    mocks.pathname = '/';
    rerender(<DailyModalManager />);
    await advance(5000);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
  });

  it('başka dialog açıkken anket kuyruğa alınır, dialog kapanınca açılır', async () => {
    const blocker = document.createElement('div');
    blocker.setAttribute('role', 'dialog');
    document.body.appendChild(blocker);

    render(<DailyModalManager />);
    await advance(4500);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(useModalStore.getState().pendingDaily).toBe('dailyPoll');

    blocker.remove();
    await advance(1100);
    expect(screen.getByTestId('poll-modal')).toBeTruthy();
    expect(useModalStore.getState().pendingDaily).toBeNull();
  });

  it('kuyruktaki anket başka yerde oy verildiyse açılmaz ve kuyruk temizlenir', async () => {
    localStorage.setItem(
      'anisync_daily_poll_poll-1',
      JSON.stringify({ date: new Date().toLocaleDateString(), optionId: 'a' }),
    );
    useModalStore.setState({ stack: [], pendingDaily: 'dailyPoll' });

    render(<DailyModalManager />);
    await advance(1100);
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(useModalStore.getState().pendingDaily).toBeNull();
  });

  it('anket oyu verilmişse meydan okuma modalını bugünle açar', async () => {
    localStorage.setItem(
      'anisync_daily_poll_poll-1',
      JSON.stringify({ date: new Date().toLocaleDateString(), optionId: 'a' }),
    );
    render(<DailyModalManager />);
    await advance(4500);
    expect(screen.getByTestId('challenge-modal')).toBeTruthy();
    expect(mocks.selectDay).toHaveBeenCalledWith(todayIndex());
  });

  it('gün tamamsa ve zevk profili yoksa DNA anketini açar', async () => {
    mocks.appState.activePoll = null;
    mocks.appState.userProfile = { favoriteGenres: [] };
    mocks.getDayProgress.mockReturnValue({ completed: 3, total: 3, percent: 100, isFullyDone: true });

    render(<DailyModalManager />);
    await advance(4500);
    expect(screen.getByTestId('taste-modal')).toBeTruthy();
  });

  it('giriş yapmış kullanıcıda Firestore oyu okunur ve oy varsa anket atlanır', async () => {
    mocks.appState.currentUser = { uid: 'u1' };
    mocks.getDoc.mockResolvedValue({ exists: () => true, data: () => ({ optionId: 'b' }) });

    render(<DailyModalManager />);
    await advance(4500);
    expect(mocks.getDoc).toHaveBeenCalled();
    expect(screen.queryByTestId('poll-modal')).toBeNull();
    expect(screen.getByTestId('challenge-modal')).toBeTruthy();
  });
});
