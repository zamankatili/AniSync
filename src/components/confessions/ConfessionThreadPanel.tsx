import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import {
  Flag,
  Ghost,
  Heart,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  Share2,
  X,
  Zap,
  Hand,
} from 'lucide-react';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { cn } from '../../lib/utils';
import {
  CONFESSION_COMMENT_MAX,
  CONFESSION_PALETTES,
  getConfessionCommentCount,
  type ConfessionComment,
  type ConfessionNote,
  type ConfessionReaction,
  type ConfessionReactionState,
} from '../../data/confessions';
import { formatRelativeTime } from '../../lib/relativeTime';

interface Props {
  note: ConfessionNote;
  /** Paylaşımlı notlarda yorumlar alt koleksiyondan gelir; örnekler kendi yorumlarını taşır. */
  comments?: ConfessionComment[];
  reactions: ConfessionReactionState;
  likedCommentIds?: ReadonlySet<string>;
  commentsLoading?: boolean;
  commentsError?: string | null;
  onRetryComments?: () => void;
  reacting?: ConfessionReaction | null;
  likingCommentId?: string | null;
  commenting?: boolean;
  reporting?: boolean;
  onClose: () => void;
  onReact: (noteId: string, reaction: ConfessionReaction) => void;
  onLikeComment: (noteId: string, commentId: string) => void;
  onAddComment: (noteId: string, text: string) => Promise<boolean>;
  onReport: () => void;
  onShare: () => void;
}

/** Sağdan açılan dedikodu çekmecesi (mobilde alttan açılan panel). */
export function ConfessionThreadPanel({
  note,
  comments,
  reactions,
  likedCommentIds,
  commentsLoading = false,
  commentsError = null,
  onRetryComments,
  reacting = null,
  likingCommentId = null,
  commenting = false,
  reporting = false,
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
  const [commentError, setCommentError] = useState<string | null>(null);
  const palette = CONFESSION_PALETTES[note.color];
  const trimmed = comment.trim();
  const isSample = note.seed === true;
  const visibleComments = comments ?? note.comments;
  const commentCount = isSample ? visibleComments.length : getConfessionCommentCount(note);

  useEffect(() => {
    setCommentError(null);
  }, [note.id]);

  const noteStyle: CSSProperties = {
    backgroundColor: palette.paper,
    color: palette.ink,
    backgroundImage: `repeating-linear-gradient(0deg, transparent 0px, transparent 23px, ${palette.line} 23px, ${palette.line} 24px)`,
  };

  const handleSubmit = async () => {
    if (!trimmed || commenting || isSample) return;
    setCommentError(null);
    const ok = await onAddComment(note.id, trimmed);
    if (ok) {
      setComment('');
      setCommentError(null);
    } else {
      setCommentError(t('confession_error_unknown'));
    }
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
                {commentCount}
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

          {isSample && (
            <p className="mt-3 border-2 border-dashed border-white/15 px-3 py-2 text-[10px] font-bold leading-snug text-neutral-400">
              {t('confession_demo_readonly')}
            </p>
          )}

          <div className="mt-3 grid grid-cols-3 gap-2">
            <ReactionButton
              icon={<Heart size={15} strokeWidth={2.75} />}
              label={t('confession_heart')}
              count={note.hearts}
              active={reactions.hearts}
              disabled={isSample || reacting !== null}
              onClick={() => onReact(note.id, 'hearts')}
            />
            <ReactionButton
              icon={<Zap size={15} strokeWidth={2.75} />}
              label={t('confession_gasp')}
              count={note.gasps}
              active={reactions.gasps}
              disabled={isSample || reacting !== null}
              onClick={() => onReact(note.id, 'gasps')}
            />
            <ReactionButton
              icon={<Hand size={15} strokeWidth={2.75} />}
              label={t('confession_same')}
              count={note.same}
              active={reactions.same}
              disabled={isSample || reacting !== null}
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
                disabled={reporting}
                aria-label={t('confession_report')}
                title={t('confession_report')}
                className="flex h-11 w-11 items-center justify-center border border-white/20 text-neutral-300 transition-colors hover:border-rose-400 hover:text-rose-400 disabled:opacity-40"
              >
                {reporting ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Flag size={14} strokeWidth={2.5} />}
              </button>
            </div>
          </div>

          {!isSample && commentsLoading && visibleComments.length === 0 ? (
            <div className="mt-3 flex items-center justify-center gap-2 border-2 border-dashed border-white/15 px-4 py-10 text-center font-mono text-[10px] font-black uppercase tracking-widest text-neutral-400">
              <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              {t('confession_comments_loading')}
            </div>
          ) : !isSample && commentsError && visibleComments.length === 0 ? (
            <div className="mt-3 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-rose-500/40 px-4 py-8 text-center">
              <p className="max-w-[260px] text-[11px] font-bold leading-snug text-rose-300">{commentsError}</p>
              {onRetryComments && (
                <button
                  type="button"
                  onClick={onRetryComments}
                  className="inline-flex min-h-[44px] items-center gap-1.5 border-2 border-white/30 px-3 font-mono text-[9px] font-black uppercase tracking-widest text-neutral-200 transition-colors hover:border-white hover:bg-white hover:text-black"
                >
                  <RotateCcw size={12} strokeWidth={3} aria-hidden="true" />
                  {t('confession_retry')}
                </button>
              )}
            </div>
          ) : visibleComments.length === 0 ? (
            <div className="mt-3 flex flex-col items-center justify-center border-2 border-dashed border-white/15 px-4 py-10 text-center">
              <MessageCircle size={26} strokeWidth={1.8} className="text-neutral-600" aria-hidden="true" />
              <p className="mt-2 max-w-[240px] text-[11px] font-bold leading-snug text-neutral-400">
                {t('confession_comment_empty')}
              </p>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {visibleComments.map((item) => {
                const liked = likedCommentIds?.has(item.id) ?? false;
                return (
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
                    <p className="mt-2 break-words text-[13px] font-semibold leading-snug text-neutral-100">{item.text}</p>
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onLikeComment(note.id, item.id)}
                        disabled={isSample || likingCommentId === item.id}
                        aria-pressed={liked}
                        aria-label={`${t('confession_heart')} (${item.likes})`}
                        className={cn(
                          'flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 border px-2 font-mono text-[9px] font-black transition-colors disabled:opacity-40',
                          liked
                            ? 'border-rose-400 text-rose-300'
                            : 'border-white/15 text-neutral-400 hover:border-rose-400 hover:text-rose-300',
                        )}
                      >
                        {likingCommentId === item.id ? (
                          <Loader2 size={11} className="animate-spin" aria-hidden="true" />
                        ) : (
                          <Heart size={11} strokeWidth={2.75} className={cn(liked && 'fill-rose-500')} aria-hidden="true" />
                        )}
                        {item.likes}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {!isSample && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void handleSubmit();
            }}
            className="safe-area-bottom shrink-0 border-t-2 border-white/15 bg-black p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                rows={2}
                maxLength={CONFESSION_COMMENT_MAX}
                disabled={commenting}
                placeholder={t('confession_comment_placeholder')}
                aria-label={t('confession_comment_placeholder')}
                className="min-h-[48px] flex-1 resize-none border-2 border-white/25 bg-white/5 px-3 py-2 text-sm font-semibold text-white placeholder-neutral-500 outline-none transition-colors focus:border-rose-500 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!trimmed || commenting}
                className="flex min-h-[48px] shrink-0 items-center gap-1.5 border-2 border-white bg-white px-3 text-[9px] font-black uppercase tracking-widest text-black transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
              >
                {commenting ? (
                  <Loader2 size={13} className="animate-spin" aria-hidden="true" />
                ) : (
                  <Send size={13} strokeWidth={3} aria-hidden="true" />
                )}
                {t('confession_comment_send')}
              </button>
            </div>
            {commentError && (
              <p role="alert" className="mt-2 text-[10px] font-bold text-rose-300">
                {commentError}
              </p>
            )}
          </form>
        )}
      </motion.div>
    </>
  );
}

function ReactionButton({
  icon,
  label,
  count,
  active,
  disabled,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count: number;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={`${label} (${count})`}
      className={cn(
        'flex min-h-[52px] flex-col items-center justify-center gap-1 border-2 px-1 py-1.5 transition-colors active:scale-95 disabled:opacity-50',
        active
          ? 'border-rose-500 bg-rose-600/20 text-rose-200'
          : 'border-white/15 bg-white/[0.03] text-neutral-300 hover:border-white/50 hover:bg-white/10',
      )}
    >
      <span className={cn(active ? 'text-rose-300' : 'text-neutral-300')}>{icon}</span>
      <span className="max-w-full truncate text-[8px] font-black uppercase tracking-wider text-neutral-400">{label}</span>
      <span className="font-mono text-[10px] font-black text-white">{count}</span>
    </button>
  );
}
