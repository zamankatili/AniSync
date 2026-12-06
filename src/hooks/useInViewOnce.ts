import { useEffect, useRef, useState } from 'react';

/**
 * Öğe ilk kez viewport'a (rootMargin payıyla) girince `true` olur ve öyle kalır.
 * Ağ isteği / ağır bölüm mount'unu ertelemek için kullanılır.
 */
export function useInViewOnce<T extends HTMLElement>(rootMargin = '400px') {
  const ref = useRef<T | null>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [rootMargin]);

  return { ref, inView };
}
