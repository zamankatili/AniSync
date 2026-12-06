// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../hooks/useSiteVisits', () => ({
  useSiteVisits: () => ({
    counts: { day: 1, week: 2, month: 3, year: 4, total: 520 },
    source: 'community',
    loading: false,
  }),
  useVisitCountries: () => ({
    countries: [
      { code: 'TR', count: 2 },
      { code: 'DE', count: 1 },
      { code: null, count: 500 },
    ],
    total: 503,
    loading: false,
  }),
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'tr' },
  }),
}));

import { SiteVisitCounter } from './SiteVisitCounter';

describe('SiteVisitCounter country bars', () => {
  afterEach(() => {
    cleanup();
  });

  it('never lets a bar exceed 100% even when the unknown bucket is largest', () => {
    const { container } = render(
      <MemoryRouter>
        <SiteVisitCounter variant="detailed" />
      </MemoryRouter>,
    );

    const bars = Array.from(
      container.querySelectorAll<HTMLElement>('.bg-amber-400.block'),
    );
    expect(bars.length).toBeGreaterThan(0);
    for (const bar of bars) {
      const widthPct = Number.parseFloat(bar.style.width || '0');
      expect(widthPct, `bar width ${bar.style.width} must not exceed 100%`).toBeLessThanOrEqual(100);
    }
    // En büyük kova (bilinmeyen) tam genişliği kaplar; taşma yok.
    expect(bars.some((b) => b.style.width === '100%')).toBe(true);
    // Çubuk rayı taşmayı gizler.
    expect(container.querySelector('.overflow-hidden')).not.toBeNull();
  });
});
