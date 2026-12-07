// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { UnifiedMedia } from '../types/unified';

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
    currentLang: 'en',
  }),
}));

import { DailyPickModal } from './DailyPickModal';

const finishedMedia = (overrides: Partial<UnifiedMedia> = {}): UnifiedMedia =>
  ({
    id: 'anilist:5114',
    source: 'anilist',
    sourceId: '5114',
    kind: 'anime',
    title: { romaji: 'Hagane no Renkinjutsushi', english: 'Fullmetal Alchemist: Brotherhood' },
    displayTitle: 'Fullmetal Alchemist: Brotherhood',
    synopsis: 'İki kardeşin felsefe taşı arayışı.',
    cover: { small: 's.jpg', medium: 'm.jpg', large: 'l.jpg' },
    genres: ['Action', 'Adventure', 'Drama'],
    averageScore: 87,
    episodes: 64,
    status: 'FINISHED',
    format: 'TV',
    season: 'SPRING',
    seasonYear: 2009,
    studios: [],
    relations: [],
    externalLinks: [],
    tags: [],
    externalIds: { anilist: 5114, mal: 5114 },
    ...overrides,
  }) as unknown as UnifiedMedia;

describe('DailyPickModal — boş havuz ve gösterim', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // Home, useDailyPicks(1) boş dönerse todayPick=null geçirir (Home.tsx:123,680).
  // FINISHED-only havuz boşsa modal akışı: open=true isterse bile diyalog AÇILMAMALI
  // ve bileşen çökmemeli (DailyPickModal.tsx:45 erken-return kilidi).
  it('boş havuzda (anime=null, open=true) çökmeden hiçbir şey render etmez', () => {
    const onClose = vi.fn();
    render(
      <DailyPickModal
        open
        anime={null}
        personalized={false}
        onClose={onClose}
        onViewDetails={vi.fn()}
        onDiscuss={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.textContent).not.toContain('daily_pick');
  });

  it('anime=null ve kapalıyken de güvenli', () => {
    render(
      <DailyPickModal
        open={false}
        anime={null}
        personalized={true}
        onClose={vi.fn()}
        onViewDetails={vi.fn()}
        onDiscuss={vi.fn()}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('geçerli öneride başlığı, kişiselleştirme rozetini ve aksiyonları gösterir', () => {
    const onViewDetails = vi.fn();
    const onDiscuss = vi.fn();
    const onClose = vi.fn();
    render(
      <DailyPickModal
        open
        anime={finishedMedia()}
        personalized
        onClose={onClose}
        onViewDetails={onViewDetails}
        onDiscuss={onDiscuss}
      />,
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Fullmetal Alchemist: Brotherhood' })).toBeTruthy();
    expect(screen.getByText(/picks_personalized/)).toBeTruthy();
    expect(screen.getByText(/8\.7/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /view_details/ }));
    expect(onViewDetails).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /join_discussion/ }));
    expect(onDiscuss).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('personalized=false ise rozet gösterilmez', () => {
    render(
      <DailyPickModal
        open
        anime={finishedMedia()}
        personalized={false}
        onClose={vi.fn()}
        onViewDetails={vi.fn()}
        onDiscuss={vi.fn()}
      />,
    );
    expect(screen.queryByText(/picks_personalized/)).toBeNull();
  });

  // Boş havuzdan dönen kayıt yerine eksik alanlı kayıt da çökmemeli:
  // synopsis/genres/episodes/averageScore/cover yokken '—' yedekleri görünür.
  it('eksik alanlı kayıtta çökmez, puan/bölüm yedeği gösterir', () => {
    render(
      <DailyPickModal
        open
        anime={finishedMedia({
          synopsis: undefined,
          genres: [],
          episodes: null,
          averageScore: null,
          cover: undefined,
        })}
        personalized={false}
        onClose={vi.fn()}
        onViewDetails={vi.fn()}
        onDiscuss={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Fullmetal Alchemist: Brotherhood' })).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('Escape ile kapanır', () => {
    const onClose = vi.fn();
    render(
      <DailyPickModal
        open
        anime={finishedMedia()}
        personalized={false}
        onClose={onClose}
        onViewDetails={vi.fn()}
        onDiscuss={vi.fn()}
      />,
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});
