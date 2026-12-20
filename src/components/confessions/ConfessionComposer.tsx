import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { Check, Send, ShieldAlert, X } from 'lucide-react';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { feedback } from '../../lib/feedback';
import { cn } from '../../lib/utils';
import {
  CONFESSION_COLORS,
  CONFESSION_PALETTES,
  CONFESSION_TOPICS,
  CONFESSION_TOPIC_KEY,
  type ConfessionColor,
  type ConfessionTopic,
} from '../../data/confessions';

export interface ConfessionDraft {
  text: string;
  topic: ConfessionTopic;
  color: ConfessionColor;
}

interface Props {
  onClose: () => void;
  onSubmit: (draft: ConfessionDraft) => void;
}

/** Yeni itiraf formu — formun kendisi de renk seçimine göre bir post-it'e dönüşür. */
export function ConfessionComposer({ onClose, onSubmit }: Props) {
  const { t } = useAppTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useDialogA11y(panelRef, { onClose });

  const [text, setText] = useState('');
  const [topic, setTopic] = useState<ConfessionTopic>('secret');
  const [color, setColor] = useState<ConfessionColor>('yellow');

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  const palette = CONFESSION_PALETTES[color];
  const trimmed = text.trim();
  const canSubmit = trimmed.length >= 5;

  const panelStyle: CSSProperties = {
    backgroundColor: palette.paper,
    color: palette.ink,
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-6"
    >
      <button
        type="button"
        aria-label={t('confession_close')}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/80 backdrop-blur-sm"
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confession-compose-title"
        tabIndex={-1}
        initial={{ opacity: 0, y: 20, scale: 0.97, rotate: 1 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, y: 16, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        className="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-y-auto border-4 border-black shadow-[10px_10px_0_0_#fff] outline-none"
        style={panelStyle}
      >
        <span
          aria-hidden="true"
          className="absolute -top-3 left-1/2 h-6 w-24 -translate-x-1/2 -rotate-2 border border-black/10"
          style={{ backgroundColor: palette.tape }}
        />

        <div className="flex items-start justify-between gap-3 border-b-2 border-black/20 p-4 pb-3 sm:p-5">
          <div className="min-w-0">
            <p className="font-mono text-[9px] font-black uppercase tracking-[0.3em] opacity-60">
              {t('confession_badge')}
            </p>
            <h2 id="confession-compose-title" className="mt-1 text-2xl font-black uppercase leading-none tracking-tighter sm:text-3xl">
              {t('confession_compose_title')}
            </h2>
            <p className="mt-1.5 text-[11px] font-bold leading-snug opacity-70">
              {t('confession_compose_desc')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('confession_close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-black bg-black text-white transition-transform hover:rotate-6 active:scale-95"
          >
            <X size={18} strokeWidth={3} />
          </button>
        </div>

        <form
          className="flex flex-col gap-4 p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            onSubmit({ text: trimmed, topic, color });
          }}
        >
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={280}
              rows={5}
              placeholder={t('confession_placeholder')}
              aria-label={t('confession_placeholder')}
              className="w-full resize-none border-2 border-black bg-white/55 p-3 pb-7 text-sm font-bold leading-snug text-black placeholder-black/40 outline-none transition-colors focus:bg-white/80"
            />
            <span className="pointer-events-none absolute bottom-2 right-2 font-mono text-[9px] font-black opacity-50">
              {text.length}/280
            </span>
          </div>

          <fieldset>
            <legend className="mb-1.5 font-mono text-[9px] font-black uppercase tracking-[0.2em] opacity-60">
              {t('confession_topic_label')}
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {CONFESSION_TOPICS.map((item) => {
                const active = item === topic;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      feedback('tap');
                      setTopic(item);
                    }}
                    className={cn(
                      'min-h-[44px] min-w-[44px] border-2 border-black px-2.5 text-[9px] font-black uppercase tracking-widest transition-colors',
                      active ? 'bg-black text-white' : 'bg-white/40 hover:bg-white/80',
                    )}
                  >
                    {t(CONFESSION_TOPIC_KEY[item])}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div>
            <p className="mb-1.5 font-mono text-[9px] font-black uppercase tracking-[0.2em] opacity-60">
              {t('confession_color_label')}
            </p>
            <div role="group" aria-label={t('confession_color_label')} className="flex flex-wrap gap-2">
              {CONFESSION_COLORS.map((item, index) => {
                const active = item === color;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    aria-label={`${t('confession_color_label')} ${index + 1}`}
                    onClick={() => {
                      feedback('tap');
                      setColor(item);
                    }}
                    className={cn(
                      'flex h-11 w-11 items-center justify-center border-2 border-black transition-transform hover:scale-110 active:scale-95',
                      active && 'ring-2 ring-black ring-offset-2',
                    )}
                    style={{ backgroundColor: CONFESSION_PALETTES[item].paper }}
                  >
                    {active && <Check size={16} strokeWidth={4} className="text-black" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="flex items-start gap-2 border-t-2 border-black/15 pt-3 text-[10px] font-bold leading-snug opacity-65">
            <ShieldAlert size={14} strokeWidth={2.75} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{t('confession_anon_notice')}</span>
          </p>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] border-2 border-black bg-transparent px-4 text-[10px] font-black uppercase tracking-widest transition-colors hover:bg-black/10"
            >
              {t('confession_cancel')}
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 border-2 border-black bg-black px-5 text-[10px] font-black uppercase tracking-widest text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              <Send size={14} strokeWidth={3} aria-hidden="true" />
              {t('confession_send')}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
