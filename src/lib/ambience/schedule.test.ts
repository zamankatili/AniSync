import { describe, expect, it } from 'vitest';
import {
  ACCENT_GAP_MINUTES,
  ACCENT_JITTER_RATIO,
  accentCadenceMinutes,
  accentGapMs,
  advanceAccentClock,
  createAccentClock,
  jitteredGapMs,
  msUntilAccent,
  resumeAccentClock,
} from './schedule';
import type { AmbientAccent } from './season';

/**
 * Seyrek vurgu saati testleri.
 *
 * Üç kural sabitlenir:
 * 1. Taban aralıklar 15 / 27 / 45 dakika.
 * 2. Sapma ±%20 ve deterministik örnekle test edilebilir.
 * 3. Sekme uyuduktan sonra dönüşte vurgular **birikip patlamaz**.
 */

const ACCENTS: AmbientAccent[] = ['birds', 'crickets', 'wind', 'hush'];
const half = () => 0.5;

describe('cadence constants', () => {
  it('uses exactly three sparse gaps across four accents', () => {
    expect(ACCENT_GAP_MINUTES.birds).toBe(15);
    expect(ACCENT_GAP_MINUTES.crickets).toBe(27);
    expect(ACCENT_GAP_MINUTES.wind).toBe(45);
    expect(ACCENT_GAP_MINUTES.hush).toBe(45);
  });

  it('has a gap and a minutes helper for every accent', () => {
    for (const accent of ACCENTS) {
      expect(accentGapMs(accent)).toBe(ACCENT_GAP_MINUTES[accent] * 60_000);
      expect(accentCadenceMinutes(accent)).toBe(ACCENT_GAP_MINUTES[accent]);
    }
  });
});

describe('jitteredGapMs', () => {
  it('returns the exact base gap at the midpoint sample', () => {
    for (const accent of ACCENTS) {
      expect(jitteredGapMs(accent, half)).toBe(accentGapMs(accent));
    }
  });

  it('stays inside ±20 percent', () => {
    for (const accent of ACCENTS) {
      const base = accentGapMs(accent);
      expect(jitteredGapMs(accent, () => 0)).toBe(Math.round(base * (1 - ACCENT_JITTER_RATIO)));
      expect(jitteredGapMs(accent, () => 1)).toBe(Math.round(base * (1 + ACCENT_JITTER_RATIO)));
    }
  });

  it('clamps out-of-range samples instead of producing negative delays', () => {
    for (const accent of ACCENTS) {
      expect(jitteredGapMs(accent, () => -5)).toBeGreaterThan(0);
      expect(jitteredGapMs(accent, () => 5)).toBe(Math.round(accentGapMs(accent) * 1.2));
    }
  });
});

describe('createAccentClock', () => {
  it('schedules the first accent from now plus the gap', () => {
    const clock = createAccentClock('birds', 1_000, half);
    expect(clock.accent).toBe('birds');
    expect(clock.nextAt).toBe(1_000 + accentGapMs('birds'));
  });
});

describe('advanceAccentClock', () => {
  it('keeps the cadence when the timer fires on time', () => {
    const start = 10_000;
    const first = createAccentClock('crickets', start, half);
    const next = advanceAccentClock(first, 'crickets', first.nextAt, half);
    expect(next.nextAt).toBe(first.nextAt + accentGapMs('crickets'));
  });

  it('skips missed accents after a long sleep instead of firing a burst', () => {
    const base = accentGapMs('birds');
    const first = createAccentClock('birds', 0, half);
    const firedAt = first.nextAt + base * 3 + 5_000;
    const next = advanceAccentClock(first, 'birds', firedAt, half);

    expect(next.nextAt).toBeGreaterThan(firedAt);
    expect(next.nextAt - firedAt).toBeLessThanOrEqual(base);
  });

  it('restarts the cadence when the profile changes accent', () => {
    const firedAt = 500_000;
    const previous = { accent: 'birds' as const, nextAt: 600_000 };
    const next = advanceAccentClock(previous, 'crickets', firedAt, half);

    expect(next.accent).toBe('crickets');
    expect(next.nextAt).toBe(firedAt + accentGapMs('crickets'));
  });
});

/**
 * D3-1 (Seçenek B): saat gizlenmede ileri atılmaz; dönüşte telafi çalışır.
 * Sekme uykusu senaryoları burada saf fonksiyon düzeyinde sabitlenir —
 * hook entegrasyonu `useSeasonalAmbience.test.tsx`'tedir.
 */
describe('resumeAccentClock (sekme uykusu telafisi)', () => {
  it('süresi dolmamış saat aynen sürer, çalma yoktur', () => {
    const first = createAccentClock('birds', 0, half); // due at +15 dk
    const resumed = resumeAccentClock(first, 'birds', 5 * 60_000, half);
    expect(resumed.dueAccent).toBe(false);
    expect(resumed.clock).toEqual(first);
  });

  it('süresi dolmuş saat tek vurguya işaret eder ve geleceğe sıçrar', () => {
    const base = accentGapMs('birds');
    const first = createAccentClock('birds', 0, half); // due at +15 dk
    const backAt = first.nextAt + base * 3 + 5_000; // ~48 dk gizli kalındı
    const resumed = resumeAccentClock(first, 'birds', backAt, half);

    expect(resumed.dueAccent).toBe(true);
    expect(resumed.clock.nextAt).toBeGreaterThan(backAt);
    expect(resumed.clock.nextAt - backAt).toBeLessThanOrEqual(base);
  });

  it('tam due anında dönüş tek vurgu sayılır', () => {
    const first = createAccentClock('wind', 1_000, half);
    const resumed = resumeAccentClock(first, 'wind', first.nextAt, half);
    expect(resumed.dueAccent).toBe(true);
    expect(resumed.clock.nextAt).toBe(first.nextAt + accentGapMs('wind'));
  });

  it('ardışık dönüşler ikinci kez çaldırmaz (en çok 1 vurgu)', () => {
    const first = createAccentClock('crickets', 0, half);
    const backAt = first.nextAt + 10 * 60_000;
    const firstResume = resumeAccentClock(first, 'crickets', backAt, half);
    const secondResume = resumeAccentClock(firstResume.clock, 'crickets', backAt + 60_000, half);

    expect(firstResume.dueAccent).toBe(true);
    expect(secondResume.dueAccent).toBe(false);
    expect(secondResume.clock).toEqual(firstResume.clock);
  });

  it('gizlilikte vurgu değişmişse tam aralık başlar, telafi çalmaz', () => {
    const first = createAccentClock('birds', 0, half);
    const backAt = first.nextAt + 60 * 60_000;
    const resumed = resumeAccentClock(first, 'crickets', backAt, half);

    expect(resumed.dueAccent).toBe(false);
    expect(resumed.clock.accent).toBe('crickets');
    expect(resumed.clock.nextAt).toBe(backAt + accentGapMs('crickets'));
  });

  it('uzun uykuda bile toplam ileri sıçrama tek adımlık ızgarayı korur', () => {
    const first = createAccentClock('birds', 0, half);
    const backAt = first.nextAt + accentGapMs('birds') * 40; // ~10 saat gizli
    const resumed = resumeAccentClock(first, 'birds', backAt, half);

    expect(resumed.dueAccent).toBe(true);
    expect(resumed.clock.nextAt).toBeGreaterThan(backAt);
    expect(msUntilAccent(resumed.clock, backAt)).toBeLessThanOrEqual(accentGapMs('birds'));
    expect(msUntilAccent(resumed.clock, backAt)).toBeGreaterThan(0);
  });
});

describe('msUntilAccent', () => {
  it('never returns a negative delay', () => {
    expect(msUntilAccent({ accent: 'wind', nextAt: 1_000 }, 5_000)).toBe(0);
    expect(msUntilAccent({ accent: 'wind', nextAt: 5_000 }, 1_000)).toBe(4_000);
  });
});
