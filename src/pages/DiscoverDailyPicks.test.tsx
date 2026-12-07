// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { UnifiedMedia } from '../types/unified';
import type { Anime } from '../types';

type PicksState = 'loading' | 'ready' | 'error';

const mocks = vi.hoisted(() => ({
  picks: {
    items: [] as UnifiedMedia[],
    personalized: false,
    state: 'ready' as 'loading' | 'ready' | 'error',
    refresh: vi.fn(),
  },
  fetchTop: vi.fn(async () => {}),
  searchAniList: vi.fn(async () => ({ items: [] as UnifiedMedia[] })),
}));

vi.mock('../hooks/useDailyPicks', () => ({
  useDailyPicks: () => mocks.picks,
}));

vi.mock('../hooks/useAnimeData', () => ({
  useAnimeData: () => ({
    data: [],
    loading: false,
    error: null,
    fetchTop: mocks.fetchTop,
    fetchRandom: vi.fn(async () => null),
    fetchByCriteria: vi.fn(async () => []),
    searchAnime: vi.fn(async () => {}),
    fetchAnimeList: vi.fn(async () => []),
    fetchById: vi.fn(async () => null),
    fetchSimilarAnime: vi.fn(async () => []),
  }),
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    currentLang: 'en',
  }),
}));

// Bölge bölümü bu testin konusu değil: görünür olunca searchAniList çağırmasın.
vi.mock('../hooks/useInViewOnce', () => ({
  useInViewOnce: () => ({ ref: () => {}, inView: false }),
}));

vi.mock('../components/AnimeCard', async () => {
  const React = await import('react');
  return {
    AnimeCard: ({ anime }: { anime: Anime }) =>
      React.createElement('div', null, anime.title_english || anime.title),
  };
});

// Hata kartı: gerçek kart ayrı denetleniyor; burada Discover'ın onRetry'ı
// refresh'e bağladığını kilitlemek yeterli.
vi.mock('../components/AnimeErrorCard', async () => {
  const React = await import('react');
  return {
    AnimeErrorCard: ({
      title,
      message,
      onRetry,
    }: {
      title?: string;
      message?: string;
      onRetry?: () => void;
    }) =>
      React.createElement(
        'div',
        null,
        React.createElement('p', null, title),
        React.createElement('p', null, message),
        onRetry
          ? React.createElement('button', { type: 'button', onClick: onRetry }, 'err_retry')
          : null,
      ),
  };
});

// LazyMount çocukları render etmez: lazy/heavy bölümler bu smoke teste girmesin.
vi.mock('../components/LazyMount', async () => {
  const React = await import('react');
  return {
    LazyMount: ({ fallback }: { fallback?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, fallback ?? null),
  };
});

vi.mock('../components/SimilarAnimeFinder', () => ({
  SimilarAnimeFinder: () => null,
}));

vi.mock('../components/DonghuaShelf', () => ({
  DonghuaShelf: () => null,
}));

vi.mock('../lib/api/anilist', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api/anilist')>();
  return { ...actual, searchAniList: mocks.searchAniList };
});

import { Discover } from './Discover';

const finishedMedia = (anilistId: number, english: string): UnifiedMedia =>
  ({
    id: `anilist:${anilistId}`,
    source: 'anilist',
    sourceId: String(anilistId),
    kind: 'anime',
    title: { romaji: english, english },
    displayTitle: english,
    synopsis: '',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg' },
    genres: ['Drama'],
    averageScore: 85,
    episodes: 12,
    status: 'FINISHED',
    format: 'TV',
    season: 'SPRING',
    seasonYear: 2009,
    studios: [],
    relations: [],
    externalLinks: [],
    tags: [],
    externalIds: { anilist: anilistId, mal: anilistId },
  }) as unknown as UnifiedMedia;

/**
 * Günün Önerileri bölümünün <section> kökü (başlık üzerinden).
 * Bölüm gezgini (sticky çip şeridi) aynı etiketi taşıdığı için metin
 * sorgusu artık çoğul eşleşir; başlık rolü + isimle bulunur (niyet aynı).
 */
const picksSection = (): HTMLElement => {
  const heading = screen.getByRole('heading', { name: /daily_recs/ });
  const section = heading.closest('section');
  if (!section) throw new Error('daily_recs section bulunamadı');
  return section;
};

const setPicks = (partial: { items?: UnifiedMedia[]; personalized?: boolean; state?: PicksState }) => {
  mocks.picks.items = partial.items ?? [];
  mocks.picks.personalized = partial.personalized ?? false;
  mocks.picks.state = partial.state ?? 'ready';
};

describe('Discover — Günün Önerileri bölümü (useDailyPicks tüketici)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchTop.mockResolvedValue(undefined as never);
    mocks.searchAniList.mockResolvedValue({ items: [] } as never);
    setPicks({});
  });

  afterEach(() => {
    cleanup();
  });

  // FINISHED-only havuz boşsa: state='ready', items=[] — bölüm sonsuz skeleton'da
  // kalmamalı; dürüst boş metni (no_results) göstermeli.
  it('ready + boş havuzda no_results gösterir, skeleton kalmaz, başlık tazeleme çalışır', () => {
    setPicks({ items: [], state: 'ready', personalized: false });
    render(<Discover />);

    const section = picksSection();
    expect(within(section).getByText('no_results')).toBeTruthy();
    expect(within(section).queryByRole('status')).toBeNull();
    expect(within(section).queryByText(/picks_personalized/)).toBeNull();

    fireEvent.click(within(section).getByRole('button', { name: /refresh/ }));
    expect(mocks.picks.refresh).toHaveBeenCalledTimes(1);
  });

  it('loading durumunda skeleton + sr-only durum gösterir, boş metni göstermez', () => {
    setPicks({ items: [], state: 'loading' });
    render(<Discover />);

    const section = picksSection();
    expect(within(section).getByRole('status')).toBeTruthy();
    expect(within(section).queryByText('no_results')).toBeNull();
  });

  it('error durumunda hata kartı + TEKRAR DENE (refresh) gösterir', () => {
    setPicks({ items: [], state: 'error' });
    render(<Discover />);

    const section = picksSection();
    expect(within(section).getByText('data_load_error_title')).toBeTruthy();
    expect(within(section).queryByText('no_results')).toBeNull();

    fireEvent.click(within(section).getByRole('button', { name: 'err_retry' }));
    expect(mocks.picks.refresh).toHaveBeenCalledTimes(1);
  });

  it('kişiselleştirilmiş dolu havuzda rozeti ve kartları hook sırasıyla gösterir', () => {
    setPicks({
      items: [finishedMedia(5114, 'Finished One'), finishedMedia(1535, 'Finished Two')],
      personalized: true,
      state: 'ready',
    });
    render(<Discover />);

    const section = picksSection();
    expect(within(section).getByText(/picks_personalized/)).toBeTruthy();
    const text = section.textContent ?? '';
    const first = text.indexOf('Finished One');
    const second = text.indexOf('Finished Two');
    expect(first).toBeGreaterThanOrEqual(0);
    expect(second).toBeGreaterThan(first);
    expect(within(section).queryByText('no_results')).toBeNull();
    expect(within(section).queryByRole('status')).toBeNull();
  });
});
