import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, MessageSquare, Sparkles, Star, X } from 'lucide-react';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { localizeGenres } from '../lib/genreNames';
import { getSafeImageUrl } from '../lib/utils';
import { normalizeMediaStatus, type UnifiedMedia } from '../types/unified';
import { ChibiMascot } from './ChibiMascot';

interface DailyPickModalProps {
  open: boolean;
  anime: UnifiedMedia | null;
  personalized: boolean;
  onClose: () => void;
  onViewDetails: () => void;
  onDiscuss: () => void;
}

export const DailyPickModal: React.FC<DailyPickModalProps> = ({
  open,
  anime,
  personalized,
  onClose,
  onViewDetails,
  onDiscuss,
}) => {
  const { t } = useAppTranslation();
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  if (!anime) return null;

  const title = anime.title.english || anime.title.romaji || anime.displayTitle;
  const genres = localizeGenres(anime.genres ?? []).slice(0, 3).join(', ');
  const score = anime.averageScore != null ? (anime.averageScore / 10).toFixed(1) : '—';

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />

          <motion.section
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="daily-pick-title"
            className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto neo-surface-light text-black"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-4 border-black bg-rose-600 px-4 py-3 text-white">
              <div className="flex min-w-0 items-center gap-2">
                <ChibiMascot className="h-10 w-10 shrink-0" />
                <p className="truncate font-black uppercase tracking-widest text-sm">
                  {t('daily_pick')}
                  {personalized ? ` · ${t('picks_personalized')}` : ''}
                </p>
              </div>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={t('close')}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-2 border-white bg-black text-white transition-colors hover:bg-white hover:text-black"
              >
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            <div className="p-5 md:p-6">
              <h2 id="daily-pick-title" lang="en" className="mb-2 text-2xl font-black uppercase tracking-tight md:text-3xl">
                {title}
              </h2>
              <p lang="en" className="mb-5 line-clamp-3 text-sm font-bold leading-relaxed text-neutral-700">
                {anime.synopsis}
              </p>

              <div className="flex gap-4 border-2 border-black bg-black p-4">
                <img
                  src={getSafeImageUrl(anime.cover?.large ?? anime.cover?.medium)}
                  alt={anime.displayTitle}
                  className="h-28 w-20 shrink-0 border-2 border-white object-cover"
                  referrerPolicy="no-referrer"
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="flex min-w-0 flex-col justify-center">
                  <div lang="en" className="mb-1 font-black uppercase tracking-wider text-white">
                    {anime.displayTitle}
                  </div>
                  <div lang="en" className="text-xs font-bold uppercase text-neutral-300">
                    {genres} • {anime.episodes ?? '—'} {t('episodes')}
                  </div>
                  <div className="mt-2 flex items-center gap-1 text-sm font-black text-rose-400">
                    <Star size={16} strokeWidth={2.5} fill="currentColor" /> {score}
                  </div>
                  {normalizeMediaStatus(anime.status) === 'finished' && (
                    <span className="mt-2 inline-block self-start border border-emerald-300 bg-emerald-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-black">
                      {t('status_finished')}
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onViewDetails}
                  className="flex min-h-[44px] items-center gap-2 border-2 border-black bg-black px-4 py-2 font-black uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-black"
                >
                  <ChevronRight size={18} strokeWidth={2.5} /> {t('view_details')}
                </button>
                <button
                  type="button"
                  onClick={onDiscuss}
                  className="flex min-h-[44px] items-center gap-2 border-2 border-black bg-amber-300 px-4 py-2 font-black uppercase tracking-wider text-black transition-colors hover:bg-white"
                >
                  <MessageSquare size={18} strokeWidth={2.5} /> {t('join_discussion')}
                </button>
              </div>
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
};
