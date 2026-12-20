import { useEffect, useRef, type RefObject } from 'react';

/**
 * Modal/dialog davranışı sözleşmesi:
 * - Esc ile kapatma (varsa onClose) — yalnız stack'in en üst dialog'u yanıt verir
 * - Tab odağını dialog içinde tutma (focus trap; odak dışarıdaysa içeri çeker)
 * - Açılışta ilk odaklanabilir öğeye odaklanma
 * - Kapanışta odağı açan öğeye geri verme
 * - Gövde ve ana kaydırma kapsayıcısı (`main`) scroll kilidi (ref-count'lu;
 *   üst üste modallarda kilit erken açılmaz)
 *
 * Kullanım: panel öğesine `ref` + `role="dialog" aria-modal="true"` verin,
 * `active` olarak dialogun açık olma durumunu geçirin. Hook bileşen içinde
 * (erken return'lerden önce) çağrılmalı; `active` false iken etkisizdir.
 *
 * Z-index sözleşmesi: sayfa modalları z-[80] (mobil alt gezinme z-50 ve
 * "Daha fazla" çekmecesi z-[60]/[61] dahil tüm gezinme katmanlarının üstünde),
 * ilk ziyaret rehberi z-[90], arama/hata/toast z-[100]+ kullanır.
 */

const dialogStack: object[] = [];
let scrollLockCount = 0;
let previousBodyOverflow = '';
let lockedMainElements: Map<HTMLElement, string> | null = null;

function acquireScrollLock(): void {
  if (scrollLockCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Layout kaydırması body yerine `main` üzerindedir; yalnız body kilidi
    // arkadaki içeriğin kaymasına izin verir. Açılış anındaki tüm main
    // kapsayıcılarını kilitleyip önceki değerlerini kapanışta geri yükle.
    lockedMainElements = new Map();
    document.querySelectorAll<HTMLElement>('main').forEach((el) => {
      lockedMainElements!.set(el, el.style.overflow);
      el.style.overflow = 'hidden';
    });
  }
  scrollLockCount += 1;
}

function releaseScrollLock(): void {
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    lockedMainElements?.forEach((previous, el) => {
      el.style.overflow = previous;
    });
    lockedMainElements = null;
  }
}

export function useDialogA11y(
  ref: RefObject<HTMLElement | null>,
  options: { active?: boolean; onClose?: () => void } = {}
): void {
  const { active = true, onClose } = options;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const instanceRef = useRef<object | null>(null);
  if (instanceRef.current === null) {
    instanceRef.current = {};
  }

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;
    const token = instanceRef.current as object;
    dialogStack.push(token);

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    acquireScrollLock();

    const focusable = (): HTMLElement[] =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((node) => node.getClientRects().length > 0 || node === document.activeElement);

    const raf = window.requestAnimationFrame(() => {
      const first = focusable()[0];
      (first ?? el).focus?.();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      // Yalnız en üstteki dialog Esc/Tab'a yanıt verir.
      if (dialogStack[dialogStack.length - 1] !== token) return;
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
      const activeEl = document.activeElement;
      if (!(activeEl instanceof Node) || !el.contains(activeEl)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && activeEl === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeEl === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown, true);
      const idx = dialogStack.indexOf(token);
      if (idx >= 0) dialogStack.splice(idx, 1);
      releaseScrollLock();
      previouslyFocused?.focus?.();
    };
  }, [active, ref]);
}
