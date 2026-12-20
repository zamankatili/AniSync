// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SEED_CONFESSIONS } from '../data/confessions';

const mocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  feedback: vi.fn(),
}));

vi.mock('motion/react', async () => {
  const ReactActual = await import('react');
  const strip = (props: Record<string, unknown>) => {
    const { initial: _i, animate: _a, exit: _e, transition: _t, ...rest } = props;
    return rest;
  };
  const MotionDiv = ReactActual.forwardRef<HTMLDivElement, Record<string, unknown>>(
    ({ children, ...props }, ref) =>
      ReactActual.createElement(
        'div',
        { ...(strip(props) as React.HTMLAttributes<HTMLDivElement>), ref },
        children as React.ReactNode,
      ),
  );
  const MotionButton = ReactActual.forwardRef<HTMLButtonElement, Record<string, unknown>>(
    ({ children, ...props }, ref) =>
      ReactActual.createElement(
        'button',
        { ...(strip(props) as React.ButtonHTMLAttributes<HTMLButtonElement>), ref },
        children as React.ReactNode,
      ),
  );
  return {
    AnimatePresence: ({ children }: { children: React.ReactNode }) =>
      ReactActual.createElement(ReactActual.Fragment, null, children),
    motion: { div: MotionDiv, button: MotionButton },
  };
});

vi.mock('../components/PageMeta', async () => {
  const ReactActual = await import('react');
  return {
    PageMeta: ({ title, noindex }: { title: string; noindex?: boolean }) =>
      ReactActual.createElement('div', {
        'data-testid': 'page-meta',
        'data-title': title,
        'data-noindex': String(Boolean(noindex)),
      }),
  };
});

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    currentLang: 'en',
  }),
}));

vi.mock('../hooks/useDialogA11y', () => ({
  useDialogA11y: vi.fn(),
}));

vi.mock('../lib/useMediaQuery', () => ({
  useMediaQuery: () => true,
}));

vi.mock('../store/useToastStore', () => ({
  useToastStore: () => ({ addToast: mocks.addToast }),
}));

vi.mock('../lib/feedback', () => ({
  feedback: mocks.feedback,
}));

vi.mock('../lib/relativeTime', () => ({
  formatRelativeTime: () => 'now',
}));

import { Confessions } from './Confessions';

describe('Confessions sayfası', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('sahte çevrimiçi sayaç göstermez; örnek notları etiketler ve noindex meta basar', () => {
    render(<Confessions />);

    expect(screen.queryByText(/confession_online_label/)).toBeNull();
    expect(screen.getAllByText('confession_demo_label')).toHaveLength(SEED_CONFESSIONS.length);
    expect(screen.getByLabelText(`12 confession_notes_label`)).toBeTruthy();

    const meta = screen.getByTestId('page-meta');
    expect(meta.getAttribute('data-noindex')).toBe('true');
    expect(meta.getAttribute('data-title')).toBe('confession_title | AniSync');
  });

  it('kayıtlı localStorage notlarını şemaya göre süzer', () => {
    const base = {
      text: 'depodaki gecerli not',
      topic: 'secret',
      color: 'yellow',
      author: 'anon',
      createdAt: '2026-01-01T00:00:00.000Z',
      hearts: 1,
      gasps: 0,
      same: 0,
      comments: [],
    };
    localStorage.setItem(
      'anisync_confession_board_v1',
      JSON.stringify([
        { ...base, id: 'valid' },
        { ...base, id: 'bad-color', text: 'gecersiz renk notu', color: 'neon' },
        { ...base, id: 'bad-topic', text: 'gecersiz tur notu', topic: 'politics' },
        { ...base, id: 'bad-date', text: 'gecersiz tarih notu', createdAt: 'nope' },
        null,
      ]),
    );

    render(<Confessions />);

    expect(screen.getByText('depodaki gecerli not')).toBeTruthy();
    expect(screen.queryByText('gecersiz renk notu')).toBeNull();
    expect(screen.queryByText('gecersiz tur notu')).toBeNull();
    expect(screen.queryByText('gecersiz tarih notu')).toBeNull();
    // Kullanıcının kendi notu örnek değildir; örnek etiketi basılmaz.
    expect(screen.queryByText('confession_demo_label')).toBeNull();
  });

  it('Bildir ve gizle notu bu cihazda kaldırır, dürüst toast gösterir ve kalıcı yazar', async () => {
    render(<Confessions />);
    const openButton = screen.getAllByRole('button', { name: /confession_open/ })[0];
    fireEvent.click(openButton);

    expect(mocks.feedback).toHaveBeenCalledWith('open');
    const reportButton = screen.getByRole('button', { name: 'confession_report' });
    fireEvent.click(reportButton);

    expect(mocks.feedback).toHaveBeenCalledWith('tap');
    expect(mocks.addToast).toHaveBeenCalledWith('confession_reported', 'info');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('confession_demo_label')).toHaveLength(SEED_CONFESSIONS.length - 1);

    await waitFor(() => {
      const persisted = JSON.parse(
        localStorage.getItem('anisync_confession_board_v1') || '[]',
      ) as Array<{ id: string }>;
      expect(persisted).toHaveLength(SEED_CONFESSIONS.length - 1);
      expect(persisted.some((note) => note.id === SEED_CONFESSIONS[0].id)).toBe(false);
    });
  });
});
