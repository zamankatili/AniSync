// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Anime } from '../types';

const mocks = vi.hoisted(() => ({
  searchAnimeForPicker: vi.fn(),
  addToast: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => 'col'),
  query: vi.fn(() => 'q'),
  orderBy: vi.fn(),
  limit: vi.fn(),
  onSnapshot: vi.fn((_q: unknown, cb: (snap: { forEach: () => void }) => void) => {
    cb({ forEach: () => {} });
    return () => {};
  }),
  addDoc: vi.fn(),
  serverTimestamp: vi.fn(),
  doc: vi.fn(),
  updateDoc: vi.fn(),
  increment: vi.fn(),
  arrayUnion: vi.fn(),
  arrayRemove: vi.fn(),
}));

vi.mock('../firebase', () => ({ db: {} }));

vi.mock('../context/AppStore', () => ({
  useAppStore: () => ({ currentUser: null, userProfile: {}, watchlist: [] }),
}));

vi.mock('../store/useToastStore', () => ({
  useToastStore: () => ({ addToast: mocks.addToast }),
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'tr' },
  }),
}));

vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock('./ReportButton', () => ({
  ReportButton: () => null,
}));

vi.mock('../lib/similarSearch', () => ({
  searchAnimeForPicker: mocks.searchAnimeForPicker,
}));

import { SocialFeedSection } from './SocialFeedSection';

const naruto = {
  mal_id: 20,
  title: 'Naruto',
  title_english: 'Naruto',
  images: {
    jpg: { image_url: 'https://example.com/naruto.jpg', large_image_url: 'https://example.com/naruto-l.jpg' },
    webp: { image_url: 'https://example.com/naruto.webp', large_image_url: 'https://example.com/naruto-l.webp' },
  },
} as unknown as Anime;

const getSearchInput = () =>
  document.getElementById('social-feed-anime-search') as HTMLInputElement;

describe('SocialFeedSection anime seçici araması', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.searchAnimeForPicker.mockResolvedValue([naruto]);
  });

  afterEach(() => {
    cleanup();
  });

  it('ortak searchAnimeForPicker katmanını debounce + AbortSignal ile çağırır ve seçim yapar', async () => {
    render(<SocialFeedSection />);
    const input = getSearchInput();

    fireEvent.change(input, { target: { value: 'naruto' } });
    expect(screen.getByRole('status').textContent).toBe('searching');
    expect(mocks.searchAnimeForPicker).not.toHaveBeenCalled();

    await waitFor(() => expect(mocks.searchAnimeForPicker).toHaveBeenCalledTimes(1));
    expect(mocks.searchAnimeForPicker.mock.calls[0][0]).toBe('naruto');
    expect(mocks.searchAnimeForPicker.mock.calls[0][1]).toBeInstanceOf(AbortSignal);

    const option = await screen.findByRole('button', { name: /Naruto/ });
    expect(option.textContent).toContain('Naruto');

    fireEvent.click(option);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByText('Naruto')).toBeTruthy();
    expect(getSearchInput()).toBeNull();
  });

  it('hızlı yazımda yalnız son sorguyu arar; temizle butonu bekleyen aramayı iptal eder', async () => {
    vi.useFakeTimers();
    try {
      render(<SocialFeedSection />);
      const input = getSearchInput();

      fireEvent.change(input, { target: { value: 'n' } });
      fireEvent.change(input, { target: { value: 'na' } });
      fireEvent.change(input, { target: { value: 'nar' } });

      await act(async () => {
        await vi.advanceTimersByTimeAsync(350);
      });
      expect(mocks.searchAnimeForPicker).toHaveBeenCalledTimes(1);
      expect(mocks.searchAnimeForPicker.mock.calls[0][0]).toBe('nar');

      fireEvent.click(screen.getByRole('button', { name: 'close' }));
      expect(getSearchInput().value).toBe('');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(400);
      });
      expect(mocks.searchAnimeForPicker).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('status')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('uçuştaki istek temizlenince iptal edilir ve geç yanıt sonuç basmaz', async () => {
    render(<SocialFeedSection />);
    fireEvent.change(getSearchInput(), { target: { value: 'naruto' } });

    await waitFor(() => expect(mocks.searchAnimeForPicker).toHaveBeenCalledTimes(1));
    const signal = mocks.searchAnimeForPicker.mock.calls[0][1] as AbortSignal;
    expect(signal.aborted).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(signal.aborted).toBe(true);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('button', { name: /Naruto/ })).toBeNull();
  });

  it('arama hatasını boş sonuçtan ayrı gösterir', async () => {
    mocks.searchAnimeForPicker.mockRejectedValueOnce(new Error('network'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      render(<SocialFeedSection />);
      fireEvent.change(getSearchInput(), { target: { value: 'naruto' } });
      expect(await screen.findByText('disc_social_search_failed')).toBeTruthy();
      expect(screen.queryByText('no_results')).toBeNull();
    } finally {
      warn.mockRestore();
    }
  });
});
