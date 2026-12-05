import { useEffect, useRef, type RefObject } from 'react';

/**
 * Modal/dialog davranışı sözleşmesi (Wave C):
 * - Esc ile kapatma (varsa onClose)
 * - Tab odağını dialog içinde tutma (focus trap)
 * - Açılışta ilk odaklanabilir öğeye odaklanma
 * - Kapanışta odağı açan öğeye geri verme
 * - Body scroll kilidi
 *
 * Kullanım: panel öğesine `ref` + `role="dialog" aria-modal="true"` verin,
 * `active` olarak dialogun açık olma durumunu geçirin. Hook bileşen içinde
 * (erken return'lerden önce) çağrılmalı; `active` false iken etkisizdir.
 *
 * Z-index sözleşmesi: sayfa modalları z-50, tam ekran sayfalar (KÖŞE)
 * z-[70], kritik/üst katmanlar (arama, toast) z-[100]+ kullanır.
 */
export function useDialogA11y(
  ref: RefObject<HTMLElement | null>,
  options: { active?: boolean; onClose?: () => void } = {}
): void {
  const { active = true, onClose } = options;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = (): HTMLElement[] =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => node.offsetParent !== null || node === document.activeElement);

    const raf = window.requestAnimationFrame(() => {
      const first = focusable()[0];
      (first ?? el).focus?.();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        el.focus?.();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [active, ref]);
}
