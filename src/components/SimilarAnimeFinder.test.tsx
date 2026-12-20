// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Anime } from '../types';
import type { UnifiedMedia } from '../types/unified';

const mocks = vi.hoisted(() => ({
  fetchSimilarAnime: vi.fn(async (_malId: number) => [] as unknown[]),
  searchAniList: vi.fn(async (_args?: { signal?: AbortSignal }) => ({ items: [] as UnifiedMedia[] })),
  searchJikan: vi.fn(async () => ({ items: [] as UnifiedMedia[], page: 1, hasNextPage: false, kind: 'anime' as const, source: 'jikan' as const })),
  navigate: vi.fn(),
}));

vi.mock('../hooks/useAnimeData', () => ({
  useAnimeData: () => ({ fetchSimilarAnime: mocks.fetchSimilarAnime }),
}));

vi.mock('../hooks/useAppStoreSelectors', () => ({
  useWatchlist: () => [],
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => {
      if (opts?.count !== undefined) return `${key}(${opts.count})`;
      if (opts?.title !== undefined) return `${key}(${opts.title})`;
      return key;
    },
    currentLang: 'en',
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('./AnimeCard', async () => {
  const React = await import('react');
  return {
    AnimeCard: ({ anime }: { anime: Anime }) =>
      React.createElement('div', null, anime.title_english || anime.title),
  };
});

vi.mock('../lib/api/anilist', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lib/api/anilist')>();
  return { ...actual, searchAniList: mocks.searchAniList };
});

vi.mock('../lib/api/jikan', () => ({
  searchJikan: mocks.searchJikan,
}));

import { SimilarAnimeFinder } from './SimilarAnimeFinder';

const recAnime = {
  mal_id: 37521,
  title: 'Vinland Saga',
  title_english: 'Vinland Saga',
  images: { jpg: { image_url: 'm.jpg', large_image_url: 'l.jpg' }, webp: { image_url: 'm.jpg', large_image_url: 'l.jpg' } },
  synopsis: '',
  score: 8.7,
  episodes: 24,
  status: 'Finished Airing',
  genres: [{ mal_id: 1, name: 'Action' }],
  year: 2019,
} as unknown as Anime;

const searchMedia = (mal: number | undefined, english: string): UnifiedMedia =>
  ({
    id: `anilist:${mal ?? 0}`,
    source: 'anilist',
    sourceId: String(mal ?? 0),
    kind: 'anime',
    title: { romaji: english, english },
    displayTitle: english,
    synopsis: '',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg' },
    genres: ['Action'],
    averageScore: 90,
    seasonYear: 2009,
    episodes: 64,
    status: 'FINISHED',
    format: 'TV',
    season: 'SPRING',
    studios: [],
    relations: [],
    externalLinks: [],
    tags: [],
    externalIds: { anilist: mal ?? 0, mal },
  }) as unknown as UnifiedMedia;

const mockSearchItems = (items: UnifiedMedia[]) =>
  mocks.searchAniList.mockResolvedValue({ items, page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never);

const submitSearch = (container: HTMLElement, query: string) => {
  const input = screen.getByRole('combobox');
  fireEvent.change(input, { target: { value: query } });
  fireEvent.submit(container.querySelector('form')!);
};

describe('SimilarAnimeFinder', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.fetchSimilarAnime.mockResolvedValue([] as never);
    mockSearchItems([]);
  });

  afterEach(() => {
    cleanup();
  });

  it('öneriler başarıyla gelince kartları ve oy sayısını gösterir', async () => {
    mocks.fetchSimilarAnime.mockResolvedValueOnce([
      { anime: recAnime, votes: 2937, genres: ['Action'] },
    ] as never);
    render(<SimilarAnimeFinder />);
    expect(await screen.findByText('Vinland Saga')).toBeTruthy();
    expect(screen.getByText(/similar_votes/)).toBeTruthy();
    expect(mocks.fetchSimilarAnime).toHaveBeenCalledWith(16498);
  });

  it('gerçek boş sonuçta similar_empty gösterir, hata kutusu göstermez', async () => {
    render(<SimilarAnimeFinder />);
    expect(await screen.findByText('similar_empty')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('hata durumunda role=alert + TEKRAR DENE gösterir; retry düzeltir', async () => {
    mocks.fetchSimilarAnime
      .mockRejectedValueOnce(new Error('AniList 429'))
      .mockResolvedValueOnce([] as never);
    render(<SimilarAnimeFinder />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('disc_similar_error');
    expect(screen.queryByText('similar_empty')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /disc_similar_retry/ }));
    expect(await screen.findByText('similar_empty')).toBeTruthy();
    expect(mocks.fetchSimilarAnime).toHaveBeenCalledTimes(2);
  });

  it('arama: MALsiz kayıt elenir, sonuçlar button-option olarak listelenir', async () => {
    mockSearchItems([
      searchMedia(5114, 'Fullmetal Alchemist: Brotherhood'),
      searchMedia(undefined, 'No MAL Entry'),
      searchMedia(1535, 'Death Note'),
    ]);
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');

    submitSearch(container, 'fullmetal');
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(2);
    expect(options[0].tagName).toBe('BUTTON');
    expect(mocks.searchAniList).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'anime', query: 'fullmetal', perPage: 12 }),
    );
  });

  it('kapat butonu type=button: formu submit etmez, paneli kapatır', async () => {
    mockSearchItems([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'fullmetal');
    await screen.findByRole('option');

    const closeButton = screen.getByRole('button', { name: 'close' });
    expect(closeButton.getAttribute('type')).toBe('button');
    fireEvent.click(closeButton);
    expect(screen.queryByRole('option')).toBeNull();
    // Form submit tekrar koşsaydı search ikinci kez çağrılırdı.
    expect(mocks.searchAniList).toHaveBeenCalledTimes(1);
  });

  it('Escape ve dış tıklama paneli kapatır', async () => {
    mockSearchItems([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'fullmetal');
    await screen.findByRole('option');

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(screen.queryByRole('option')).toBeNull();

    submitSearch(container, 'fullmetal');
    await screen.findByRole('option');
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('ok tuşu + Enter ile seçim referans seriyi günceller', async () => {
    mockSearchItems([
      searchMedia(5114, 'Fullmetal Alchemist: Brotherhood'),
      searchMedia(1535, 'Death Note'),
    ]);
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'death');
    await screen.findAllByRole('option');

    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' }); // ikinci öğe (Death Note)
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect(mocks.fetchSimilarAnime).toHaveBeenCalledWith(1535));
    expect(screen.queryByRole('option')).toBeNull();
  });

  it('arama sırasında panel açık kalır ve yükleme durumu görünür', async () => {
    let resolveSearch: (items: UnifiedMedia[]) => void = () => {};
    mocks.searchAniList.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSearch = (items) =>
            resolve({ items, page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never);
        }),
    );
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');

    submitSearch(container, 'fullmetal');
    expect(screen.getByRole('status').textContent).toBe('searching');
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('combobox').getAttribute('aria-controls')).toBeNull();

    resolveSearch([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);
    expect(await screen.findByRole('option')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('combobox').getAttribute('aria-controls')).toBe('similar-anime-search-listbox');
  });

  it('yeni sorgu yazılınca uçuştaki arama iptal edilir ve geç gelen eski yanıt sonucu ezmez', async () => {
    let resolveFirst: (items: UnifiedMedia[]) => void = () => {};
    let firstSignal: AbortSignal | undefined;
    mocks.searchAniList.mockImplementationOnce(
      (args?: { signal?: AbortSignal }) => {
        firstSignal = args?.signal;
        return new Promise((resolve) => {
          resolveFirst = (items) =>
            resolve({ items, page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never);
        });
      },
    );
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'fullmetal');
    expect(firstSignal?.aborted).toBe(false);

    mockSearchItems([searchMedia(1535, 'Death Note')]);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'death' } });
    expect(firstSignal?.aborted).toBe(true);

    // İptalden sonra çözülen eski isteğin yanıtı yok sayılır.
    resolveFirst([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);

    const option = await screen.findByRole('option', { name: /Death Note/ }, { timeout: 3000 });
    expect(option.textContent).toContain('Death Note');
    expect(screen.queryByRole('option', { name: /Fullmetal/ })).toBeNull();
  });

  it('iki karakterden kısa sorgu için form gönderimi arama başlatmaz', async () => {
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');

    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'f' } });
    fireEvent.submit(container.querySelector('form')!);

    expect(mocks.searchAniList).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('iki karakterin altına inince eski sonuç paneli kapanır ve sonuçlar temizlenir', async () => {
    mockSearchItems([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'fullmetal');
    await screen.findByRole('option');

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'f' } });
    expect(screen.queryByRole('option')).toBeNull();
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false');
  });

  it('arama sürerken panel kapatılınca gönder butonu kilitli kalmaz ve geç yanıt yok sayılır', async () => {
    let resolveSearch: (items: UnifiedMedia[]) => void = () => {};
    mocks.searchAniList.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveSearch = (items) =>
            resolve({ items, page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never);
        }),
    );
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');
    submitSearch(container, 'fullmetal');

    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false');
    const submit = container.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(submit.disabled).toBe(false);

    resolveSearch([searchMedia(5114, 'Fullmetal Alchemist: Brotherhood')]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole('option')).toBeNull();
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false');
  });

  it('arama boş sonuç ve hata durumlarını ayrı gösterir', async () => {
    const { container } = render(<SimilarAnimeFinder />);
    await screen.findByText('similar_empty');

    mockSearchItems([]);
    submitSearch(container, 'zzz-no-match');
    expect(await screen.findByText('disc_similar_search_empty')).toBeTruthy();

    mocks.searchAniList.mockRejectedValueOnce(new Error('network'));
    submitSearch(container, 'fullmetal');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('disc_similar_search_error');
  });
});
