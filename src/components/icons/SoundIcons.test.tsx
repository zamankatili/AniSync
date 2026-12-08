// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SoundStateIcon, type SoundIconState } from './SoundIcons';

const STATES: SoundIconState[] = ['on', 'off', 'playing', 'muted', 'notification'];

const svgOf = (container: HTMLElement): SVGSVGElement => {
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('SoundStateIcon svg not rendered');
  return svg;
};

afterEach(() => {
  cleanup();
});

describe('SoundStateIcon', () => {
  it.each(STATES)('%s is decorative and aria-hidden by default', (state) => {
    const { container } = render(<SoundStateIcon state={state} />);
    const svg = svgOf(container);

    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('role')).toBeNull();
    expect(svg.querySelector('title')).toBeNull();
    expect(svg.getAttribute('data-state')).toBe(state);
    expect(svg.getAttribute('width')).toBe('16');
    expect(svg.getAttribute('height')).toBe('16');
  });

  it('uses one visual language for every state: 24x24 grid, 2.5 stroke, currentColor', () => {
    for (const state of STATES) {
      const { container, unmount } = render(<SoundStateIcon state={state} />);
      const svg = svgOf(container);

      expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg.getAttribute('stroke-width')).toBe('2.5');
      expect(svg.getAttribute('stroke')).toBe('currentColor');
      expect(svg.getAttribute('stroke-linecap')).toBe('round');
      expect(svg.getAttribute('stroke-linejoin')).toBe('round');
      unmount();
    }
  });

  it.each(STATES)('%s exposes an accessible name when title is provided', (state) => {
    const { container } = render(<SoundStateIcon state={state} title={`sound-${state}`} />);
    const svg = svgOf(container);

    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-hidden')).toBeNull();
    expect(svg.getAttribute('aria-label')).toBe(`sound-${state}`);
    expect(svg.querySelector('title')?.textContent).toBe(`sound-${state}`);
  });

  it('honours size and className', () => {
    const { container } = render(
      <SoundStateIcon state="on" size={32} className="text-amber-400" />,
    );
    const svg = svgOf(container);

    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('height')).toBe('32');
    expect(svg.classList.contains('text-amber-400')).toBe(true);
  });

  it('animates the equalizer only for playing', () => {
    const playing = svgOf(render(<SoundStateIcon state="playing" />).container);
    expect(playing.querySelectorAll('.sound-eq-bar').length).toBe(4);
    expect(playing.getAttribute('data-animated')).toBe('true');

    cleanup();

    const still = svgOf(
      render(<SoundStateIcon state="playing" animated={false} />).container,
    );
    expect(still.querySelectorAll('.sound-eq-bar').length).toBe(0);
    expect(still.getAttribute('data-animated')).toBe('false');

    cleanup();

    for (const state of STATES.filter((candidate) => candidate !== 'playing')) {
      const { container, unmount } = render(<SoundStateIcon state={state} animated />);
      const svg = svgOf(container);
      expect(svg.querySelectorAll('.sound-eq-bar').length).toBe(0);
      expect(svg.getAttribute('data-animated')).toBeNull();
      unmount();
    }
  });

  it('stops the equalizer under prefers-reduced-motion (CSS contract)', () => {
    // Vitest proje kökünden koşar; import.meta.url burada http şemasına
    // dönüşebildiği için dosyayı cwd'ye göre okuyoruz.
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

    expect(css).toContain('@keyframes sound-eq-bounce');

    const reducedBlocks = css.match(
      /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g,
    );
    expect(reducedBlocks).not.toBeNull();
    expect(
      reducedBlocks?.some((block) =>
        /\.sound-eq-bar\s*\{[^}]*animation:\s*none\s*!important/.test(block),
      ),
    ).toBe(true);

    // Animasyonlu düğümler tam olarak reduced-motion kuralının hedeflediği sınıfı taşır.
    const { container } = render(<SoundStateIcon state="playing" />);
    const bars = Array.from(container.querySelectorAll('rect.sound-eq-bar'));
    expect(bars.length).toBe(4);
    expect(bars.every((bar) => bar.getAttribute('class')?.includes('sound-eq-bar-'))).toBe(true);
  });

  it('falls back to off for an unknown runtime state', () => {
    const { container } = render(
      <SoundStateIcon state={'bogus' as SoundIconState} />,
    );
    const svg = svgOf(container);

    expect(svg.getAttribute('data-state')).toBe('off');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    // hoparlör + X = üç çizilmiş path
    expect(svg.querySelectorAll('path').length).toBe(3);
  });

  it('keeps speaker states visually distinct', () => {
    const pathData = (state: SoundIconState): (string | null)[] => {
      const { container, unmount } = render(<SoundStateIcon state={state} />);
      const values = Array.from(svgOf(container).querySelectorAll('path')).map((path) =>
        path.getAttribute('d'),
      );
      unmount();
      return values;
    };

    expect(pathData('on')).not.toEqual(pathData('off'));
    expect(pathData('off')).not.toEqual(pathData('muted'));
    expect(pathData('muted').length).toBe(2);
    expect(pathData('notification').length).toBe(2);
  });
});
