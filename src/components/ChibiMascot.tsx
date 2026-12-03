import React from 'react';

interface ChibiMascotProps {
  className?: string;
}

/** Basit, lisanssız yerel chibi maskot; popup/boş durumlarda görsel sıcaklık verir. */
export const ChibiMascot: React.FC<ChibiMascotProps> = ({ className = 'w-16 h-16' }) => (
  <svg viewBox="0 0 128 128" className={className} aria-hidden="true" focusable="false">
    <rect x="18" y="62" width="92" height="52" rx="16" fill="#111827" stroke="#000" strokeWidth="4" />
    <circle cx="64" cy="46" r="34" fill="#fde68a" stroke="#000" strokeWidth="4" />
    <path d="M34 40c4-18 18-28 30-28s26 10 30 28" fill="#111827" stroke="#000" strokeWidth="4" />
    <circle cx="52" cy="48" r="5" fill="#111827" />
    <circle cx="76" cy="48" r="5" fill="#111827" />
    <path d="M54 60c4 4 16 4 20 0" fill="none" stroke="#111827" strokeWidth="4" strokeLinecap="round" />
    <circle cx="44" cy="56" r="4" fill="#fb7185" opacity="0.8" />
    <circle cx="84" cy="56" r="4" fill="#fb7185" opacity="0.8" />
    <path d="M46 84h36l-4 16H50z" fill="#f43f5e" stroke="#000" strokeWidth="4" />
    <path d="M64 84v16" stroke="#000" strokeWidth="4" />
    <circle cx="64" cy="24" r="6" fill="#f59e0b" stroke="#000" strokeWidth="3" />
  </svg>
);

export default ChibiMascot;