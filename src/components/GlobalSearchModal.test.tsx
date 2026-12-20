// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { UnifiedMedia } from '../types/unified';

const mocks = vi.hoisted(() => ({
  searchMedia: vi.fn(),
  navigate: vi.fn(),
  onClose: vi.fn(),
  feedback: vi.fn(),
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

vi.mock('../lib/api/unified', () => ({
  searchMedia: mocks.searchMedia,
}));

vi.mock('../lib/feedback', () => ({
  feedback: mocks.feedback,
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'en' },
  }),
}));

vi.mock('../hooks/useDialogA11y', () => ({
  useDialogA11y: vi.fn(),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

import { GlobalSearchModal } from './GlobalSearchModal';

const media = (id: string, title: string, kind: UnifiedMedia['kind'], format?: string): UnifiedMedia =>
  ({
    id,
    source: 'anilist',
    sourceId: id,
    kind,
    title: { romaji: title, english: title },
    displayTitle: title,
    synopsis: '',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg' },
    genres: [],
    format,
    relations: [],
    externalLinks: [],
    tags: [],
    externalIds: {},
  }) as unknown as UnifiedMedia;

const naruto = media('anime:20', 'Naruto', 'anime', 'TV');
const movie = media('anime:99', 'Anime Movie', 'anime', 'MOVIE');
const manga = media('manga:1', 'Manga One', 'manga', 'MANGA');

const groups = (items: UnifiedMedia[]) =>
  [...new Set(items.map((i) => i.kind))].map((kind) => ({ kind, items: items.filter((i) => i.kind === kind) }));

const getInput = () => screen.getByPlaceholderText('search_everything_placeholder');

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('GlobalSearchModal arama akışı', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('350ms debounce uygular, yeni sorguda önceki isteği iptal eder ve geç yanıtı yok sayar', async () => {
    let firstSignal: AbortSignal | undefined;
    let resolveFirst: (value: unknown) => void = () => {};
    mocks.searchMedia.mockImplementationOnce(
      (args: { signal?: AbortSignal }) =>
        new Promise((resolve) => {
          firstSignal = args.signal;
          resolveFirst = resolve;
        }),
    );

    render(<GlobalSearchModal isOpen onClose={mocks.onClose} />);
    fireEvent.change(getInput(), { target: { value: 'na' } });
    expect(mocks.searchMedia).not.toHaveBeenCalled();

    await advance(350);
    expect(mocks.searchMedia).toHaveBeenCalledTimes(1);
    expect(mocks.searchMedia.mock.calls[0][0]).toMatchObject({ query: 'na' });
    expect(firstSignal?.aborted).toBe(false);

    mocks.searchMedia.mockResolvedValueOnce(groups([naruto]));
    fireEvent.change(getInput(), { target: { value: 'naruto' } });
    expect(firstSignal?.aborted).toBe(true);

    // İptal edilen isteğin geç yanıtı sonuçları ezmemeli.
    resolveFirst(groups([media('anime:1', 'Bleach', 'anime', 'TV')]));

    await advance(350);
    expect(mocks.searchMedia).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Naruto')).toBeTruthy();
    expect(screen.queryByText('Bleach')).toBeNull();
  });

  it('format filtresi yalnız seçilen anime türünü gösterir, diğer türleri etkilemez', async () => {
    mocks.searchMedia.mockResolvedValue(groups([naruto, movie, manga]));
    render(<GlobalSearchModal isOpen onClose={mocks.onClose} />);
    fireEvent.change(getInput(), { target: { value: 'a' + 'nime' } });
    await advance(350);

    expect(screen.getByText('Naruto')).toBeTruthy();
    expect(screen.getByText('Anime Movie')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'TV' }));
    expect(screen.queryByText('Anime Movie')).toBeNull();
    // Manga türü anime format filtresinden etkilenmez.
    expect(screen.getByText('Manga One')).toBeTruthy();
  });

  it('klavye ile seçim yapar, rota değiştirir, kapatır ve sorguyu geçmişe yazar', async () => {
    mocks.searchMedia.mockResolvedValue(groups([naruto]));
    render(<GlobalSearchModal isOpen onClose={mocks.onClose} />);
    const input = getInput();
    fireEvent.change(input, { target: { value: 'naruto' } });
    await advance(350);

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(mocks.navigate).toHaveBeenCalledWith('/media/anime%3A20');
    expect(mocks.onClose).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('anisync_search_history_v1') || '[]')).toEqual(['naruto']);
  });

  it('arama geçmişini temizle butonu localStorage kaydını siler', () => {
    localStorage.setItem('anisync_search_history_v1', JSON.stringify(['eski sorgu']));
    render(<GlobalSearchModal isOpen onClose={mocks.onClose} />);
    expect(screen.getByText('eski sorgu')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'clear' }));

    expect(screen.queryByText('eski sorgu')).toBeNull();
    expect(localStorage.getItem('anisync_search_history_v1')).toBeNull();
  });
});
