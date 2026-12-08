import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

/**
 * Tek görsel dil: 24×24 kutu, 2.5 stroke, yuvarlak uç/köşe, currentColor.
 *
 * Neden lucide kompozisyonu değil de kendi ince çizgi setimiz?
 * - Durumlar arasında gövde (hoparlör) paylaşılır; yalnızca dalga/çarpı/çubuk
 *   eklenir. Farklı lucide ikonlarını birleştirmek gövde geometrisini
 *   durumdan duruma değiştirir ve hizasızlık yaratırdı.
 * - Ekolayzır ve zil+nokta gibi parçaların lucide'de tek karşılığı yok;
 *   birden çok import + sarmalayıcı yerine tek SVG daha tutarlı.
 * - Tek strokeWidth (2.5) ve tek viewBox tüm sette garanti edilir.
 */
export type SoundIconState = 'on' | 'off' | 'playing' | 'muted' | 'notification';

export interface SoundStateIconProps {
  /** Çizilecek ses durumu. Çalışma zamanında bilinmeyen değer 'off'a düşer. */
  state: SoundIconState;
  /** Karenin kenarı (px). viewBox her zaman 24×24 kalır. Varsayılan 16. */
  size?: number;
  className?: string;
  /**
   * Yalnızca 'playing' için anlamlı: ekolayzır animasyonunu çalıştırır.
   * 'playing' varsayılanı true'dur; diğer durumlarda yok sayılır.
   */
  animated?: boolean;
  /**
   * Opsiyonel erişilebilir ad. Verilmezse ikon dekoratiftir (aria-hidden).
   * Etkileşimli sarmalayıcı butonun aria-label'ı çağıran tarafından verilir.
   */
  title?: string;
}

const KNOWN_STATES: readonly SoundIconState[] = [
  'on',
  'off',
  'playing',
  'muted',
  'notification',
];

/** Ekolayzır çubukları: taban çizgisi 20, üstten yüksekliğe göre çizilir. */
const EQ_BASELINE = 20;
const EQ_BAR_WIDTH = 3;
const EQ_BARS = [
  { x: 3, height: 9 },
  { x: 8, height: 15 },
  { x: 13, height: 7 },
  { x: 18, height: 12 },
] as const;

/** 'on', 'off' ve 'muted' aynı hoparlör gövdesini paylaşır. */
function SpeakerGlyph() {
  return <path d="M11 5 6 9H3v6h3l5 4V5Z" />;
}

function glyphFor(state: SoundIconState, equalizerAnimated: boolean): ReactNode {
  switch (state) {
    case 'on':
      return (
        <>
          <SpeakerGlyph />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </>
      );
    case 'muted':
      return (
        <>
          <SpeakerGlyph />
          <path d="M21 8 15 16" />
        </>
      );
    case 'notification':
      return (
        <>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
          <circle cx="19" cy="5" r="2.5" fill="currentColor" stroke="none" />
        </>
      );
    case 'playing':
      return (
        <>
          {EQ_BARS.map((bar, index) => (
            <rect
              key={bar.x}
              x={bar.x}
              y={EQ_BASELINE - bar.height}
              width={EQ_BAR_WIDTH}
              height={bar.height}
              rx={EQ_BAR_WIDTH / 2}
              fill="currentColor"
              stroke="none"
              className={equalizerAnimated ? `sound-eq-bar sound-eq-bar-${index + 1}` : undefined}
            />
          ))}
        </>
      );
    case 'off':
    default:
      return (
        <>
          <SpeakerGlyph />
          <path d="m16 9 5 6" />
          <path d="m21 9-5 6" />
        </>
      );
  }
}

export function SoundStateIcon({
  state,
  size = 16,
  className,
  animated,
  title,
}: SoundStateIconProps) {
  const safeState: SoundIconState = KNOWN_STATES.includes(state) ? state : 'off';
  const equalizerAnimated = safeState === 'playing' && (animated ?? true);
  const labelled = typeof title === 'string' && title.length > 0;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      aria-label={labelled ? title : undefined}
      data-state={safeState}
      data-animated={safeState === 'playing' ? (equalizerAnimated ? 'true' : 'false') : undefined}
      className={cn('shrink-0', className)}
    >
      {labelled ? <title>{title}</title> : null}
      {glyphFor(safeState, equalizerAnimated)}
    </svg>
  );
}
