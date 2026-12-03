import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BookOpen, Compass, Sparkles, Users, X, ChevronRight, ChevronLeft, ArrowUpRight } from 'lucide-react';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useHowItWorksStore } from '../store/useHowItWorksStore';

type Step = {
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  titleKey: string;
  descKey: string;
  accent: string;
  to?: string;
  actionKey?: string;
  menuHintKey?: string;
};

const STEPS: Step[] = [
  {
    icon: Sparkles,
    titleKey: 'how_it_works_step1_title',
    descKey: 'how_it_works_step1_desc',
    accent: 'bg-rose-600 text-white',
  },
  {
    icon: Compass,
    titleKey: 'how_it_works_step2_title',
    descKey: 'how_it_works_step2_desc',
    accent: 'bg-amber-400 text-black',
    to: '/discover',
    actionKey: 'how_it_works_go_discover',
    menuHintKey: 'how_it_works_menu_discover',
  },
  {
    icon: BookOpen,
    titleKey: 'how_it_works_step3_title',
    descKey: 'how_it_works_step3_desc',
    accent: 'bg-sky-400 text-black',
    to: '/list',
    actionKey: 'how_it_works_go_list',
    menuHintKey: 'how_it_works_menu_list',
  },
  {
    icon: Users,
    titleKey: 'how_it_works_step4_title',
    descKey: 'how_it_works_step4_desc',
    accent: 'bg-emerald-400 text-black',
    to: '/',
    actionKey: 'how_it_works_go_community',
    menuHintKey: 'how_it_works_menu_community',
  },
];

export const HowItWorksModal: React.FC = () => {
  const { t } = useAppTranslation();
  const navigate = useNavigate();
  const { isOpen, close } = useHowItWorksStore();
  const [step, setStep] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setStep(0);
      return;
    }
    closeRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, close]);

  const current = STEPS[step];
  const Icon = current.icon;
  const isLast = step === STEPS.length - 1;

  const goToStepTarget = () => {
    if (!current.to) return;
    close();
    navigate(current.to);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          />
          <motion.div
            ref={dialogRef}
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="how-it-works-title"
            className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-white text-black border-4 border-black neo-shadow"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-4 border-black bg-black px-4 py-3 text-white">
              <p className="text-[10px] font-black uppercase tracking-[0.35em] text-amber-400">{t('how_it_works_badge')}</p>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                aria-label={t('close')}
                className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-2 border-white bg-black text-white transition-colors hover:bg-white hover:text-black"
              >
                <X size={20} strokeWidth={3} />
              </button>
            </div>

            <div className="p-5 md:p-6">
              <div className="flex items-center gap-2 mb-5" aria-hidden="true">
                {STEPS.map((_, i) => (
                  <div key={i} className={`h-2 flex-1 border border-black ${i <= step ? 'bg-amber-400' : 'bg-neutral-200'}`} />
                ))}
              </div>

              <div className={`w-14 h-14 border-4 border-black flex items-center justify-center mb-4 neo-shadow ${current.accent}`}>
                <Icon size={28} strokeWidth={2.5} />
              </div>

              <h2 id="how-it-works-title" className="text-2xl md:text-3xl font-black uppercase tracking-tight mb-3">
                {t(current.titleKey)}
              </h2>
              <p className="text-sm md:text-base font-bold leading-relaxed text-neutral-700 mb-4">
                {t(current.descKey)}
              </p>

              {current.menuHintKey && (
                <div className="mb-6 border-2 border-black bg-amber-50 p-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-neutral-600 mb-1">
                    {t('how_it_works_menu_label')}
                  </p>
                  <p className="text-xs font-bold uppercase tracking-wide text-black">
                    {t(current.menuHintKey)}
                  </p>
                </div>
              )}

              {current.to && current.actionKey && (
                <button
                  type="button"
                  onClick={goToStepTarget}
                  className="mb-6 w-full min-h-[44px] px-4 py-2 border-2 border-black bg-white text-black font-black uppercase tracking-wider text-xs flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors"
                >
                  {t(current.actionKey)} <ArrowUpRight size={16} strokeWidth={3} />
                </button>
              )}

              <div className="flex flex-wrap gap-3 justify-between items-center">
                <button
                  type="button"
                  onClick={close}
                  className="min-h-[44px] px-4 py-2 font-black uppercase tracking-wider text-xs text-neutral-500 hover:text-black transition-colors"
                >
                  {t('how_it_works_skip')}
                </button>
                <div className="flex gap-2">
                  {step > 0 && (
                    <button
                      type="button"
                      onClick={() => setStep((s) => s - 1)}
                      className="min-h-[44px] px-4 py-2 border-2 border-black bg-white text-black font-black uppercase tracking-wider text-xs flex items-center gap-1 hover:bg-neutral-100"
                    >
                      <ChevronLeft size={16} strokeWidth={3} /> {t('back')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (isLast ? close() : setStep((s) => s + 1))}
                    className="min-h-[44px] px-4 py-2 border-2 border-black bg-black text-white font-black uppercase tracking-wider text-xs flex items-center gap-1 hover:bg-amber-400 hover:text-black transition-colors"
                  >
                    {isLast ? t('how_it_works_done') : t('next')}
                    {!isLast && <ChevronRight size={16} strokeWidth={3} />}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
