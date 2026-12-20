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

    // Dış dialog önce kapanırsa içteki hâlâ Esc'in sahibi olmalı.
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(innerClose).toHaveBeenCalledTimes(2);
  });

  it('kapanınca önceki dolu overflow değerlerini geri yükler', () => {
    document.body.style.overflow = 'scroll';
    main.style.overflow = 'scroll';
    const { rerender } = render(<TestDialog active onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('hidden');
    expect(main.style.overflow).toBe('hidden');

    rerender(<TestDialog active={false} onClose={vi.fn()} />);
    expect(document.body.style.overflow).toBe('scroll');
    expect(main.style.overflow).toBe('scroll');
  });

  it('dış dialog önce kapanınca iç dialog Esc ve kilit için tek sahip kalır', () => {
    const outerClose = vi.fn();
    const innerClose = vi.fn();
    const { rerender } = render(
      <>
        <TestDialog active onClose={outerClose} label="outer" />
        <TestDialog active onClose={innerClose} label="inner" />
      </>,
    );
    rerender(
      <>
        <TestDialog active={false} onClose={outerClose} label="outer" />
        <TestDialog active onClose={innerClose} label="inner" />
      </>,
    );
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(innerClose).toHaveBeenCalledTimes(1);
    expect(outerClose).not.toHaveBeenCalled();
    expect(document.body.style.overflow).toBe('hidden');
  });
});

describe('useDialogA11y odak sözleşmesi', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    document.body.style.overflow = '';
    // jsdom'da düzen yok: görünür kabul edilmeleri için stub'la.
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb: FrameRequestCallback) => {
      cb(0);
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    document.body.style.overflow = '';
    document.body.innerHTML = '';
  });

  it('açılışta ilk odaklanabilir öğeye odaklanır, kapanışta açan öğeye döner', () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'open';
    document.body.appendChild(trigger);
    trigger.focus();

    const { rerender } = render(<TestDialog active onClose={vi.fn()} />);
    expect(document.activeElement).toBe(screen.getByText('first'));

    rerender(<TestDialog active={false} onClose={vi.fn()} />);
    expect(document.activeElement).toBe(trigger);
  });

  it('Tab ve Shift+Tab odağı dialog içinde döndürür', () => {
    render(<TestDialog active onClose={vi.fn()} />);
    const first = screen.getByText('first');
    const last = screen.getByText('last');
    first.focus();

    // Shift+Tab ilk öğeden sona sarar.
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);

    // Tab son öğeden ilke sarar.
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
  });

  it('odak dialog dışındayken Tab içeri çeker', () => {
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    render(<TestDialog active onClose={vi.fn()} />);
    outside.focus();

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(screen.getByText('first'));
  });
});
