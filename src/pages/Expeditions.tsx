import { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Dna, Map as MapIcon, Trophy } from 'lucide-react';
import { CAMPAIGNS, type Campaign } from '../data/campaigns';
import { deriveMastery, masteryUnlockKey, type MasteryKnowledgeEvidence } from '../lib/mastery';
import { deriveCivilization } from '../lib/civilization';
import { deriveExpeditionProgress } from '../lib/retentionProgress';
import { getAniListByMalIds } from '../lib/api/anilist';
import type { UnifiedMedia } from '../types/unified';
import { useActivePoll, useCurrentUser, useWatchlist } from '../hooks/useAppStoreSelectors';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { useQuizStore } from '../store/useQuizStore';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { parseGuestPollVote } from '../components/DailyQuestsPanel';
import { useRetention, useRetentionActions } from '../context/AppStore';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';
import { getReadableTextColor } from '../lib/utils';
import { localizeGenre } from '../lib/genreNames';
import {
  CampaignCard,
  normalizeExpeditionProgress,
  type ExpeditionDef,
  type ExpeditionProgressVM,
} from '../components/CampaignCard';
import {
  MasteryTree,
  eraLabelKeyForBranch,
  normalizeMasteryBranches,
  type MasteryBranchVM,
} from '../components/MasteryTree';
import { ExplorationMap } from '../components/ExplorationMap';
import { SeasonJourneyCard } from '../components/SeasonJourneyCard';

/**
 * Expeditions page (retention Phase 2, docs/product/03 §5.1–5.4 + §8.2):
 * taste-DNA identity card, expedition list, mastery tree, exploration map.
 *
 * Read-only derivation surface: progress is computed from the watchlist via
 * the core modules (`deriveMastery`, `deriveExpeditionProgress`); this page
 * never writes retention state (doc sync lives in AppStore/retentionSync).
 * Step "add" actions only touch the watchlist (same minimal pattern as
 * AnimeCard). Analytics use the §8.4 event names; parameters stay inside
 * the analytics allowlist (surface/result/mode/count).
 */

/**
 * Core campaign definitions carry Turkish display strings (`titleTr` /
 * `descriptionTr`). For known campaigns the UI maps ids to localized keys;
 * unknown future campaigns fall back to the core strings (i18next returns
 * the key itself, so TR text still renders instead of a raw key name).
 */
const CAMPAIGN_I18N_KEYS: Record<string, { titleKey: string; descKey: string }> = {
  'nineties-classics': { titleKey: 'exp_camp_nineties_title', descKey: 'exp_camp_nineties_desc' },
  'seinen-expedition': { titleKey: 'exp_camp_seinen_title', descKey: 'exp_camp_seinen_desc' },
  'first-steps': { titleKey: 'exp_camp_first_title', descKey: 'exp_camp_first_desc' },
};

const toRenderDef = (campaign: Campaign): ExpeditionDef => ({
  id: campaign.id,
  titleKey: CAMPAIGN_I18N_KEYS[campaign.id]?.titleKey ?? campaign.titleTr,
  descKey: CAMPAIGN_I18N_KEYS[campaign.id]?.descKey ?? campaign.descriptionTr,
  lastVerified: campaign.lastVerified,
  steps: campaign.steps,
});

interface StoredTasteDna {
  archetype?: unknown;
  dnaTitle?: unknown;
  dnaBadge?: unknown;
  preferredPacing?: unknown;
}

const readStoredTasteDna = (): StoredTasteDna | null => {
  try {
    const raw = localStorage.getItem('anisync_user_taste_dna');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredTasteDna;
    return typeof parsed === 'object' && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
};

export const Expeditions: React.FC = () => {
  const { t } = useAppTranslation();
  const watchlist = useWatchlist();
  const retention = useRetention();
  const { markExpeditionStarted, recordMasteryUnlocked } = useRetentionActions();
  const challengeAnswers = useWeeklyChallengeStore((state) => state.answers);
  const musicDailyCompleted = useQuizStore((state) => state.dailyCompleted);
  const currentUser = useCurrentUser();
  const activePoll = useActivePoll();
  const pollUid = currentUser?.uid ?? null;
  const pollId = (activePoll as { id?: string } | null)?.id ?? null;

  // Sezon topluluk halkası kanıtı: bugünün anketine oy verildi mi?
  // (DailyQuestsPanel ile aynı kaynaklar: kayıtlıda votes dokümanı,
  // misafirde yerel günlük kayıt.)
  const [pollVoted, setPollVoted] = useState(false);
  useEffect(() => {
    let cancelled = false;
    if (!pollId) {
      setPollVoted(false);
      return;
    }
    void (async () => {
      try {
        if (pollUid) {
          const snap = await getDoc(doc(db, `polls/${pollId}/votes/${pollUid}`));
          if (!cancelled) setPollVoted(snap.exists());
        } else {
          setPollVoted(
            parseGuestPollVote(
              localStorage.getItem(`anisync_daily_poll_${pollId}`),
              new Date().toLocaleDateString(),
            ),
          );
        }
      } catch {
        if (!cancelled) setPollVoted(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pollId, pollUid]);

  // Knowledge evidence (D5 tier-3 gate + knowledge steps): fully completed
  // challenge days from the weekly store, music daily from the quiz store.
  // Same evidence sources as DailyQuestsPanel.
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

  const renderDefs = useMemo<ExpeditionDef[]>(() => CAMPAIGNS.map(toRenderDef), []);

  const branches = useMemo<MasteryBranchVM[]>(() => {
    try {
      return normalizeMasteryBranches(deriveMastery(watchlist, knowledge));
    } catch {
      return [];
    }
  }, [watchlist, knowledge]);

  const progressById = useMemo(() => {
    const map = new Map<string, ExpeditionProgressVM>();
    for (const campaign of CAMPAIGNS) {
      const renderDef = renderDefs.find((def) => def.id === campaign.id) ?? toRenderDef(campaign);
      let raw: unknown = null;
      try {
        raw = deriveExpeditionProgress(campaign, watchlist, knowledge);
      } catch {
        raw = null;
      }
      map.set(campaign.id, normalizeExpeditionProgress(raw, renderDef));
    }
    return map;
  }, [watchlist, knowledge, renderDefs]);

  const [mediaByMalId, setMediaByMalId] = useState<Map<number, UnifiedMedia>>(new Map());
  const [stepsLoading, setStepsLoading] = useState(true);

  useEffect(() => {
    const ids = CAMPAIGNS.flatMap((campaign) => campaign.steps.map((step) => step.malId));
    if (ids.length === 0) {
      setStepsLoading(false);
      return;
    }
    const controller = new AbortController();
    getAniListByMalIds(ids, controller.signal)
      .then((media) => {
        if (controller.signal.aborted) return;
        setMediaByMalId(media);
        setStepsLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setStepsLoading(false);
      });
    return () => controller.abort();
    // Expedition definitions are static; fetch once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Analytics: only fire completion/unlock events after a real user
  // action this session, so merely viewing an already-complete progress
  // does not recount it on every visit. The retention doc's persisted
  // `startedExpeditions`/`masteryUnlocked` lists remain the core's source
  // of truth for cross-device unlock moments (see report).
  const startedRef = useRef<Set<string>>(new Set());
  const completedRef = useRef<Set<string>>(new Set());
  const sessionAddedRef = useRef(false);
  const initialTiersRef = useRef<Map<string, number> | null>(null);

  const handleStepAdded = (expeditionId: string, stepId: string, verb: string) => {
    void stepId;
    sessionAddedRef.current = true;
    if (!retention.startedExpeditions.includes(expeditionId)) {
      markExpeditionStarted(expeditionId);
    }
    if (!startedRef.current.has(expeditionId)) {
      startedRef.current.add(expeditionId);
      trackEvent(PROGRESS_EVENTS.EXPEDITION_STARTED, {
        surface: 'expeditions',
        result: expeditionId.slice(0, 40),
        count: 1,
      });
    }
    trackEvent(PROGRESS_EVENTS.EXPEDITION_STEP_DONE, {
      surface: 'expeditions',
      result: expeditionId.slice(0, 40),
      mode: verb.slice(0, 40),
    });
  };

  useEffect(() => {
    if (!sessionAddedRef.current) return;
    for (const def of renderDefs) {
      const progress = progressById.get(def.id);
      if (progress?.isComplete && !completedRef.current.has(def.id)) {
        completedRef.current.add(def.id);
        trackEvent(PROGRESS_EVENTS.EXPEDITION_COMPLETED, {
          surface: 'expeditions',
          result: def.id.slice(0, 40),
        });
      }
    }
  }, [progressById, renderDefs]);

  useEffect(() => {
    if (initialTiersRef.current === null) {
      initialTiersRef.current = new Map(
        branches.map((branch) => [`${branch.kind}:${branch.branchKey}`, branch.tier]),
      );
      return;
    }
    if (!sessionAddedRef.current) return;
    for (const branch of branches) {
      const key = `${branch.kind}:${branch.branchKey}`;
      const before = initialTiersRef.current.get(key) ?? 0;
      if (branch.tier > before) {
        trackEvent(PROGRESS_EVENTS.MASTERY_TIER_UNLOCKED, {
          surface: 'expeditions',
          result: `${branch.kind}:${branch.displayKey}`.slice(0, 40),
          mode: String(branch.tier),
        });
        initialTiersRef.current.set(key, branch.tier);
      }
    }
  }, [branches]);

  // Kalıcı ustalık kaydı: türetilmiş kademe retention dokümanında yoksa
  // bir kez işle (cihazlar arası taşınır; oturum-içi analytics yukarıda).
  useEffect(() => {
    for (const branch of branches) {
      if (branch.tier < 1) continue;
      const key = masteryUnlockKey(branch.kind, branch.branchKey, branch.tier);
      if (!retention.masteryUnlocked.includes(key)) recordMasteryUnlocked(key);
    }
  }, [branches, retention.masteryUnlocked, recordMasteryUnlocked]);

  // --- Taste identity (private profile only, §5.3): derived from the stored
  // DNA survey archetype plus the dominant mastery branch. No evidence, no
  // identity — the neutral card says so instead of inventing one.
  const [storedDna] = useState<StoredTasteDna | null>(() => readStoredTasteDna());
  const archetype =
    typeof storedDna?.archetype === 'string' && storedDna.archetype.trim().length > 0
      ? storedDna.archetype
      : null;
  const storedTitle =
    typeof storedDna?.dnaTitle === 'string' && storedDna.dnaTitle.trim().length > 0
      ? storedDna.dnaTitle
      : null;
  const storedBadge =
    typeof storedDna?.dnaBadge === 'string' && storedDna.dnaBadge.trim().length > 0
      ? storedDna.dnaBadge
      : null;

  const dominantBranch = useMemo<MasteryBranchVM | null>(() => {
    let best: MasteryBranchVM | null = null;
    for (const branch of branches) {
      if (branch.tier <= 0 && branch.completedCount <= 0) continue;
      if (
        !best ||
        branch.tier > best.tier ||
        (branch.tier === best.tier && branch.completedCount > best.completedCount) ||
        (branch.tier === best.tier &&
          branch.completedCount === best.completedCount &&
          branch.ratedCount > best.ratedCount)
      ) {
        best = branch;
      }
    }
    return best;
  }, [branches]);

  const branchLabel = (branch: MasteryBranchVM): string => {
    if (branch.kind === 'era') {
      const labelKey = eraLabelKeyForBranch(branch.displayKey);
      const localized = t(labelKey);
      return localized === labelKey ? branch.displayKey : localized;
    }
    return localizeGenre(branch.displayKey);
  };

  const civilization = useMemo(
    () =>
      deriveCivilization({
        archetype,
        dominantBranchKey: dominantBranch?.branchKey ?? null,
        pacing: storedDna?.preferredPacing,
      }),
    [archetype, dominantBranch, storedDna],
  );
  const civ = civilization
    ? { icon: civilization.icon, color: civilization.color }
    : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-10">
      <header>
        <h1 className="text-3xl font-black uppercase tracking-tight text-white md:text-4xl">
          {t('exp_title')}
        </h1>
        <p className="mt-2 max-w-2xl text-sm font-bold leading-relaxed text-neutral-400">
          {t('exp_subtitle')}
        </p>
        <p className="mt-2 text-xs font-bold leading-relaxed text-neutral-500">
          {t('exp_derived_note')}
        </p>
      </header>

      <section
        aria-labelledby="exp-identity-heading"
        className="border-2 border-white bg-black p-4 md:p-5 neo-shadow-white"
      >
        <h2
          id="exp-identity-heading"
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white"
        >
          <Dna size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('exp_identity_title')}
        </h2>

        {civ && archetype ? (
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-white text-3xl"
              style={{ backgroundColor: civ.color, color: getReadableTextColor(civ.color) }}
            >
              {civ.icon}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-black uppercase tracking-wide text-white">
                {civilization ? t(civilization.titleKey) : storedTitle}
              </h3>
              <p className="mt-1 text-sm font-bold leading-relaxed text-neutral-400">
                {civilization
                  ? t(civilization.titleKey.replace('_title', '_desc'))
                  : ''}
              </p>
            </div>
          </div>
        ) : storedTitle ? (
          <div className="mt-4 flex flex-wrap items-start gap-4">
            <div
              aria-hidden="true"
              className="flex h-16 w-16 shrink-0 items-center justify-center border-2 border-white bg-neutral-800 text-3xl text-white"
            >
              {storedBadge ?? '✦'}
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="text-lg font-black uppercase tracking-wide text-white">{storedTitle}</h3>
            </div>
          </div>
        ) : (
          <div className="mt-4 border-2 border-dashed border-white/20 px-4 py-5">
            <h3 className="text-sm font-black uppercase tracking-wide text-neutral-200">
              {t('exp_identity_neutral_title')}
            </h3>
            <p className="mt-1 text-sm font-bold leading-relaxed text-neutral-400">
              {t('exp_identity_neutral_desc')}
            </p>
          </div>
        )}

        {dominantBranch && (
          <p className="mt-4 border-t border-white/10 pt-3 text-xs font-black uppercase tracking-widest text-amber-300">
            {t('exp_identity_dominant', {
              branch: branchLabel(dominantBranch),
              tier: dominantBranch.tier,
            })}
          </p>
        )}
      </section>

      <section aria-labelledby="exp-explist-heading">
        <h2
          id="exp-explist-heading"
          className="mb-4 flex items-center gap-2 text-base font-black uppercase tracking-widest text-white"
        >
          <Compass size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('exp_section_expeditions')}
        </h2>
        {renderDefs.length === 0 ? (
          <p className="border-2 border-dashed border-white/20 px-4 py-6 text-center text-sm font-bold uppercase tracking-wide text-neutral-400">
            {t('exp_no_expeditions')}
          </p>
        ) : (
          <div className="space-y-4">
            {renderDefs.map((def) => (
              <CampaignCard
                key={def.id}
                def={def}
                progress={
                  progressById.get(def.id) ??
                  normalizeExpeditionProgress(null, def)
                }
                mediaByMalId={mediaByMalId}
                stepsLoading={stepsLoading}
                onStepAdded={handleStepAdded}
              />
            ))}
          </div>
        )}
      </section>

      {/* Sezon Yolculuğu (Faz 3, 03 §5.6): aktif sezon + milestone'lar + arşiv.
          Topluluk halkası kanıtı: bugünün anketine oy durumu (yukarıda). */}
      <SeasonJourneyCard expeditionProgressById={progressById} communityDone={pollVoted} />

      <section
        aria-labelledby="exp-mastery-heading"
        className="border-2 border-white bg-black p-4 md:p-5 neo-shadow-white"
      >
        <h2
          id="exp-mastery-heading"
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white"
        >
          <Trophy size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('exp_section_mastery')}
        </h2>
        <p className="mt-2 text-xs font-bold leading-relaxed text-neutral-500">{t('exp_mastery_note')}</p>
        <div className="mt-4">
          <MasteryTree branches={branches} />
        </div>
      </section>

      <section
        aria-labelledby="exp-map-heading"
        className="border-2 border-white bg-black p-4 md:p-5 neo-shadow-white"
      >
        <h2
          id="exp-map-heading"
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white"
        >
          <MapIcon size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('exp_section_map')}
        </h2>
        <div className="mt-4">
          <ExplorationMap watchlist={watchlist} />
        </div>
      </section>
    </div>
  );
};
