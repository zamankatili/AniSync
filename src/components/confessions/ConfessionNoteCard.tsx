import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { Ghost, Heart, MessageCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { CONFESSION_PALETTES, getConfessionCommentCount, type ConfessionNote } from '../../data/confessions';

export interface NoteLayout {
  left: string;
  top: number;
  width: string;
  rotate: number;
  zIndex: number;
}

interface Props {
  note: ConfessionNote;
  index: number;
  layout: NoteLayout;
  offset: { x: number; y: number };
  topicLabel: string;
  timeLabel: string;
  hotLabel: string;
  demoLabel: string;
  openLabel: string;
  heartLabel: string;
  heartDisabled?: boolean;
  onOpen: (id: string) => void;
  onHeart: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
}

/**
 * Tek bir itiraf notu.
 *
 * - Not, panonun üzerinde mutlak konumlanır (layout dışarıdan gelir).
 * - Masaüstünde fare ile sürüklenebilir; dokunmatikte sayfa kaydırması bozulmaz.
 * - Tıklama, tüm notu kaplayan görünmez buton üzerinden dedikodu panelini açar.
 * - Kalp butonu ayrı bir etkileşim katmanıdır; notu açmaz.
 */
export function ConfessionNoteCard({
  note,
  index,
  layout,
  offset,
  topicLabel,
  timeLabel,
  hotLabel,
  demoLabel,
  openLabel,
  heartLabel,
  heartDisabled = false,
  onOpen,
  onHeart,
  onMove,
}: Props) {
  const palette = CONFESSION_PALETTES[note.color];
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ startX: number; startY: number; baseX: number; baseY: number } | null>(null);
  const movedRef = useRef(false);
  const suppressClickRef = useRef(false);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      baseX: offset.x,
      baseY: offset.y,
    };
    movedRef.current = false;
    setDragging(true);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture desteklenmiyorsa sürükleme yine de window üzerinden çalışır.
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (Math.abs(deltaX) + Math.abs(deltaY) > 4) movedRef.current = true;
    if (movedRef.current) onMove(note.id, drag.baseX + deltaX, drag.baseY + deltaY);
  };

  const endDrag = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Pointer zaten bırakılmış olabilir.
    }
    if (movedRef.current) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    movedRef.current = false;
  };

  const handleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onOpen(note.id);
  };

  const noteStyle: CSSProperties = {
    backgroundColor: palette.paper,
    color: palette.ink,
    backgroundImage: `repeating-linear-gradient(0deg, transparent 0px, transparent 23px, ${palette.line} 23px, ${palette.line} 24px)`,
    '--note-rotate': `${layout.rotate}deg`,
    '--note-x': `${offset.x}px`,
    '--note-y': `${offset.y}px`,
    '--note-z': layout.zIndex,
  } as CSSProperties;

  return (
    <div
      className="absolute transition-[left,top] duration-300 ease-out [z-index:var(--note-z)] hover:[z-index:60] focus-within:[z-index:60]"
      style={{
        left: layout.left,
        top: layout.top,
        width: layout.width,
        zIndex: dragging ? 60 : undefined,
      }}
    >
      <div
        className={cn(
          'relative border-2 border-black p-3.5 pb-3 pt-6 shadow-[6px_6px_0_0_rgba(0,0,0,0.55)] transition-transform duration-200 motion-reduce:transition-none [transform:translate3d(var(--note-x,0px),var(--note-y,0px),0)_rotate(var(--note-rotate,0deg))]',
          !dragging &&
            'hover:[transform:translate3d(var(--note-x,0px),var(--note-y,0px),0)_rotate(0deg)_scale(1.025)] focus-within:[transform:translate3d(var(--note-x,0px),var(--note-y,0px),0)_rotate(0deg)_scale(1.025)]',
          dragging &&
            'transition-none [transform:translate3d(var(--note-x,0px),var(--note-y,0px),0)_rotate(0deg)_scale(1.02)]',
        )}
        style={noteStyle}
      >
        {index % 3 === 0 ? (
          <span
            aria-hidden="true"
            className="absolute -top-2.5 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-black bg-rose-500 shadow-[2px_2px_0_rgba(0,0,0,0.7)]"
          >
            <span className="absolute left-1 top-0.5 h-1 w-1 rounded-full bg-white/80" />
          </span>
        ) : (
          <span
            aria-hidden="true"
            className="absolute -top-2 left-1/2 h-5 w-16 -translate-x-1/2 -rotate-2 border border-black/10"
            style={{ backgroundColor: palette.tape }}
          />
        )}

        {note.hot && (
          <span className="absolute -right-2 -top-2 rotate-6 border-2 border-black bg-rose-600 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-widest text-white shadow-[2px_2px_0_#000]">
            {hotLabel}
          </span>
        )}

        <button
          type="button"
          aria-label={`${openLabel}. ${topicLabel}. ${note.text}`}
          onClick={handleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute inset-0 z-0 cursor-grab focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-600 focus-visible:ring-offset-0 active:cursor-grabbing"
        />

        <div aria-hidden="true" className="pointer-events-none relative z-10 select-none">
          <div className="flex items-start justify-between gap-2">
            <span className="flex flex-wrap items-center gap-1">
              <span className="border border-black/40 bg-black/5 px-1.5 py-0.5 font-mono text-[8px] font-black uppercase tracking-[0.16em]">
                {topicLabel}
              </span>
              {note.seed && (
                <span className="border border-black/60 bg-black px-1.5 py-0.5 font-mono text-[8px] font-black uppercase tracking-[0.16em] text-white">
                  {demoLabel}
                </span>
              )}
            </span>
            <span className="shrink-0 font-mono text-[8px] font-bold uppercase tracking-wide opacity-60">
              {timeLabel}
            </span>
          </div>

          <p className="mt-2 line-clamp-6 break-words text-[12.5px] font-bold leading-[1.35] md:text-[13.5px]">
            {note.text}
          </p>

          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 h-4 w-4"
            style={{ background: 'linear-gradient(135deg, transparent 50%, rgba(0,0,0,0.16) 50%)' }}
          />
        </div>

        <div className="relative z-10 mt-3 flex items-center justify-between gap-2 border-t border-black/20 pt-2">
          <span
            aria-hidden="true"
            className="flex min-w-0 items-center gap-1 font-mono text-[8px] font-black uppercase tracking-wide opacity-70"
          >
            <Ghost size={10} strokeWidth={2.75} className="shrink-0" />
            <span className="truncate">{note.author}</span>
          </span>

          <span className="flex shrink-0 items-center gap-2.5 font-mono text-[9px] font-black">
            <span
              className="flex items-center gap-1 opacity-70"
              title={`${getConfessionCommentCount(note)}`}
            >
              <MessageCircle size={12} strokeWidth={2.75} aria-hidden="true" />
              <span aria-hidden="true">{getConfessionCommentCount(note)}</span>
            </span>
            <button
              type="button"
              disabled={heartDisabled}
              aria-label={`${heartLabel} (${note.hearts})`}
              onClick={(event) => {
                event.stopPropagation();
                onHeart(note.id);
              }}
              className="pointer-events-auto -my-2.5 -mr-1 flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-sm px-1 transition-transform hover:scale-110 active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
            >
              <Heart size={12} strokeWidth={2.75} className="fill-rose-600 text-rose-700" aria-hidden="true" />
              <span aria-hidden="true">{note.hearts}</span>
            </button>
          </span>
        </div>
      </div>
    </div>
  );
}
