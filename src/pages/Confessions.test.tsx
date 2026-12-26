// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  SEED_CONFESSIONS,
  type ConfessionComment,
  type ConfessionNote,
} from '../data/confessions';

type NotesListener = (notes: ConfessionNote[]) => void;
type NotesErrorListener = (error: unknown) => void;

const mocks = vi.hoisted(() => ({
  addToast: vi.fn(),
  feedback: vi.fn(),
  openModal: vi.fn(),
  currentUser: { uid: 'alice' } as { uid: string } | null,
  notesListener: null as NotesListener | null,
  notesErrorListener: null as NotesErrorListener | null,
  commentsListener: null as ((comments: ConfessionComment[]) => void) | null,
  commentsErrorListener: null as ((error: unknown) => void) | null,
  subscribeNotes: vi.fn(),
  subscribeComments: vi.fn(),
  createNote: vi.fn(),
  getReactions: vi.fn(),
  toggleReaction: vi.fn(),
  addComment: vi.fn(),
  likeComment: vi.fn(),
  fetchLikes: vi.fn(),
  reportNote: vi.fn(),
  classifyError: vi.fn(() => 'unknown'),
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

vi.mock('../hooks/useAppStoreSelectors', () => ({
  useCurrentUser: () => mocks.currentUser,
  useAuthLoading: () => false,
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

vi.mock('../store/useModalStore', () => ({
  useModalStore: {
    getState: () => ({ open: mocks.openModal }),
  },
}));

vi.mock('../lib/feedback', () => ({
  feedback: mocks.feedback,
}));

vi.mock('../lib/relativeTime', () => ({
  formatRelativeTime: () => 'now',
}));

vi.mock('../lib/confessionsApi', () => ({
  subscribeConfessionNotes: (onNotes: NotesListener, onError: NotesErrorListener) => {
    mocks.notesListener = onNotes;
    mocks.notesErrorListener = onError;
    mocks.subscribeNotes(onNotes, onError);
    return vi.fn();
  },
  subscribeConfessionComments: (
    noteId: string,
    onComments: (comments: ConfessionComment[]) => void,
    onError: (error: unknown) => void,
  ) => {
    mocks.commentsListener = onComments;
    mocks.commentsErrorListener = onError;
    mocks.subscribeComments(noteId, onComments, onError);
    return vi.fn();
  },
  createConfessionNote: mocks.createNote,
  getMyConfessionReactions: mocks.getReactions,
  toggleConfessionReaction: mocks.toggleReaction,
  addConfessionComment: mocks.addComment,
  toggleConfessionCommentLike: mocks.likeComment,
  fetchMyCommentLikes: mocks.fetchLikes,
  reportConfession: mocks.reportNote,
  classifyConfessionError: mocks.classifyError,
  confessionErrorKey: () => 'confession_error_unknown',
}));

import { Confessions } from './Confessions';

const sharedNote = (overrides: Partial<ConfessionNote> = {}): ConfessionNote => ({
  id: 'shared-1',
  text: 'paylasimli panodaki gercek not',
  topic: 'secret',
  color: 'yellow',
  author: 'gece_yolcu_42',
  createdAt: '2026-01-01T00:00:00.000Z',
  hearts: 2,
  gasps: 0,
  same: 0,
  comments: [],
  commentCount: 0,
  ...overrides,
});

const emitNotes = async (notes: ConfessionNote[]) => {
  await act(async () => {
    mocks.notesListener?.(notes);
  });
};

const emitComments = async (comments: ConfessionComment[]) => {
  await act(async () => {
    mocks.commentsListener?.(comments);
  });
};

describe('Confessions sayfası', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mocks.currentUser = { uid: 'alice' };
    mocks.notesListener = null;
    mocks.notesErrorListener = null;
    mocks.commentsListener = null;
    mocks.commentsErrorListener = null;
    mocks.createNote.mockResolvedValue({ noteId: 'new-1', authorAlias: 'gece_yolcu_42' });
    mocks.getReactions.mockResolvedValue({ hearts: false, gasps: false, same: false });
    mocks.toggleReaction.mockResolvedValue({ active: true });
    mocks.addComment.mockResolvedValue({ commentId: 'c1', authorAlias: 'gece_yolcu_42' });
    mocks.likeComment.mockResolvedValue({ liked: true });
    mocks.fetchLikes.mockResolvedValue(new Set<string>());
    mocks.reportNote.mockResolvedValue(undefined);
    mocks.classifyError.mockReturnValue('unknown');
  });

  afterEach(() => {
    cleanup();
  });

  it('yüklenirken loading gösterir; paylaşımlı koleksiyon boşsa örnek notları etiketler', async () => {
    render(<Confessions />);

    expect(screen.getByText('confession_loading')).toBeTruthy();
    expect(screen.queryByText('confession_demo_label')).toBeNull();

    await emitNotes([]);

    expect(screen.getAllByText('confession_demo_label')).toHaveLength(SEED_CONFESSIONS.length);
    expect(screen.getByLabelText(`12 confession_notes_label`)).toBeTruthy();

    const meta = screen.getByTestId('page-meta');
    expect(meta.getAttribute('data-noindex')).toBe('true');
    expect(meta.getAttribute('data-title')).toBe('confession_title | AniSync');
  });

  it('yükleme hatasında dürüst hata durumu ve yeniden dene gösterir', async () => {
    render(<Confessions />);
    await act(async () => {
      mocks.notesErrorListener?.(new Error('offline'));
    });

    expect(screen.getByText('confession_load_error_title')).toBeTruthy();
    expect(screen.queryByText('confession_demo_label')).toBeNull();

    const before = mocks.subscribeNotes.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'confession_retry' }));
    expect(mocks.subscribeNotes.mock.calls.length).toBeGreaterThan(before);
  });

  it('paylaşımlı notlar geldiğinde örnekler gizlenir ve gerçek not listelenir', async () => {
    render(<Confessions />);
    await emitNotes([sharedNote()]);

    expect(screen.getByText('paylasimli panodaki gercek not')).toBeTruthy();
    expect(screen.queryByText('confession_demo_label')).toBeNull();
    expect(screen.getByLabelText('1 confession_notes_label')).toBeTruthy();
  });

  it('örnek not salt okunurdur; bildir-gizle yalnız cihazda gizler ve kalıcı olur', async () => {
    render(<Confessions />);
    await emitNotes([]);

    fireEvent.click(screen.getAllByRole('button', { name: /confession_open/ })[0]);
    expect(mocks.feedback).toHaveBeenCalledWith('open');
    expect(screen.getByText('confession_demo_readonly')).toBeTruthy();
    for (const button of screen.getAllByRole('button', { name: /\(/ })) {
      if (/confession_(heart|gasp|same)/.test(button.getAttribute('aria-label') ?? '')) {
        expect((button as HTMLButtonElement).disabled).toBe(true);
      }
    }

    fireEvent.click(screen.getByRole('button', { name: 'confession_report' }));
    await waitFor(() => {
      expect(mocks.addToast).toHaveBeenCalledWith('confession_reported_sample', 'info');
    });
    expect(mocks.reportNote).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getAllByText('confession_demo_label')).toHaveLength(SEED_CONFESSIONS.length - 1);

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('anisync_confession_hidden_v1') || '[]') as string[];
      expect(stored).toContain(SEED_CONFESSIONS[0].id);
    });
  });

  it('giriş yoksa beğeni yerine giriş modalı açar ve yazma çağırmaz', async () => {
    mocks.currentUser = null;
    render(<Confessions />);
    await emitNotes([sharedNote()]);

    expect(screen.getByText('confession_readonly_notice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'confession_heart (2)' }));

    expect(mocks.openModal).toHaveBeenCalledWith('auth');
    expect(mocks.addToast).toHaveBeenCalledWith('confession_auth_required', 'info');
    expect(mocks.toggleReaction).not.toHaveBeenCalled();
  });

  it('paylaşımlı notta gerçek bildirim çağrılır, not cihazda gizlenir ve toast dürüsttür', async () => {
    render(<Confessions />);
    await emitNotes([sharedNote()]);

    fireEvent.click(screen.getByRole('button', { name: /confession_open/ }));
    fireEvent.click(screen.getByRole('button', { name: 'confession_report' }));

    await waitFor(() => {
      expect(mocks.reportNote).toHaveBeenCalledWith('shared-1', 'other');
      expect(mocks.addToast).toHaveBeenCalledWith('confession_reported', 'info');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText('paylasimli panodaki gercek not')).toBeNull();
    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem('anisync_confession_hidden_v1') || '[]') as string[];
      expect(stored).toContain('shared-1');
    });
  });

  it('paylaşımlı notta yorumlar alt koleksiyondan yüklenir ve yorum ekleme API’ye gider', async () => {
    mocks.addComment.mockResolvedValue({ commentId: 'c1', authorAlias: 'gece_yolcu_42' });
    render(<Confessions />);
    await emitNotes([sharedNote()]);

    fireEvent.click(screen.getByRole('button', { name: /confession_open/ }));
    expect(mocks.subscribeComments).toHaveBeenCalledWith('shared-1', expect.any(Function), expect.any(Function));
    expect(screen.getByText('confession_comments_loading')).toBeTruthy();

    await emitComments([]);
    expect(screen.getByText('confession_comment_empty')).toBeTruthy();

    const textarea = screen.getByLabelText('confession_comment_placeholder');
    fireEvent.change(textarea, { target: { value: 'ilk yorum' } });
    fireEvent.click(screen.getByRole('button', { name: /confession_comment_send/ }));

    await waitFor(() => {
      expect(mocks.addComment).toHaveBeenCalledWith('shared-1', 'ilk yorum');
    });
  });

  it('composer girişli kullanıcıda itirafı paylaşımlı panoya yazar', async () => {
    render(<Confessions />);
    await emitNotes([]);

    fireEvent.click(screen.getByRole('button', { name: /confession_new/ }));
    fireEvent.change(screen.getByLabelText('confession_placeholder'), {
      target: { value: 'yeni bir itiraf metni' },
    });
    fireEvent.click(screen.getByRole('button', { name: /confession_send/ }));

    await waitFor(() => {
      expect(mocks.createNote).toHaveBeenCalledWith({
        text: 'yeni bir itiraf metni',
        topic: 'secret',
        color: 'yellow',
      });
    });
    expect(mocks.addToast).toHaveBeenCalledWith('confession_posted', 'success');
  });
});
