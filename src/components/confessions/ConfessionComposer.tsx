import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, Send, ShieldAlert, X } from 'lucide-react';
import { useAppTranslation } from '../../hooks/useAppTranslation';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { feedback } from '../../lib/feedback';
import { cn } from '../../lib/utils';
import {
  CONFESSION_COLORS,
  CONFESSION_PALETTES,
  CONFESSION_TEXT_MAX,
  CONFESSION_TEXT_MIN,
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

export const CONFESSION_DRAFT_STORAGE_KEY = 'anisync_confession_draft_v1';

const loadDraft = (): { text: string; topic: ConfessionTopic; color: ConfessionColor } => {
  const fallback = { text: '', topic: 'secret' as ConfessionTopic, color: 'yellow' as ConfessionColor };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(CONFESSION_DRAFT_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return fallback;
    const value = parsed as { text?: unknown; topic?: unknown; color?: unknown };
    return {
      text: typeof value.text === 'string' ? value.text.slice(0, CONFESSION_TEXT_MAX) : '',
      topic:
        typeof value.topic === 'string' && (CONFESSION_TOPICS as string[]).includes(value.topic)
          ? (value.topic as ConfessionTopic)
          : 'secret',
      color:
        typeof value.color === 'string' && (CONFESSION_COLORS as string[]).includes(value.color)
          ? (value.color as ConfessionColor)
          : 'yellow',
    };
  } catch {
    return fallback;
  }
};

const saveDraft = (draft: { text: string; topic: ConfessionTopic; color: ConfessionColor }) => {
  if (typeof window === 'undefined') return;
  try {
    if (!draft.text.trim()) {
      window.localStorage.removeItem(CONFESSION_DRAFT_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(CONFESSION_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Depolama kapalı/limitli olabilir; form oturum içinde çalışmaya devam eder.
  }
};

interface Props {
  onClose: () => void;
  onSubmit: (draft: ConfessionDraft) => Promise<boolean>;
  submitting?: boolean;
  submitError?: string | null;
}

/** Yeni itiraf formu — formun kendisi de renk seçimine göre bir post-it'e dönüşür. */
export function ConfessionComposer({ onClose, onSubmit, submitting = false, submitError = null }: Props) {
  const { t } = useAppTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  useDialogA11y(panelRef, { onClose: submitting ? undefined : onClose });

  const [initial] = useState(loadDraft);
  const [text, setText] = useState(initial.text);
  const [topic, setTopic] = useState<ConfessionTopic>(initial.topic);
  const [color, setColor] = useState<ConfessionColor>(initial.color);

  useEffect(() => {
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    saveDraft({ text, topic, color });
  }, [text, topic, color]);

  const palette = CONFESSION_PALETTES[color];
  const trimmed = text.trim();
  const canSubmit = trimmed.length >= CONFESSION_TEXT_MIN && !submitting;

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
        disabled={submitting}
        className="absolute inset-0 cursor-default bg-black/80 backdrop-blur-sm disabled:cursor-wait"
      />

      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confession-compose-title"
        aria-busy={submitting}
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
            disabled={submitting}
            aria-label={t('confession_close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center border-2 border-black bg-black text-white transition-transform hover:rotate-6 active:scale-95 disabled:opacity-50"
          >
            <X size={18} strokeWidth={3} />
          </button>
        </div>

        <form
          className="flex flex-col gap-4 p-4 sm:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            void onSubmit({ text: trimmed, topic, color });
          }}
        >
          <div className="relative">
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={CONFESSION_TEXT_MAX}
              rows={5}
              disabled={submitting}
              placeholder={t('confession_placeholder')}
              aria-label={t('confession_placeholder')}
              className="w-full resize-none border-2 border-black bg-white/55 p-3 pb-7 text-sm font-bold leading-snug text-black placeholder-black/40 outline-none transition-colors focus:bg-white/80 disabled:opacity-60"
            />
            <span className="pointer-events-none absolute bottom-2 right-2 font-mono text-[9px] font-black opacity-50">
              {text.length}/{CONFESSION_TEXT_MAX}
            </span>
          </div>

          <fieldset disabled={submitting}>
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
                      'min-h-[44px] min-w-[44px] border-2 border-black px-2.5 text-[9px] font-black uppercase tracking-widest transition-colors disabled:opacity-50',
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
                    disabled={submitting}
                    aria-label={`${t('confession_color_label')} ${index + 1}`}
                    onClick={() => {
                      feedback('tap');
                      setColor(item);
                    }}
                    className={cn(
                      'flex h-11 w-11 items-center justify-center border-2 border-black transition-transform hover:scale-110 active:scale-95 disabled:opacity-50',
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

          {submitError && (
            <p
              role="alert"
              className="border-2 border-black bg-black px-3 py-2 text-[11px] font-black uppercase tracking-wide text-rose-200"
            >
              {submitError}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="min-h-[48px] border-2 border-black bg-transparent px-4 text-[10px] font-black uppercase tracking-widest transition-colors hover:bg-black/10 disabled:opacity-50"
            >
              {t('confession_cancel')}
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 border-2 border-black bg-black px-5 text-[10px] font-black uppercase tracking-widest text-white transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
            >
              {submitting ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Send size={14} strokeWidth={3} aria-hidden="true" />
              )}
              {t('confession_send')}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
