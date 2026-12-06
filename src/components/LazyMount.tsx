import React, { type ReactNode } from 'react';
import { useInViewOnce } from '../hooks/useInViewOnce';

/**
 * Çocukları ilk kez görünür olunca mount eder (ağ isteği/render erteleme).
 * `fallback` verilmezse görünür olana kadar boş alan bırakır; yükseklik
 * kaymasını önlemek için kritik bölümlerde fallback iskeleti geçin.
 */
export const LazyMount: React.FC<{
  children: ReactNode;
  fallback?: ReactNode;
  rootMargin?: string;
}> = ({ children, fallback = null, rootMargin }) => {
  const { ref, inView } = useInViewOnce<HTMLDivElement>(rootMargin);
  return <div ref={ref}>{inView ? children : fallback}</div>;
};
