import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarRange, CheckCircle2, Flame, Gamepad2, Sparkles, X } from 'lucide-react';
import { CAMPAIGNS, getCampaignById } from '../data/campaigns';
import { deriveExpeditionProgress, type ExpeditionProgress } from '../lib/retentionProgress';
import { deriveWelcomeBack, type WelcomeBackSummary } from '../lib/seasonJourney';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';
import { useActivePoll, useWatchlist } from '../hooks/useAppStoreSelectors';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { useQuizStore } from '../store/useQuizStore';
import { useXpStore, selectActiveSnapshot } from '../store/useXpStore';
import type { MasteryKnowledgeEvidence } from '../lib/mastery';
import { useAppTranslation } from '../hooks/useAppTranslation';
import {
  resolveCurrentSeasonDef,
  seasonTitleKeyForDef,
  type SeasonDefVM,
} from './SeasonJourneyCard';

/**
 * Welcome-back summary card (retention Phase 3, docs/product/03 §5.7.2).
 *
 * Shown once per absence tour: Home tracks the last seen local day and
 * mounts this card only after a gap of at least 7 days; the "shown" marker
 * (`anisync_welcome_back_shown_<lastSeenDay>`) keeps it one-shot even on
 * reload. Content goes through the core derivation (`deriveWelcomeBack`
 * in `seasonJourney.ts`), which expects the UI to prepare the expedition
 * step label and the active-season label; the returned summary carries
 * streak/gap facts but no copy (§5.7.2: no blame — the best streak is
 * permanent, the current streak only "paused").
 *
 * The return quest is a UI choice: today's poll when one is active,
 * otherwise the daily ANISYNCDLE. The card is a static section (heading-
 * led, no aria-live): it appears on the next Home render after a long
 * absence, it is not an alert.
 */

export type WelcomeQuestKind = 'dle' | 'poll';

export interface WelcomeExpeditionVM {
  campaignId: string | null;
  doneCount: number | null;
  totalCount: number | null;
  currentStepId: string | null;
  isComplete: boolean;
}

export interface WelcomeBackVM {
  bestStreak: number;
  currentStreak: number;
  gapDays: number;
  expedition: WelcomeExpeditionVM | null;
  seasonPresent: boolean;
  questKind: WelcomeQuestKind;
}

export interface WelcomeBackFallback {
  bestStreak: number;
  currentStreak: number;
  gapDays: number;
  expedition: WelcomeExpeditionVM | null;
  seasonPresent: boolean;
  questKind: WelcomeQuestKind;
}

/**
 * Merges the core summary with locally derived facts. The core returns
 * `null` below a 7-day gap; the card is only mounted at ≥7 days, so a
 * null summary falls back to the raw facts instead of blanking the card.
 */
export function normalizeWelcomeBack(
  summary: WelcomeBackSummary | null,
  fallback: WelcomeBackFallback,
): WelcomeBackVM {
  return {
    bestStreak: summary?.bestStreak ?? fallback.bestStreak,
    currentStreak: summary?.currentStreak ?? fallback.currentStreak,
    gapDays: summary?.gapDays ?? fallback.gapDays,
    expedition: fallback.expedition,
    seasonPresent: summary?.seasonActiveLabel != null ? true : fallback.seasonPresent,
    questKind: fallback.questKind,
  };
}

const shownStorageKey = (lastSeenDay: string): string =>
  `anisync_welcome_back_shown_${lastSeenDay.replace(/[^0-9-]/g, '')}`;

export interface WelcomeBackCardProps {
  /** Days between the previous local day and today (Home-computed, ≥7). */
  gapDays: number;
  /** Previous last-seen local day (YYYY-MM-DD); keys the shown marker. */
  lastSeenDay: string;
  /** Home's existing daily poll modal opener (DailyQuestsPanel pattern). */
  onOpenPoll: () => void;
}

export const WelcomeBackCard = ({ gapDays, lastSeenDay, onOpenPoll }: WelcomeBackCardProps) => {
  const { t } = useAppTranslation();
  const navigate = useNavigate();
  const headingId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const watchlist = useWatchlist();
  const activePoll = useActivePoll();
  const snapshot = useXpStore(selectActiveSnapshot);
  const challengeAnswers = useWeeklyChallengeStore((state) => state.answers);
  const musicDailyCompleted = useQuizStore((state) => state.dailyCompleted);

  // Knowledge evidence for expedition derivation (same sources as the
  // Expeditions page / DailyQuestsPanel).
  const knowledge = useMemo<MasteryKnowledgeEvidence>(() => {
    const getDayProgress = useWeeklyChallengeStore.getState().getDayProgress;
    const challengeDaysCompleted: number[] = [];
    for (let dayIndex = 0; dayIndex <= 7; dayIndex += 1) {
      try {
        if (getDayProgress(dayIndex).isFullyDone) challengeDaysCompleted.push(dayIndex);
      } catch {
        // A day without questions simply yields no evidence.
      }
    }
    return { challengeDaysCompleted, musicDailyCompleted: musicDailyCompleted === true };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeAnswers, musicDailyCompleted]);

  const seasonDef: SeasonDefVM | null = useMemo(() => resolveCurrentSeasonDef(), []);

  const localExpedition = useMemo<WelcomeExpeditionVM | null>(() => {
    let bestInProgress: { progress: ExpeditionProgress; done: number } | null = null;
    let anyCompleted: ExpeditionProgress | null = null;
    for (const campaign of CAMPAIGNS) {
      let progress: ExpeditionProgress;
      try {
        progress = deriveExpeditionProgress(campaign, watchlist, knowledge);
      } catch {
        continue;
      }
      if (progress.completed) {
        anyCompleted = progress;
        continue;
      }
      if (progress.started) {
        const done = progress.stepsDone.length;
        if (!bestInProgress || done > bestInProgress.done) {
          bestInProgress = { progress, done };
        }
      }
    }
    const chosen = bestInProgress?.progress ?? anyCompleted;
    if (!chosen) return null;
    return {
      campaignId: chosen.campaignId,
      doneCount: chosen.stepsDone.length,
      totalCount: chosen.totalSteps,
      currentStepId: chosen.currentStepId,
      isComplete: chosen.completed,
    };
  }, [watchlist, knowledge]);

  const seasonTitle = seasonDef
    ? (() => {
        const key = seasonTitleKeyForDef(seasonDef);
        if (key) {
          const translated = t(key);
          if (translated !== key) return translated;
        }
        return seasonDef.titleText ?? seasonDef.id;
      })()
    : null;

  const expeditionCampaign =
    localExpedition?.campaignId != null
      ? getCampaignById(localExpedition.campaignId)
      : undefined;
  const currentStep = expeditionCampaign?.steps.find(
    (step) => step.id === localExpedition?.currentStepId,
  );
  const nextVerbLabel =
    currentStep != null
      ? (() => {
          const key = `exp_verb_${currentStep.verb}`;
          const translated = t(key);
          return translated !== key ? translated : t('exp_verb_generic');
        })()
      : null;

  // UI-prepared labels for the core derivation (§5.7.2: core returns
  // structured fields only, summary copy lives here).
  const nextExpeditionStepLabel =
    localExpedition && !localExpedition.isComplete && expeditionCampaign
      ? t('welcome_expedition_progress', {
          title: expeditionCampaign.titleTr,
          done: localExpedition.doneCount ?? 0,
          total: localExpedition.totalCount ?? 0,
        })
      : null;
  const seasonActiveLabel = seasonTitle
    ? t('welcome_season_active', { title: seasonTitle })
    : null;

  const view = useMemo<WelcomeBackVM>(() => {
    const fallback: WelcomeBackFallback = {
      bestStreak: snapshot.bestStreak,
      currentStreak: snapshot.streak,
      gapDays,
      expedition: localExpedition,
      seasonPresent: seasonDef !== null,
      questKind: activePoll ? 'poll' : 'dle',
    };
    let summary: WelcomeBackSummary | null = null;
    try {
      summary = deriveWelcomeBack({
        gapDays,
        bestStreak: snapshot.bestStreak,
        currentStreak: snapshot.streak,
        nextExpeditionStepLabel: nextExpeditionStepLabel ?? undefined,
        seasonActiveLabel: seasonActiveLabel ?? undefined,
      });
    } catch {
      summary = null;
    }
    return normalizeWelcomeBack(summary, fallback);
    // nextExpeditionStepLabel/seasonActiveLabel derive from t + local facts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    snapshot.bestStreak,
    snapshot.streak,
    gapDays,
    localExpedition,
    seasonDef,
    activePoll,
  ]);

  // --- One-shot gate: shown marker per absence tour (lastSeenDay) ---
  const storageKey = shownStorageKey(lastSeenDay);
  const [visible, setVisible] = useState<boolean>(() => {
    if (gapDays < 7) return false;
    try {
      return !localStorage.getItem(storageKey);
    } catch {
      return true;
    }
  });
  const shownTrackedRef = useRef(false);
  useEffect(() => {
    if (!visible || shownTrackedRef.current) return;
    shownTrackedRef.current = true;
    try {
      localStorage.setItem(storageKey, '1');
    } catch {
      // Storage unavailable: the in-session ref still keeps it one-shot.
    }
    trackEvent(PROGRESS_EVENTS.WELCOME_BACK_SHOWN, { surface: 'home', count: gapDays });
  }, [visible, storageKey, gapDays]);

  if (!visible) return null;

  const openQuest = () => {
    trackEvent(PROGRESS_EVENTS.WELCOME_BACK_QUEST_DONE, {
      surface: 'home',
      mode: view.questKind,
      count: 1,
    });
    if (view.questKind === 'poll') onOpenPoll();
    else navigate('/dle');
  };

  return (
    <section
      aria-labelledby={headingId}
      className="border-2 border-amber-400 bg-black p-4 md:p-5 neo-shadow-white"
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white"
        >
          <Sparkles size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('welcome_title')}
        </h2>
        <button
          type="button"
          onClick={() => setVisible(false)}
          aria-label={t('welcome_close')}
          className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center border-2 border-white/40 text-white transition-colors hover:border-amber-400"
        >
          <X size={18} strokeWidth={3} aria-hidden="true" />
        </button>
      </div>

      <p className="mt-2 text-sm font-bold leading-relaxed text-neutral-300">{t('welcome_desc')}</p>
      {view.gapDays > 0 && (
        <p className="mt-1 text-[11px] font-black uppercase tracking-widest text-neutral-500">
          {t('welcome_gap_days', { count: view.gapDays })}
        </p>
      )}

      <ul className="mt-4 space-y-2 text-sm font-bold text-neutral-200">
        {view.bestStreak > 0 && (
          <li className="flex items-start gap-2">
            <Flame size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-orange-400" aria-hidden="true" />
            <span>
              {t('welcome_best_streak', { count: view.bestStreak })}
              <span className="block text-xs font-bold text-neutral-400">{t('welcome_streak_note')}</span>
            </span>
          </li>
        )}
        {view.expedition && expeditionCampaign && view.expedition.doneCount !== null && view.expedition.totalCount !== null && (
          <li className="flex items-start gap-2">
            <CheckCircle2
              size={16}
              strokeWidth={2.5}
              className="mt-0.5 shrink-0 text-emerald-400"
              aria-hidden="true"
            />
            <span>
              {view.expedition.isComplete
                ? t('welcome_expedition_done', { title: expeditionCampaign.titleTr })
                : t('welcome_expedition_progress', {
                    title: expeditionCampaign.titleTr,
                    done: view.expedition.doneCount,
                    total: view.expedition.totalCount,
                  })}
              {!view.expedition.isComplete && nextVerbLabel && (
                <span className="block text-xs font-bold text-neutral-400">
                  {t('welcome_next_step', { verb: nextVerbLabel })}
                </span>
              )}
            </span>
          </li>
        )}
        {view.seasonPresent && seasonTitle && (
          <li className="flex items-start gap-2">
            <CalendarRange size={16} strokeWidth={2.5} className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
            <span>{t('welcome_season_active', { title: seasonTitle })}</span>
          </li>
        )}
      </ul>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-2 border-white/20 bg-neutral-950 px-3 py-2">
        <span className="flex min-w-0 items-center gap-2">
          <Gamepad2 size={18} strokeWidth={2.5} className="shrink-0 text-amber-400" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-sm font-black uppercase tracking-wide text-white">
              {view.questKind === 'poll' ? t('welcome_quest_poll_title') : t('welcome_quest_dle_title')}
            </span>
            <span className="block text-xs font-bold text-neutral-400">
              {view.questKind === 'poll' ? t('welcome_quest_poll_desc') : t('welcome_quest_dle_desc')}
            </span>
          </span>
        </span>
        <button
          type="button"
          onClick={openQuest}
          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 border-2 border-white bg-white px-4 py-2 text-xs font-black uppercase tracking-wider text-black transition-colors hover:bg-amber-400"
        >
          {view.questKind === 'poll' ? t('welcome_quest_poll_cta') : t('welcome_quest_dle_cta')}
        </button>
      </div>
    </section>
  );
};
