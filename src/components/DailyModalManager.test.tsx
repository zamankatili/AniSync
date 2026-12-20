// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  pathname: '/',
  getDoc: vi.fn(async () => ({ exists: () => false })),
  getDayProgress: vi.fn(() => ({ completed: 0, total: 3, percent: 0, isFullyDone: false })),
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
      isOpen ? React.createElement('div', { 'data-testid': 'poll-modal' }, 'poll') : null,
  };
});

vi.mock('./DailyChallengeModal', async () => {
  const React = await import('react');
  return {
    DailyChallengeModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? React.createElement('div', { 'data-testid': 'challenge-modal' }, 'challenge') : null,
  };
});

vi.mock('./TasteProfileSurveyModal', async () => {
  const React = await import('react');
  return {
    TasteProfileSurveyModal: ({ isOpen }: { isOpen: boolean }) =>
      isOpen ? React.createElement('div', { 'data-testid': 'taste-modal' }, 'taste') : null,
  };
});

import { useModalStore } from '../store/useModalStore';
import { DailyModalManager } from './DailyModalManager';

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
    await Promise.resolve();
  });
};

describe('DailyModalManager ana sayfa tetikleme kuralı', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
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
});
