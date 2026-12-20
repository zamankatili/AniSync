// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { useDialogA11y } from './useDialogA11y';

function TestDialog({
  active,
  onClose,
  label = 'dialog',
}: {
  active: boolean;
  onClose: () => void;
  label?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialogA11y(ref, { active, onClose });
  if (!active) return null;
  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1}>
      <button type="button">first</button>
      <button type="button">last</button>
    </div>
  );
}

describe('useDialogA11y scroll kilidi ve stack sözleşmesi', () => {
  let main: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    main = document.createElement('main');
    main.style.overflow = 'auto';
    document.body.appendChild(main);
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
    document.body.innerHTML = '';
  });

  it('açıkken body ve main kaydırmasını kilitler; kapanınca önceki değerleri geri yükler', () => {
    const { rerender } = render(<TestDialog active onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflow).toBe('hidden');

    rerender(<TestDialog active={false} onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('');
    expect(main.style.overflow).toBe('auto');
  });

  it('üst üste iki dialogda kilit içteki kapanınca sürer, ikisi de kapanınca açılır', () => {
    const { rerender } = render(
      <>
        <TestDialog active onClose={vi.fn()} label="outer" />
        <TestDialog active onClose={vi.fn()} label="inner" />
      </>,
    );
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflow).toBe('hidden');

    rerender(
      <>
        <TestDialog active onClose={vi.fn()} label="outer" />
        <TestDialog active={false} onClose={vi.fn()} label="inner" />
      </>,
    );
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflow).toBe('hidden');

    rerender(
      <>
        <TestDialog active={false} onClose={vi.fn()} label="outer" />
        <TestDialog active={false} onClose={vi.fn()} label="inner" />
      </>,
    );
    expect(document.body.style.overflow).toBe('');
    expect(main.style.overflow).toBe('auto');
  });

  it('Esc yalnız en üstteki dialogu kapatır', () => {
    const outerClose = vi.fn();
    const innerClose = vi.fn();
    render(
      <>
        <TestDialog active onClose={outerClose} label="outer" />
        <TestDialog active onClose={innerClose} label="inner" />
      </>,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(innerClose).toHaveBeenCalledTimes(1);
    expect(outerClose).not.toHaveBeenCalled();
    expect(screen.getAllByRole('dialog')).toHaveLength(2);
  });
});
