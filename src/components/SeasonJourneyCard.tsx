import { useEffect, useId, useMemo, useRef } from 'react';
import { CalendarRange, CheckCircle2, Circle, Clock3, Compass, History } from 'lucide-react';
import { CAMPAIGNS } from '../data/campaigns';
import { SEASON_DEFINITIONS, type SeasonDefinition } from '../data/seasons';
import {
  deriveSeasonMilestones,
  getCurrentSeason,
  type CurrentSeason,
} from '../lib/seasonJourney';
import type { ExpeditionProgress } from '../lib/retentionProgress';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';
import { useRetention, useRetentionActions } from '../context/AppStore';
import { useAppTranslation } from '../hooks/useAppTranslation';

/**
 * Season journey card (retention Phase 3, docs/product/03 §5.6 + §8.3).
 *
 * Core (parallel agent) owns the derivation: `deriveSeasonMilestones` and
 * the season calendar (`getCurrentSeason` + `SEASON_DEFS`). This card only
 * presents the result and bridges writes:
 * - `season_viewed` fires once per mount (ref guard); showing the card IS
 *   the "viewed" evidence (§5.6 start milestone), so derivation runs with
 *   `viewed: true`.
 * - Milestones the core reports as done are persisted once through
 *   `recordSeasonMilestone(seasonId, milestoneId)` when the action exists
 *   on `useRetentionActions` (idempotent on the store side).
 * - Past seasons stay in the archive with a historical label; nothing is
 *   ever deleted or framed as lost (§7.4 / D9).
 *
 * Core return shapes are normalized defensively (unknown field aliases
 * degrade to waiting states instead of throwing), mirroring CampaignCard.
 */

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const asString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

const asCount = (value: unknown): number | null => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.floor(num) : null;
};

const SEASON_DEFS_RAW: unknown = SEASON_DEFINITIONS;

// ---------------------------------------------------------------------------
// Season definition normalization
// ---------------------------------------------------------------------------

export interface SeasonDefVM {
  id: string;
  seasonKey: string | null;
  year: number | null;
  expeditionId: string | null;
  titleKey: string | null;
  descKey: string | null;
  titleText: string | null;
  descText: string | null;
  /** Calendar month-range label from the definition (`Ara–Şub` etc.). */
  monthsLabelText: string | null;
  rawMilestones: unknown;
}

const SEASON_SLUGS = ['winter', 'spring', 'summer', 'autumn'] as const;

const seasonSlugIn = (value: string): string | null => {
  const clean = value.toLocaleLowerCase('en');
  if (clean.includes('winter') || clean.includes('kış') || clean.includes('kis')) return 'winter';
  if (clean.includes('spring') || clean.includes('ilkbahar') || clean.includes('bahar')) return 'spring';
  if (clean.includes('summer') || clean.includes('yaz')) return 'summer';
  if (clean.includes('autumn') || clean.includes('fall') || clean.includes('sonbahar')) return 'autumn';
  return null;
};

export function normalizeSeasonDef(raw: unknown): SeasonDefVM | null {
  if (typeof raw === 'string') {
    const slug = seasonSlugIn(raw);
    return {
      id: raw,
      seasonKey: slug,
      year: null,
      expeditionId: null,
      titleKey: null,
      descKey: null,
      titleText: null,
      descText: null,
      monthsLabelText: null,
      rawMilestones: null,
    };
  }
  const record = asRecord(raw);
  if (!record) return null;
  const id =
    asString(record.id) ?? asString(record.seasonId) ?? asString(record.season_id) ?? asString(record.key);
  const seasonRaw =
    asString(record.season) ?? asString(record.slug) ?? asString(record.theme) ?? asString(record.themeKey);
  const seasonKey =
    (seasonRaw ? ((SEASON_SLUGS as readonly string[]).includes(seasonRaw) ? seasonRaw : seasonSlugIn(seasonRaw)) : null) ??
    (id ? seasonSlugIn(id) : null);
  if (!id && !seasonKey) return null;
  const year =
    asCount(record.year) ??
    (id ? asCount(id.match(/(\d{4})/)?.[1]) : null);
  return {
    id: id ?? seasonKey ?? '',
    seasonKey,
    year,
    expeditionId:
      asString(record.expeditionId) ??
      asString(record.campaignId) ??
      asString(record.expedition_id) ??
      asString(record.linkedExpeditionId),
    titleKey:
      asString(record.titleKey) ?? asString(record.nameKey) ?? asString(record.labelKey),
    descKey: asString(record.descKey) ?? asString(record.descriptionKey),
    titleText: asString(record.titleTr) ?? asString(record.title) ?? asString(record.name),
    descText: asString(record.descriptionTr) ?? asString(record.description) ?? asString(record.themeTr),
    monthsLabelText: asString(record.monthsLabelTr) ?? asString(record.monthsLabel),
    rawMilestones: record.milestones ?? null,
  };
}

export function normalizeSeasonDefs(raw: unknown): SeasonDefVM[] {
  if (!Array.isArray(raw)) return [];
  const defs: SeasonDefVM[] = [];
  for (const entry of raw) {
    const def = normalizeSeasonDef(entry);
    if (def) defs.push(def);
  }
  return defs;
}

const mergeSeasonDef = (base: SeasonDefVM | null, override: SeasonDefVM | null): SeasonDefVM | null => {
  if (!base) return override;
  if (!override) return base;
  return {
    id: override.id || base.id,
    seasonKey: override.seasonKey ?? base.seasonKey,
    year: override.year ?? base.year,
    expeditionId: override.expeditionId ?? base.expeditionId,
    titleKey: override.titleKey ?? base.titleKey,
    descKey: override.descKey ?? base.descKey,
    titleText: override.titleText ?? base.titleText,
    descText: override.descText ?? base.descText,
    monthsLabelText: override.monthsLabelText ?? base.monthsLabelText,
    rawMilestones: override.rawMilestones ?? base.rawMilestones,
  };
};

export interface ResolvedSeason {
  /** Calendar season instance id (`YYYY-<seasonKey>`, e.g. `2026-winter`). */
  seasonId: string;
  seasonKey: string;
  seasonYear: number;
  /** Typed core definition (passed straight to `deriveSeasonMilestones`). */
  def: SeasonDefinition;
  vm: SeasonDefVM;
}

/**
 * Resolves the active season through the core calendar
 * (`getCurrentSeason` in `seasonJourney.ts`, backed by
 * `SEASON_DEFINITIONS` in `seasons.ts`): instance id + typed definition,
 * plus the normalized view model used for labels and the archive.
 */
export function resolveCurrentSeason(now: Date = new Date()): ResolvedSeason | null {
  let current: CurrentSeason;
  try {
    current = getCurrentSeason(now);
  } catch {
    return null;
  }
  const defs = normalizeSeasonDefs(SEASON_DEFS_RAW);
  const bySlug = defs.find((def) => def.seasonKey === current.seasonKey) ?? null;
  const fromCore: SeasonDefVM = {
    id: current.seasonId,
    seasonKey: current.seasonKey,
    year: current.seasonYear,
    expeditionId: current.seasonDef.expeditionId,
    titleKey: null,
    descKey: null,
    titleText: current.seasonDef.titleTr,
    descText: current.seasonDef.descriptionTr,
    monthsLabelText: current.seasonDef.monthsLabelTr,
    rawMilestones: current.seasonDef.milestones,
  };
  const vm = mergeSeasonDef(bySlug, fromCore) ?? fromCore;
  // The calendar instance always wins for identity/months.
  vm.id = current.seasonId;
  vm.year = current.seasonYear;
  vm.monthsLabelText = current.seasonDef.monthsLabelTr;
  return {
    seasonId: current.seasonId,
    seasonKey: current.seasonKey,
    seasonYear: current.seasonYear,
    def: current.seasonDef,
    vm,
  };
}

export function resolveCurrentSeasonDef(now: Date = new Date()): SeasonDefVM | null {
  return resolveCurrentSeason(now)?.vm ?? null;
}

/** Candidate i18n key for a season title (core key, else theme key). */
export function seasonTitleKeyForDef(def: SeasonDefVM): string | null {
  if (def.titleKey) return def.titleKey;
  if (def.seasonKey && (SEASON_SLUGS as readonly string[]).includes(def.seasonKey)) {
    return `season_theme_${def.seasonKey}_title`;
  }
  if (def.seasonKey) return def.seasonKey;
  return null;
}

export function seasonDescKeyForDef(def: SeasonDefVM): string | null {
  if (def.descKey) return def.descKey;
  if (def.seasonKey && (SEASON_SLUGS as readonly string[]).includes(def.seasonKey)) {
    return `season_theme_${def.seasonKey}_desc`;
  }
  return null;
}

/** Superset argument object for welcome-back derivation calls. */
export function toCoreSeasonDef(def: SeasonDefVM): Record<string, unknown> {
  return {
    id: def.id,
    seasonId: def.id,
    season: def.seasonKey,
    slug: def.seasonKey,
    theme: def.seasonKey,
    themeKey: def.seasonKey ? `season_theme_${def.seasonKey}_title` : null,
    year: def.year,
    expeditionId: def.expeditionId,
    campaignId: def.expeditionId,
    linkedExpeditionId: def.expeditionId,
    titleKey: def.titleKey,
    descKey: def.descKey,
    titleTr: def.titleText,
    descriptionTr: def.descText,
    monthsLabelTr: def.monthsLabelText,
    milestones: def.rawMilestones,
  };
}

// ---------------------------------------------------------------------------
// Expedition progress conversion (page VM -> core shape)
// ---------------------------------------------------------------------------

export function toCoreExpeditionProgress(
  raw: unknown,
  campaignId: string,
): ExpeditionProgress | null {
  const record = asRecord(raw);
  if (!record) return null;

  const stepsDone: string[] = [];
  const collect = (value: unknown) => {
    if (!Array.isArray(value)) return;
    for (const entry of value) {
      if (typeof entry === 'string') stepsDone.push(entry);
      else {
        const item = asRecord(entry);
        const id = item ? asString(item.id) ?? asString(item.stepId) : null;
        if (id) stepsDone.push(id);
      }
    }
  };
  collect(record.stepsDone);
  collect(record.completedStepIds);
  collect(record.doneStepIds);

  if (record.completedStepIds instanceof Set) {
    for (const entry of record.completedStepIds) {
      if (typeof entry === 'string') stepsDone.push(entry);
    }
  }

  const deduped = [...new Set(stepsDone)];
  const totalSteps =
    asCount(record.totalSteps) ?? asCount(record.totalCount) ?? asCount(record.total) ?? deduped.length;
  const completed =
    record.completed === true ||
    record.isComplete === true ||
    (totalSteps > 0 && deduped.length >= totalSteps);
  return {
    campaignId: asString(record.campaignId) ?? campaignId,
    stepsDone: deduped,
    currentStepId: asString(record.currentStepId),
    started: record.started === true || deduped.length > 0,
    completed,
    totalSteps,
  };
}

// ---------------------------------------------------------------------------
// Retention seasonProgress normalization
// ---------------------------------------------------------------------------

export interface SeasonRecordVM {
  seasonId: string;
  milestoneIds: string[];
  completedAt: string | null;
}

const toMilestoneIds = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string' && entry.trim()) ids.push(entry);
    else {
      const record = asRecord(entry);
      const id = record ? asString(record.id) ?? asString(record.milestoneId) : null;
      if (id) ids.push(id);
    }
  }
  return ids;
};

const toSeasonRecord = (seasonId: string, value: unknown): SeasonRecordVM => {
  if (Array.isArray(value)) {
    return { seasonId, milestoneIds: toMilestoneIds(value), completedAt: null };
  }
  const record = asRecord(value);
  if (!record) return { seasonId, milestoneIds: [], completedAt: null };
  return {
    seasonId,
    milestoneIds: toMilestoneIds(
      record.milestones ?? record.milestoneIds ?? record.doneMilestones ?? record.completedMilestones,
    ),
    completedAt: asString(record.completedAt) ?? asString(record.finishedAt),
  };
};

/**
 * Reads the retention doc's season progress under any of the plausible
 * Phase-3 shapes: a single `{seasonId, milestones[]}`, an array of those,
 * or a `seasonId -> record` map. Unknown shapes yield an empty map.
 */
export function normalizeSeasonProgressDoc(raw: unknown): Map<string, SeasonRecordVM> {
  const map = new Map<string, SeasonRecordVM>();
  const doc = asRecord(raw);
  if (!doc) return map;
  const source =
    doc.seasonProgress ?? doc.seasonProgressById ?? doc.seasons ?? doc.seasonArchive ?? doc;

  const add = (seasonId: string, value: unknown) => {
    if (!seasonId.trim()) return;
    map.set(seasonId, toSeasonRecord(seasonId, value));
  };

  if (Array.isArray(source)) {
    for (const entry of source) {
      const record = asRecord(entry);
      const seasonId = record
        ? asString(record.seasonId) ?? asString(record.id)
        : null;
      if (seasonId) add(seasonId, entry);
    }
    return map;
  }
  const sourceRecord = asRecord(source);
  if (!sourceRecord) return map;
  const ownId = asString(sourceRecord.seasonId) ?? asString(sourceRecord.id);
  if (ownId && ('milestones' in sourceRecord || 'milestoneIds' in sourceRecord)) {
    add(ownId, sourceRecord);
    return map;
  }
  for (const [seasonId, value] of Object.entries(sourceRecord)) {
    add(seasonId, value);
  }
  return map;
}

// ---------------------------------------------------------------------------
// Milestone normalization
// ---------------------------------------------------------------------------

export type SeasonMilestoneStatus = 'done' | 'active' | 'waiting';

export interface SeasonMilestoneVM {
  id: string;
  status: SeasonMilestoneStatus;
  titleKey: string | null;
  descKey: string | null;
  titleText: string | null;
  descText: string | null;
}

export type SeasonMilestoneKind = 'start' | 'midpoint' | 'final' | 'community' | 'generic';

export function seasonMilestoneKindOf(id: string): SeasonMilestoneKind {
  const clean = id.toLocaleLowerCase('en');
  if (clean.includes('community') || clean.includes('social') || clean.includes('poll') || clean.includes('party')) {
    return 'community';
  }
  if (clean.includes('final') || clean.includes('complet') || clean.includes('finish') || clean.includes('end')) {
    return 'final';
  }
  if (clean.includes('mid') || clean.includes('half')) return 'midpoint';
  if (clean.includes('start') || clean.includes('begin') || clean.includes('view') || clean.includes('open')) {
    return 'start';
  }
  return 'generic';
}

const milestoneStatusOf = (record: Record<string, unknown>): SeasonMilestoneStatus | null => {
  if (
    record.done === true ||
    record.completed === true ||
    record.isDone === true ||
    record.isComplete === true
  ) {
    return 'done';
  }
  const raw = asString(record.status) ?? asString(record.state);
  if (!raw) return null;
  const clean = raw.toLocaleLowerCase('en');
  if (clean.includes('done') || clean.includes('complet') || clean.includes('finish')) return 'done';
  if (clean.includes('active') || clean.includes('current') || clean.includes('progress')) return 'active';
  if (
    clean.includes('wait') ||
    clean.includes('pending') ||
    clean.includes('locked') ||
    clean.includes('upcoming') ||
    clean.includes('todo')
  ) {
    return 'waiting';
  }
  return null;
};

export function normalizeSeasonMilestones(raw: unknown): SeasonMilestoneVM[] {
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : (() => {
        const record = asRecord(raw);
        const inner = record?.milestones ?? record?.items ?? record?.stages;
        return Array.isArray(inner) ? inner : [];
      })();

  const milestones: SeasonMilestoneVM[] = [];
  for (const entry of list) {
    if (typeof entry === 'string') {
      milestones.push({
        id: entry,
        status: 'waiting',
        titleKey: null,
        descKey: null,
        titleText: null,
        descText: null,
      });
      continue;
    }
    const record = asRecord(entry);
    if (!record) continue;
    const id =
      asString(record.id) ??
      asString(record.milestoneId) ??
      asString(record.key) ??
      asString(record.slug);
    if (!id) continue;
    milestones.push({
      id,
      status: milestoneStatusOf(record) ?? 'waiting',
      titleKey: asString(record.titleKey) ?? asString(record.labelKey) ?? asString(record.nameKey),
      descKey: asString(record.descKey) ?? asString(record.descriptionKey),
      titleText: asString(record.titleTr) ?? asString(record.title) ?? asString(record.label),
      descText: asString(record.descriptionTr) ?? asString(record.description),
    });
  }

  // Sequential narrative: if the core marked nothing active, the first
  // undone milestone is the active one (display derivation only).
  if (milestones.length > 0 && !milestones.some((m) => m.status === 'active')) {
    const firstUndone = milestones.find((m) => m.status !== 'done');
    if (firstUndone && milestones.some((m) => m.status === 'done')) {
      firstUndone.status = 'active';
    } else if (firstUndone) {
      firstUndone.status = 'active';
    }
  }
  return milestones;
}

// ---------------------------------------------------------------------------
// Archive
// ---------------------------------------------------------------------------

const isPastSeasonDef = (
  def: SeasonDefVM,
  current: SeasonDefVM | null,
  recorded: Map<string, SeasonRecordVM>,
): boolean => {
  if (current && def.id === current.id) return false;
  if (recorded.has(def.id)) return true;
  if (current && /^\d{4}-Q\d$/.test(def.id) && /^\d{4}-Q\d$/.test(current.id)) {
    return def.id < current.id;
  }
  if (def.year !== null && current?.year !== null && current?.year != null) {
    return def.year < current.year;
  }
  return false;
};

/** Mirrors the page-level campaign title keys (Expeditions.tsx). */
const CAMPAIGN_TITLE_KEYS: Record<string, string> = {
  'nineties-classics': 'exp_camp_nineties_title',
  'seinen-expedition': 'exp_camp_seinen_title',
  'first-steps': 'exp_camp_first_title',
};

export interface SeasonJourneyCardProps {
  /** Expedition progress by campaign id (page VM or core shape). */
  expeditionProgressById?:
    | ReadonlyMap<string, unknown>
    | Record<string, unknown>
    | null;
  /**
   * Community-ring evidence (poll vote / watch party in the season period).
   * The Expeditions page does not track that evidence yet, so the mount
   * passes false; the DailyQuestsPanel poll check is the binding point.
   */
  communityDone?: boolean;
}

export const SeasonJourneyCard = ({
  expeditionProgressById = null,
  communityDone = false,
}: SeasonJourneyCardProps) => {
  const { t } = useAppTranslation();
  const headingId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const retention = useRetention();
  const { recordSeasonMilestone } = useRetentionActions();

  const currentSeason = useMemo(() => resolveCurrentSeason(), []);
  const seasonDef = currentSeason?.vm ?? null;
  const allDefs = useMemo(() => normalizeSeasonDefs(SEASON_DEFS_RAW), []);
  const seasonRecords = useMemo(
    () => normalizeSeasonProgressDoc(retention),
    [retention],
  );

  const linkedCampaign = seasonDef?.expeditionId
    ? CAMPAIGNS.find((campaign) => campaign.id === seasonDef.expeditionId) ?? null
    : null;

  const coreProgress = useMemo(() => {
    if (!seasonDef?.expeditionId || !expeditionProgressById) return null;
    const raw =
      expeditionProgressById instanceof Map
        ? expeditionProgressById.get(seasonDef.expeditionId)
        : (expeditionProgressById as Record<string, unknown>)[seasonDef.expeditionId];
    return toCoreExpeditionProgress(raw ?? null, seasonDef.expeditionId);
  }, [expeditionProgressById, seasonDef]);

  // Showing the card is the viewed evidence for the start milestone.
  const milestones = useMemo<SeasonMilestoneVM[]>(() => {
    if (!currentSeason) return [];
    try {
      return normalizeSeasonMilestones(
        deriveSeasonMilestones({
          seasonDef: currentSeason.def,
          expeditionProgress: coreProgress,
          communityDone,
          viewed: true,
        }),
      );
    } catch {
      return [];
    }
  }, [currentSeason, coreProgress, communityDone]);

  const doneCount = milestones.filter((m) => m.status === 'done').length;
  const allDone = milestones.length > 0 && doneCount === milestones.length;

  // --- season_viewed: once per mount (ref guard) ---
  const viewedRef = useRef(false);
  const seasonId = seasonDef?.id ?? null;
  useEffect(() => {
    if (!seasonId || viewedRef.current) return;
    viewedRef.current = true;
    trackEvent(PROGRESS_EVENTS.SEASON_VIEWED, {
      surface: 'expeditions',
      result: seasonId.slice(0, 40),
    });
  }, [seasonId]);

  // --- Persist newly-done milestones once; never frame anything as lost ---
  const recordedRef = useRef<Set<string>>(new Set());
  const completedTrackedRef = useRef(false);
  useEffect(() => {
    if (!seasonId || milestones.length === 0) return;
    const recorded = seasonRecords.get(seasonId)?.milestoneIds ?? [];
    for (const milestone of milestones) {
      if (milestone.status !== 'done') continue;
      const key = `${seasonId}:${milestone.id}`;
      if (recorded.includes(milestone.id) || recordedRef.current.has(key)) continue;
      recordedRef.current.add(key);
      recordSeasonMilestone?.(seasonId, milestone.id);
      trackEvent(PROGRESS_EVENTS.SEASON_MILESTONE_DONE, {
        surface: 'expeditions',
        result: seasonId.slice(0, 40),
        mode: milestone.id.slice(0, 40),
      });
    }
    if (allDone && !completedTrackedRef.current) {
      completedTrackedRef.current = true;
      // Already recorded in a previous visit: do not recount completion.
      if (milestones.every((milestone) => recorded.includes(milestone.id))) return;
      trackEvent(PROGRESS_EVENTS.SEASON_COMPLETED, {
        surface: 'expeditions',
        result: seasonId.slice(0, 40),
      });
    }
  }, [seasonId, milestones, seasonRecords, recordSeasonMilestone, allDone]);

  const archiveEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      def: SeasonDefVM | null;
      record: SeasonRecordVM | null;
    }> = [];
    const seen = new Set<string>();
    for (const def of allDefs) {
      if (!isPastSeasonDef(def, seasonDef, seasonRecords)) continue;
      entries.push({ id: def.id, def, record: seasonRecords.get(def.id) ?? null });
      seen.add(def.id);
    }
    for (const [id, record] of seasonRecords) {
      if (seen.has(id) || id === seasonId) continue;
      entries.push({ id, def: null, record });
      seen.add(id);
    }
    entries.sort((a, b) => b.id.localeCompare(a.id));
    return entries;
  }, [allDefs, seasonDef, seasonRecords, seasonId]);

  const resolveText = (key: string | null, fallbackText: string | null, fallback: string): string => {
    if (key) {
      const translated = t(key);
      if (translated !== key) return translated;
    }
    return fallbackText ?? fallback;
  };

  const seasonTitle = seasonDef
    ? resolveText(seasonTitleKeyForDef(seasonDef), seasonDef.titleText, seasonDef.id)
    : '';
  const seasonDesc = seasonDef
    ? resolveText(seasonDescKeyForDef(seasonDef), seasonDef.descText, '')
    : '';

  const campaignTitle = linkedCampaign
    ? (() => {
        const key = CAMPAIGN_TITLE_KEYS[linkedCampaign.id];
        if (key) {
          const translated = t(key);
          if (translated !== key) return translated;
        }
        return linkedCampaign.titleTr;
      })()
    : null;

  const statusMeta = (status: SeasonMilestoneStatus) =>
    status === 'done'
      ? { label: t('season_status_done'), Icon: CheckCircle2, tone: 'text-emerald-400 border-emerald-400' }
      : status === 'active'
        ? { label: t('season_status_active'), Icon: Circle, tone: 'text-amber-400 border-amber-400' }
        : { label: t('season_status_waiting'), Icon: Clock3, tone: 'text-neutral-400 border-white/30' };

  return (
    <section
      aria-labelledby={headingId}
      className="border-2 border-white bg-black p-4 md:p-5 neo-shadow-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id={headingId}
          className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-white"
        >
          <CalendarRange size={18} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
          {t('season_card_title')}
        </h2>
        {seasonDef && (
          <span className="border border-amber-400 bg-amber-400/10 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-amber-300">
            {t('season_active_badge')}
          </span>
        )}
      </div>

      {!seasonDef ? (
        <div className="mt-4 border-2 border-dashed border-white/20 px-4 py-5">
          <h3 className="text-sm font-black uppercase tracking-wide text-neutral-200">
            {t('season_empty_title')}
          </h3>
          <p className="mt-1 text-sm font-bold leading-relaxed text-neutral-400">
            {t('season_empty_desc')}
          </p>
        </div>
      ) : (
        <>
          <h3 className="mt-4 text-lg font-black uppercase tracking-wide text-white">{seasonTitle}</h3>
          {seasonDef.monthsLabelText && (
            <p className="mt-0.5 text-[11px] font-black uppercase tracking-widest text-neutral-500">
              {seasonDef.monthsLabelText}
            </p>
          )}
          {seasonDesc && (
            <p className="mt-1 text-sm font-bold leading-relaxed text-neutral-400">{seasonDesc}</p>
          )}

          {linkedCampaign && campaignTitle && (
            <p className="mt-3 flex flex-wrap items-center gap-3 text-sm font-bold text-neutral-300">
              <span>
                {t('season_expedition_hint')}: <span className="font-black text-white">{campaignTitle}</span>
              </span>
              <a
                href="#exp-explist-heading"
                className="inline-flex min-h-[44px] items-center gap-2 border-2 border-white bg-black px-3 py-2 text-[11px] font-black uppercase tracking-widest text-white transition-colors hover:bg-white hover:text-black"
              >
                <Compass size={15} strokeWidth={2.5} aria-hidden="true" />
                {t('season_view_expedition')}
              </a>
            </p>
          )}

          {milestones.length > 0 && (
            <>
              <p className="mt-4 text-[11px] font-black uppercase tracking-widest text-amber-400">
                {t('season_progress_count', { done: doneCount, total: milestones.length })}
              </p>
              <div
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={milestones.length}
                aria-valuenow={doneCount}
                aria-label={t('season_progress_label')}
                className="mt-2 h-2 w-full overflow-hidden border border-white/20 bg-neutral-900"
              >
                <div
                  className="h-full bg-amber-400 motion-safe:transition-all motion-safe:duration-300"
                  style={{ width: `${milestones.length > 0 ? Math.round((doneCount / milestones.length) * 100) : 0}%` }}
                />
              </div>

              <ol className="mt-4 space-y-2">
                {milestones.map((milestone) => {
                  const kind = seasonMilestoneKindOf(milestone.id);
                  const meta = statusMeta(milestone.status);
                  const Icon = meta.Icon;
                  const title = resolveText(
                    milestone.titleKey ?? `season_milestone_${kind}_title`,
                    milestone.titleText,
                    t('season_milestone_generic_title'),
                  );
                  const desc = resolveText(
                    milestone.descKey ?? `season_milestone_${kind}_desc`,
                    milestone.descText,
                    '',
                  );
                  return (
                    <li
                      key={milestone.id}
                      aria-label={t('season_milestone_aria', { title, status: meta.label })}
                      className={`flex items-start gap-3 border-2 px-3 py-2 ${
                        milestone.status === 'done'
                          ? 'border-emerald-400 bg-emerald-950/40'
                          : milestone.status === 'active'
                            ? 'border-amber-400 bg-amber-400/10'
                            : 'border-white/20 bg-neutral-950'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center border ${meta.tone}`}
                        aria-hidden="true"
                      >
                        <Icon size={17} strokeWidth={2.5} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <h4 className="text-sm font-black uppercase tracking-wide text-white">{title}</h4>
                        {desc && (
                          <span className="mt-0.5 block text-xs font-bold leading-relaxed text-neutral-400">
                            {desc}
                          </span>
                        )}
                      </span>
                      <span
                        className={`shrink-0 text-[10px] font-black uppercase tracking-widest ${meta.tone.split(' ')[0]}`}
                      >
                        {meta.label}
                      </span>
                    </li>
                  );
                })}
              </ol>

              {allDone && (
                <p className="mt-4 flex items-center gap-2 border-2 border-emerald-400 bg-emerald-950/40 p-3 text-sm font-black uppercase tracking-wide text-emerald-300">
                  <CheckCircle2 size={18} strokeWidth={2.5} className="shrink-0" aria-hidden="true" />
                  {t('season_completed_note')}
                </p>
              )}
            </>
          )}
        </>
      )}

      <h3 className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4 text-sm font-black uppercase tracking-widest text-white">
        <History size={16} className="shrink-0 text-amber-400" strokeWidth={2.5} aria-hidden="true" />
        {t('season_archive_title')}
      </h3>
      {archiveEntries.length === 0 ? (
        <p className="mt-3 text-sm font-bold leading-relaxed text-neutral-400">
          {t('season_archive_empty')}
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {archiveEntries.map((entry) => {
            // Retention-only entries carry calendar ids (`2026-winter`):
            // title them from the theme key plus the season year.
            const parsed = entry.id.match(/^(\d{4})-(winter|spring|summer|autumn)$/);
            const entryDef =
              entry.def ??
              (parsed
                ? normalizeSeasonDef({
                    id: entry.id,
                    season: parsed[2],
                    year: Number(parsed[1]),
                  })
                : null);
            const baseTitle = entryDef
              ? resolveText(seasonTitleKeyForDef(entryDef), entryDef.titleText, entry.id)
              : entry.id;
            const title = parsed && entryDef?.year ? `${baseTitle} · ${entryDef.year}` : baseTitle;
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 border-2 border-white/20 bg-neutral-950 px-3 py-2"
              >
                <span className="text-sm font-black uppercase tracking-wide text-white">{title}</span>
                <span className="border border-neutral-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-neutral-300">
                  {t('season_archive_badge')}
                </span>
                {entry.record && (
                  <span className="text-[11px] font-black uppercase tracking-widest text-amber-300">
                    {t('season_archive_milestones', { count: entry.record.milestoneIds.length })}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
