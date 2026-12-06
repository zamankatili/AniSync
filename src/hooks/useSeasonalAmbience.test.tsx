// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';

const mocks = vi.hoisted(() => ({
  play: vi.fn(),
  stop: vi.fn(),
}));

vi.mock('../lib/ambience/audio', () => ({
  playAmbientAccent: mocks.play,
  playAccent: mocks.play,
  stopAmbientAudio: mocks.stop,
  startBed: vi.fn(() => true),
  stopBed: mocks.stop,
}));

import { useSeasonalAmbience } from './useSeasonalAmbience';
import { useAmbienceStore } from '../store/useAmbienceStore';
import { useSoundStore } from '../store/useSoundStore';

/**
 * Vurgu saati hook entegrasyonu (Bölüm 03, D3-1 Seçenek B).
 *
 * Senaryolar: ilk vurgu asla anında gelmez; gizlenmede saat ileri atılmaz
 * ve dönüşte en çok bir telafi vurgusu çalar; süre dolmadan dönüş kalan
 * süreye devam eder; duraklatılan rotada saat yoktur; vurgu değişimi
 * saati sıfırlar. Ses modülü sahtedir (gerçek sentez test dışı); sapma
 * `Math.random = 0.5` ile tam taban aralığa sabitlenir.
 *
 * BASE: 15 Temmuz 2026 öğle (kuzey: yaz gündüz, `birds`, 15 dk taban).
 */

const BASE = new Date(2026, 6, 15, 12, 0, 0).getTime();
const MIN = 60_000;

let hiddenState = false;

const setHidden = (hidden: boolean) => {
  hiddenState = hidden;
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hiddenState,
  });
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    get: () => (hiddenState ? 'hidden' : 'visible'),
  });
};

const dispatchVisibilityChange = () => {
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const unlockAudio = () => {
  act(() => {
    window.dispatchEvent(new Event('pointerdown'));
  });
};

const renderAt = (path: string) =>
  renderHook(() => useSeasonalAmbience(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>
    ),
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(BASE);
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  mocks.play.mockClear();
  mocks.stop.mockClear();
  setHidden(false);
  window.localStorage.clear();
  useAmbienceStore.setState({
    mode: 'calm',
    hemisphere: 'north',
    weatherEnabled: false,
    coastalContext: false,
    bedEnabled: false,
  });
  useSoundStore.setState({ enabled: true, volume: 0.5 });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setHidden(false);
});

describe('useSeasonalAmbience — vurgu saati', () => {
  it('ilk vurgu anında gelmez; tam aralıkta (15 dk) bir kez çalar', () => {
    const { result } = renderAt('/');
    unlockAudio();

    expect(result.current.audioActive).toBe(true);
    // Orchestrate bağlandı: hava yokken takvim adayı (kuş) aynen gelir.
    expect(result.current.effective.audio.accent).toBe('birds');
    expect(result.current.effective.weatherFreshness).toBe('none');

    advance(5 * MIN);
    expect(mocks.play).not.toHaveBeenCalled();

    advance(10 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(1);
    expect(mocks.play).toHaveBeenCalledWith('birds');

    advance(14 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(1);

    advance(1 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(2);
  });

  it('gizlenmede saat atılmaz: süre dolmuşken dönüşte en çok bir telafi çalar', () => {
    renderAt('/');
    unlockAudio();

    advance(5 * MIN);
    setHidden(true);
    dispatchVisibilityChange();

    // Gizliyken süre doldu; bu arada hiçbir şey çalmaz.
    advance(40 * MIN);
    expect(mocks.play).not.toHaveBeenCalled();

    // Dönüş: kaçırılanlar toplu patlatılmaz, tam bir telafi vurgusu çalar.
    setHidden(false);
    dispatchVisibilityChange();
    expect(mocks.play).toHaveBeenCalledTimes(1);
    expect(mocks.play).toHaveBeenCalledWith('birds');

    // Sonraki planlı atışa kadar sessizlik (yeni atış +60. dk'da).
    advance(5 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(1);

    advance(10 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(2);
  });

  it('süre dolmadan dönüş: çalma yok, kalan süreye devam edilir', () => {
    renderAt('/');
    unlockAudio();

    advance(5 * MIN);
    setHidden(true);
    dispatchVisibilityChange();

    advance(5 * MIN);
    setHidden(false);
    dispatchVisibilityChange();
    expect(mocks.play).not.toHaveBeenCalled();

    // Saat atılmadı: orijinal due anında (+15 dk) çalar.
    advance(5 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(1);
  });

  it('duraklatılan rotada saat kurulmaz ve ses çalmaz', () => {
    const { result } = renderAt('/watch-party');
    unlockAudio();

    expect(result.current.paused).toBe(true);
    expect(result.current.audioActive).toBe(false);

    advance(60 * MIN);
    expect(mocks.play).not.toHaveBeenCalled();
  });

  it('vurgu değişimi saati sıfırlar: eski takvimde çalma olmaz', () => {
    renderAt('/');
    unlockAudio();

    advance(5 * MIN);
    // Yaz (kuzey, birds) → kış (güney, hush): vurgu değişir, tam aralık başlar.
    act(() => {
      useAmbienceStore.getState().setHemisphere('south');
    });

    // Eski birds saati +15. dk'da çalardı; sıfırlama sonrası çalmamalı.
    advance(20 * MIN);
    expect(mocks.play).not.toHaveBeenCalled();

    // Yeni hush aralığı geçişten 45 dk sonra dolar.
    advance(25 * MIN);
    expect(mocks.play).toHaveBeenCalledTimes(1);
    expect(mocks.play).toHaveBeenCalledWith('hush');
  });
});
