import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Flag, Ghost, Heart, MessageCircle, Send, Share2, X, Zap, Hand } from 'lucide-react';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { cn } from '../../lib/utils';
import { CONFESSION_PALETTES, type ConfessionNote } from '../../data/confessions';
import { formatRelativeTime } from '../../lib/relativeTime';

export type ConfessionReaction = 'hearts' | 'gasps' | 'same';

interface Props {
  note: ConfessionNote;
  onClose: () => void;
  onReact: (noteId: string, reaction: ConfessionReaction) => void;
  onLikeComment: (noteId: string, commentId: string) => void;
  onAddComment: (noteId: string, text: string) => void;
  onReport: () => void;
  onShare: () => void;
}

/** Sağdan açılan dedikodu çekmecesi (mobilde alttan açılan panel). */
export function ConfessionThreadPanel({
  note,
  onClose,
  onReact,
  onLikeComment,
  onAddComment,
  onReport,
  onShare,
}: Props) {
  const { t, currentLang } = useAppTranslation();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: true, onClose });

  const [comment, setComment] = useState('');
  const palette = CONFESSION_PALETTES[note.color];
  const trimmed = comment.trim();

  const noteStyle: CSSProperties = {
    backgroundColor: palette.paper,
    color: palette.ink,
    backgroundImage: `repeating-linear-gradient(0deg, transparent 0px, transparent 23px, ${palette.line} 23px, ${palette.line} 24px)`,
  };

  return (
    <>
      <motion.button
        type="button"
        aria-label={t('confession_close')}
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[80] cursor-default bg-black/80 backdrop-blur-sm"
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confession-thread-title"
        tabIndex={-1}
        initial={isDesktop ? { x: '100%' } : { y: '100%' }}
        animate={isDesktop ? { x: 0 } : { y: 0 }}
        exit={isDesktop ? { x: '100%' } : { y: '100%' }}
        transition={{ type: 'spring', damping: 33, stiffness: 330 }}
        className={cn(
          'fixed z-[81] flex flex-col overflow-hidden border-white bg-[#080808] text-white shadow-2xl outline-none',
          isDesktop
            ? 'inset-y-0 right-0 w-full max-w-[560px] border-l-4'
            : 'inset-x-0 bottom-0 top-[6dvh] border-t-4',
        )}
      >
        <header className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-white/15 bg-black p-4">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 font-mono text-[9px] font-black uppercase tracking-[0.25em] text-rose-400">
              <MessageCircle size={11} strokeWidth={3} aria-hidden="true" />
              {t('confession_comments_title')}
            </p>
            <h2 id="confession-thread-title" className="mt-1 flex flex-wrap items-baseline gap-2 text-xl font-black uppercase leading-none tracking-tighter">
              {t('confession_comments')}
              <span className="border border-white/30 px-1.5 py-0.5 font-mono text-[10px] font-black text-neutral-300">
                {note.comments.length}
              </span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('confession_close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-white/30 transition-colors hover:border-white hover:bg-white hover:text-black"
          >
            <X size={18} strokeWidth={3} />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
          <article className="relative border-2 border-black p-4 pt-6 shadow-[6px_6px_0_0_rgba(255,255,255,0.18)]" style={noteStyle}>
            <span
              aria-hidden="true"
              className="absolute -top-2 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-1 border border-black/10"
              style={{ backgroundColor: palette.tape }}
            />
            <div className="flex items-center justify-between gap-2 font-mono text-[8px] font-black uppercase tracking-widest">
              <span className="flex flex-wrap items-center gap-1">
                <span className="border border-black/40 bg-black/5 px-1.5 py-0.5">
                  {t(`confession_filter_${note.topic}`)}
                </span>
                {note.seed && (
                  <span className="border border-black/60 bg-black px-1.5 py-0.5 text-white">
                    {t('confession_demo_label')}
                  </span>
                )}
              </span>
              <span className="opacity-60">{formatRelativeTime(note.createdAt, currentLang)}</span>
            </div>
            <p className="mt-2.5 text-[14px] font-bold leading-snug sm:text-[15px]">{note.text}</p>
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-black/20 pt-2 font-mono text-[9px] font-black uppercase tracking-wide">
              <span className="flex min-w-0 items-center gap-1 opacity-70">
                <Ghost size={11} strokeWidth={2.75} aria-hidden="true" />
                <span className="truncate">{note.author}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <Heart size={11} strokeWidth={2.75} className="fill-rose-600 text-rose-700" aria-hidden="true" />
                {note.hearts}
              </span>
            </div>
          </article>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <ReactionButton
              icon={<Heart size={15} strokeWidth={2.75} />}
              label={t('confession_heart')}
              count={note.hearts}
              onClick={() => onReact(note.id, 'hearts')}
            />
            <ReactionButton
              icon={<Zap size={15} strokeWidth={2.75} />}
              label={t('confession_gasp')}
              count={note.gasps}
              onClick={() => onReact(note.id, 'gasps')}
            />
            <ReactionButton
              icon={<Hand size={15} strokeWidth={2.75} />}
              label={t('confession_same')}
              count={note.same}
              onClick={() => onReact(note.id, 'same')}
            />
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-mono text-[10px] font-black uppercase tracking-[0.2em] text-neutral-400">
              <span className="h-1.5 w-1.5 bg-rose-500" aria-hidden="true" />
              {t('confession_comments')}
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onShare}
                aria-label={t('confession_share')}
                title={t('confession_share')}
                className="flex h-11 w-11 items-center justify-center border border-white/20 text-neutral-300 transition-colors hover:border-white hover:text-white"
              >
                <Share2 size={14} strokeWidth={2.5} />
              </button>
              <button
                type="button"
                onClick={onReport}
                aria-label={t('confession_report')}
                title={t('confession_report')}
                className="flex h-11 w-11 items-center justify-center border border-white/20 text-neutral-300 transition-colors hover:border-rose-400 hover:text-rose-400"
              >
                <Flag size={14} strokeWidth={2.5} />
              </button>
            </div>
          </div>

          {note.comments.length === 0 ? (
            <div className="mt-3 flex flex-col items-center justify-center border-2 border-dashed border-white/15 px-4 py-10 text-center">
              <MessageCircle size={26} strokeWidth={1.8} className="text-neutral-600" aria-hidden="true" />
              <p className="mt-2 max-w-[240px] text-[11px] font-bold leading-snug text-neutral-400">
                {t('confession_comment_empty')}
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {note.comments.map((item) => (
                <article key={item.id} className="border-2 border-white/12 bg-white/[0.035] p-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-white/25 bg-white/10 font-mono text-[9px] font-black uppercase text-neutral-200">
                      {item.author.slice(0, 2)}
                    </span>
                    <span className="min-w-0 truncate font-mono text-[9px] font-black uppercase tracking-wider text-neutral-300">
                      @{item.author}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[8px] font-bold uppercase tracking-wide text-neutral-500">
                      {formatRelativeTime(item.createdAt, currentLang)}
                    </span>
                  </div>
                  <p className="mt-2 text-[13px] font-semibold leading-snug text-neutral-100">{item.text}</p>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onLikeComment(note.id, item.id)}
                      aria-label={`${t('confession_heart')} (${item.likes})`}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border border-white/15 px-2 font-mono text-[9px] font-black text-neutral-400 transition-colors hover:border-rose-400 hover:text-rose-300"
                    >
                      <Heart size={11} strokeWidth={2.75} aria-hidden="true" />
                      {item.likes}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!trimmed) return;
            onAddComment(note.id, trimmed);
            setComment('');
          }}
          className="safe-area-bottom shrink-0 border-t-2 border-white/15 bg-black p-3"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              rows={2}
              maxLength={240}
              placeholder={t('confession_comment_placeholder')}
              aria-label={t('confession_comment_placeholder')}
              className="min-h-[48px] flex-1 resize-none border-2 border-white/25 bg-white/5 px-3 py-2 text-sm font-semibold text-white placeholder-neutral-500 outline-none transition-colors focus:border-rose-500"
            />
            <button
              type="submit"
              disabled={!trimmed}
              className="flex min-h-[48px] shrink-0 items-center gap-1.5 border-2 border-white bg-white px-3 text-[9px] font-black uppercase tracking-widest text-black transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              <Send size={13} strokeWidth={3} aria-hidden="true" />
              {t('confession_comment_send')}
            </button>
          </div>
        </form>
      </motion.div>
    </>
  );
}

function ReactionButton({
  icon,
  label,
  count,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} (${count})`}
      className="flex min-h-[52px] flex-col items-center justify-center gap-1 border-2 border-white/15 bg-white/[0.03] px-1 py-1.5 transition-colors hover:border-white/50 hover:bg-white/10 active:scale-95"
    >
      <span className="text-neutral-300">{icon}</span>
      <span className="max-w-full truncate text-[8px] font-black uppercase tracking-wider text-neutral-400">{label}</span>
      <span className="font-mono text-[10px] font-black text-white">{count}</span>
    </button>
  );
}
