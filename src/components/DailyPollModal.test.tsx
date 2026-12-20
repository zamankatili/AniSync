// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  appState: {
    activePoll: null as unknown,
    currentUser: null as null | { uid: string; displayName?: string },
  },
}));

vi.mock('motion/react', async () => {
  const ReactActual = await import('react');
  const MotionDiv = ReactActual.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
    ({ children, ...props }, ref) => ReactActual.createElement('div', { ...props, ref }, children),
  );
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
    motion: { div: MotionDiv },
  };
});

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  collection: vi.fn(),
  increment: vi.fn(),
  runTransaction: vi.fn(),
}));

vi.mock('../firebase', () => ({ db: {} }));

vi.mock('../context/AppStore', () => ({
  useAppStore: () => mocks.appState,
}));

vi.mock('../store/useToastStore', () => ({
  useToastStore: () => ({ addToast: mocks.addToast }),
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('../hooks/useDialogA11y', () => ({
  useDialogA11y: vi.fn(),
}));

import { DailyPollModal } from './DailyPollModal';

const poll = {
  id: 'poll-1',
  question: 'Which anime?',
  highlight: 'Which',
  questionEnd: '?',
  options: [
    { id: 'a', label: 'Option A' },
    { id: 'b', label: 'Option B' },
  ],
  votes: { a: 1, b: 2 },
};

const today = () => new Date().toLocaleDateString();
const yesterday = () => new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString();

const optionButton = (label: string) => {
  const text = screen.getByText(label);
  const button = text.closest('button');
  if (!button) throw new Error('option button not found');
  return button;
};

describe('DailyPollModal misafir oy tarih kontrolü', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.appState = { activePoll: poll, currentUser: null };
  });

  afterEach(() => {
    cleanup();
  });

  it('dünkü yerel oy bugün verilmiş sayılmaz; seçenekler açık kalır', async () => {
    localStorage.setItem(
      'anisync_daily_poll_poll-1',
      JSON.stringify({ date: yesterday(), optionId: 'a' }),
    );
    render(<DailyPollModal isOpen onClose={vi.fn()} />);

    await waitFor(() => expect(optionButton('Option A').hasAttribute('disabled')).toBe(false));
    expect(optionButton('Option A').getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText('poll_cast_vote')).toBeNull();
  });

  it('bugünkü yerel oy geçerlidir; seçenekler kilitli ve seçim işaretlidir', async () => {
    localStorage.setItem(
      'anisync_daily_poll_poll-1',
      JSON.stringify({ date: today(), optionId: 'b' }),
    );
    render(<DailyPollModal isOpen onClose={vi.fn()} />);

    await waitFor(() => expect(optionButton('Option A').hasAttribute('disabled')).toBe(true));
    expect(optionButton('Option B').getAttribute('aria-pressed')).toBe('true');
  });

  it('oy verilince bugünün tarihiyle localStorage’a yazar ve başarı toast’ı gösterir', async () => {
    render(<DailyPollModal isOpen onClose={vi.fn()} />);

    fireEvent.click(optionButton('Option A'));
    const confirm = await screen.findByText('poll_cast_vote');
    fireEvent.click(confirm);

    await waitFor(() => expect(mocks.addToast).toHaveBeenCalledWith('poll_thanks_vote', 'success'));
    const stored = JSON.parse(localStorage.getItem('anisync_daily_poll_poll-1') || 'null');
    expect(stored).toEqual({ date: today(), optionId: 'a' });
    expect(optionButton('Option A').hasAttribute('disabled')).toBe(true);
  });
});
