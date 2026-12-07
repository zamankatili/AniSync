import { useId, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, ChevronDown, ChevronUp, Plus } from 'lucide-react';
import type { UnifiedMedia } from '../types/unified';
import { toLegacyAnime } from '../lib/api/animeBridge';
import { animeDetailPath } from '../lib/mediaLinks';
import { getSafeImageUrl, handleImageError } from '../lib/utils';
import { useWatchlist, useWatchlistActions } from '../hooks/useAppStoreSelectors';
import { useToastStore } from '../store/useToastStore';
import { useAppTranslation } from '../hooks/useAppTranslation';

/**
 * One expedition (campaign) card (retention Phase 2, docs/product/03 §5.1).
 *
 * Step targets are resolved from live AniList records by the page
 * (`getAniListByMalIds`); a step whose record cannot be loaded falls back to
 * an honest "source unavailable" state — no invented titles (§5.1 honesty
 * rule). Progress comes from the core derivation
 * (`deriveExpeditionProgress`) normalized below into a view model.
 */

export interface ExpeditionStepDef {
  id: string;
  malId: number;
  verb: string;
}

export interface ExpeditionDef {
  id: string;
  titleKey: string;
  descKey: string;
  themeColor?: string;
  lastVerified?: string;
  steps: ExpeditionStepDef[];
}

export interface ExpeditionProgressVM {
  completedStepIds: Set<string>;
  currentStepId: string | null;
  completedCount: number;
  totalCount: number;
  isComplete: boolean;
}

type StepViewState = 'done' | 'current' | 'upcoming';

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;

const toCount = (value: unknown): number => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
};

const stepIdOf = (value: unknown): string => {
  if (typeof value === 'string') return value;
  const record = asRecord(value);
  if (!record) return '';
  const id = record.id ?? record.stepId ?? record.step_id;
  return typeof id === 'string' ? id : typeof id === 'number' ? String(id) : '';
};

const isStepDoneShape = (value: unknown): boolean => {
  const record = asRecord(value);
  if (!record) return false;
  if (record.done === true || record.completed === true || record.isDone === true) return true;
  const status = record.status ?? record.state;
  return typeof status === 'string' && ['done', 'completed', 'complete'].includes(status.toLocaleLowerCase('en'));
};

/**
 * Normalize any plausible `deriveExpeditionProgress` return into a view model.
 * Accepts id arrays (`completedStepIds`, ...), per-step state arrays
 * (`steps`/`stepStates`), or a bare completed count (steps are ordered per
 * D4, so a count-only progress marks the first N steps). Unknown shapes
 * degrade to zero progress instead of throwing.
 */
export function normalizeExpeditionProgress(
  raw: unknown,
  def: Pick<ExpeditionDef, 'steps'>,
): ExpeditionProgressVM {
  const totalCount = def.steps.length;
  const validIds = new Set(def.steps.map((step) => step.id));
  const completed = new Set<string>();
  const record = asRecord(raw);

  const collectIds = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const entry of value) {
      const id = stepIdOf(entry);
      if (id && validIds.has(id)) completed.add(id);
    }
  };

  if (record) {
    collectIds(record.stepsDone);
    collectIds(record.completedStepIds);
    collectIds(record.doneStepIds);
    collectIds(record.completedSteps);
    collectIds(record.doneSteps);

    const stateList = record.steps ?? record.stepStates ?? record.stepProgress;
    if (Array.isArray(stateList)) {
      for (const entry of stateList) {
        const id = stepIdOf(entry);
        if (id && validIds.has(id) && isStepDoneShape(entry)) completed.add(id);
      }
    }

    const numeric = toCount(
      record.completedCount ?? record.doneCount ?? (typeof record.completed === 'number' ? record.completed : undefined),
    );
    if (numeric > completed.size) {
      for (const step of def.steps) {
        if (completed.size >= Math.min(numeric, totalCount)) break;
        completed.add(step.id);
      }
    }
  }

  let currentStepId: string | null = null;
  if (record) {
    const explicit = [record.currentStepId, record.nextStepId, record.currentId]
      .find((value): value is string => typeof value === 'string' && validIds.has(value));
    if (explicit && !completed.has(explicit)) currentStepId = explicit;

    if (!currentStepId) {
      const indexValue = record.currentIndex ?? record.nextIndex;
      const index = typeof indexValue === 'number' ? Math.floor(indexValue) : -1;
      const indexed = index >= 0 && index < def.steps.length ? def.steps[index] : undefined;
      if (indexed && !completed.has(indexed.id)) currentStepId = indexed.id;
    }
  }
  if (!currentStepId) {
    currentStepId = def.steps.find((step) => !completed.has(step.id))?.id ?? null;
  }

  const explicitComplete = record
    ? [record.isComplete, record.isCompleted, record.complete, record.completed].find(
        (value): value is boolean => typeof value === 'boolean',
      )
    : undefined;

  return {
    completedStepIds: completed,
    currentStepId,
    completedCount: completed.size,
    totalCount,
    isComplete: explicitComplete ?? (totalCount > 0 && completed.size >= totalCount),
  };
}

const resolveVerbLabel = (
  verb: string,
  t: (key: string) => string,
): string => {
  const candidates = verb.startsWith('exp_') ? [verb, `exp_verb_${verb}`] : [`exp_verb_${verb}`, verb];
  for (const key of candidates) {
    const label = t(key);
    if (label && label !== key) return label;
  }
  return t('exp_verb_generic');
};

const formatVerifiedDate = (value: string, lang: string): string => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  try {
    return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(parsed);
  } catch {
    return value;
  }
};

interface StepRowProps {
  def: ExpeditionDef;
  step: ExpeditionStepDef;
  index: number;
  state: StepViewState;
  media: UnifiedMedia | undefined;
  stepsLoading: boolean;
  onStepAdded?: (expeditionId: string, stepId: string, verb: string) => void;
}

const StepRow: React.FC<StepRowProps> = ({ def, step, index, state, media, stepsLoading, onStepAdded }) => {
  const { t } = useAppTranslation();
  const watchlist = useWatchlist();
  const { addToWatchlist } = useWatchlistActions();
  const { addToast } = useToastStore();

  const legacyAnime = useMemo(
    () => (media ? toLegacyAnime(media, step.malId) : null),
    [media, step.malId],
  );
  const title = media
    ? media.displayTitle || media.title.english || media.title.romaji || ''
    : '';
  const coverUrl = media?.cover?.large || media?.cover?.medium || '';
  const inList = watchlist.some((item) => item.anime.mal_id === step.malId);
  const detailPath = legacyAnime ? animeDetailPath(legacyAnime) : null;

  const statusLabel =
    state === 'done'
      ? t('exp_step_done')
      : state === 'current'
        ? t('exp_step_current')
        : t('exp_step_upcoming');

  const handleAdd = () => {
    if (!legacyAnime || inList) return;
    addToWatchlist(legacyAnime, 'plan_to_watch');
    addToast(t('anime_card_added_to_list', { title }), 'success');
    onStepAdded?.(def.id, step.id, step.verb);
  };

  return (
    <li
      className={
        state === 'done'
          ? 'flex gap-3 border-2 border-amber-400/50 bg-white/5 p-3'
          : 'flex gap-3 border-2 border-white/15 p-3'
      }
    >
      {media && title ? (
        <img
          src={getSafeImageUrl(coverUrl)}
          alt={title}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleImageError}
          className="h-24 w-16 shrink-0 border border-white/20 object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="flex h-24 w-16 shrink-0 items-center justify-center border border-dashed border-white/20 text-neutral-600"
        >
          <AlertCircle size={18} strokeWidth={2.5} />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
            {t('exp_step_number', { n: index + 1 })}
          </span>
          <span className="border border-white/25 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-neutral-300">
            {resolveVerbLabel(step.verb, t)}
          </span>
          <span
            className={
              state === 'done'
                ? 'flex items-center gap-1 bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-black'
                : state === 'current'
                  ? 'bg-white px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-black'
                  : 'border border-white/20 px-1.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-neutral-400'
            }
          >
            {state === 'done' && <Check size={12} strokeWidth={3} aria-hidden="true" />}
            {statusLabel}
          </span>
        </div>

        {media && title ? (
          <>
            <p lang="en" className="mt-2 line-clamp-2 text-sm font-black uppercase tracking-tight text-white">
              {title}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleAdd}
                disabled={inList}
                aria-label={inList ? `${title}: ${t('exp_in_list')}` : `${t('exp_add_to_list')}: ${title}`}
                className="flex min-h-[44px] items-center gap-2 border-2 border-white bg-white px-3 py-2 text-xs font-black uppercase tracking-wider text-black transition-colors hover:bg-amber-400 disabled:cursor-default disabled:border-amber-400 disabled:bg-amber-400"
              >
                {inList ? (
                  <Check size={16} strokeWidth={3} aria-hidden="true" />
                ) : (
                  <Plus size={16} strokeWidth={3} aria-hidden="true" />
                )}
                {inList ? t('exp_in_list') : t('exp_add_to_list')}
              </button>
              {detailPath && (
                <Link
                  to={detailPath}
                  aria-label={`${t('exp_view_detail')}: ${title}`}
                  className="flex min-h-[44px] items-center border-2 border-white/40 px-3 py-2 text-xs font-black uppercase tracking-wider text-white transition-colors hover:border-amber-400 hover:text-amber-300"
                >
                  {t('exp_view_detail')}
                </Link>
              )}
            </div>
          </>
        ) : stepsLoading ? (
          <p role="status" className="mt-2 text-sm font-bold text-neutral-400">
            {t('exp_loading_steps')}
          </p>
        ) : (
          <div className="mt-2">
            <p className="text-sm font-black uppercase tracking-wide text-neutral-300">
              {t('exp_source_missing_title')}
            </p>
            <p className="mt-1 text-xs font-bold leading-relaxed text-neutral-500">
              {t('exp_source_missing_desc')}
            </p>
          </div>
        )}
      </div>
    </li>
  );
};

interface CampaignCardProps {
  def: ExpeditionDef;
  progress: ExpeditionProgressVM;
  mediaByMalId: Map<number, UnifiedMedia>;
  stepsLoading: boolean;
  onStepAdded?: (expeditionId: string, stepId: string, verb: string) => void;
}

export const CampaignCard: React.FC<CampaignCardProps> = ({
  def,
  progress,
  mediaByMalId,
  stepsLoading,
  onStepAdded,
}) => {
  const { t, currentLang } = useAppTranslation();
  const [expanded, setExpanded] = useState(true);
  const bodyId = useId();

  const percent =
    progress.totalCount > 0 ? Math.round((progress.completedCount / progress.totalCount) * 100) : 0;
  const themeColor =
    def.themeColor && /^#[0-9a-fA-F]{3,8}$/.test(def.themeColor) ? def.themeColor : null;

  const stepStateOf = (stepId: string): StepViewState => {
    if (progress.completedStepIds.has(stepId)) return 'done';
    if (progress.currentStepId === stepId) return 'current';
    return 'upcoming';
  };

  return (
    <article className="border-2 border-white bg-black p-4 md:p-5 neo-shadow-white">
      <div className="flex items-start gap-3">
        {themeColor && (
          <span
            aria-hidden="true"
            className="mt-1 h-4 w-4 shrink-0 border-2 border-white/60"
            style={{ backgroundColor: themeColor }}
          />
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black uppercase tracking-wide text-white">{t(def.titleKey)}</h3>
            {progress.isComplete && (
              <span className="bg-amber-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-black">
                {t('exp_completed_badge')}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm font-bold leading-relaxed text-neutral-400">{t(def.descKey)}</p>

          <div className="mt-3 flex items-center gap-3">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.totalCount}
              aria-valuenow={progress.completedCount}
              aria-label={t('exp_progress_label')}
              className="h-2 min-w-0 flex-1 overflow-hidden border border-white/20 bg-neutral-900"
            >
              <div
                className="h-full bg-amber-400 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </div>
            <span className="shrink-0 text-[11px] font-black uppercase tracking-widest text-neutral-300">
              {t('exp_steps_progress', { done: progress.completedCount, total: progress.totalCount })}
            </span>
          </div>

          {def.lastVerified && (
            <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-neutral-500">
              {t('exp_last_verified', { date: formatVerifiedDate(def.lastVerified, currentLang) })}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={bodyId}
          aria-label={expanded ? t('ret_collapse') : t('ret_expand')}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-2 border-white/40 text-white transition-colors hover:border-amber-400"
        >
          {expanded ? (
            <ChevronUp size={18} strokeWidth={3} aria-hidden="true" />
          ) : (
            <ChevronDown size={18} strokeWidth={3} aria-hidden="true" />
          )}
        </button>
      </div>

      <ol id={bodyId} hidden={!expanded} className="mt-4 space-y-2">
        {def.steps.map((step, index) => (
          <StepRow
            key={step.id}
            def={def}
            step={step}
            index={index}
            state={stepStateOf(step.id)}
            media={mediaByMalId.get(step.malId)}
            stepsLoading={stepsLoading}
            onStepAdded={onStepAdded}
          />
        ))}
      </ol>
    </article>
  );
};
