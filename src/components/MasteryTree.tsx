import { useMemo } from 'react';
import { localizeGenre } from '../lib/genreNames';
import { useAppTranslation } from '../hooks/useAppTranslation';

/**
 * Genre/era mastery branches (retention Phase 2, docs/product/03 §5.2/§8.2).
 *
 * The core module (`src/lib/mastery.ts` `deriveMastery`) derives tiers from
 * the watchlist. This component only renders the normalized view model; the
 * normalizer below tolerates the plausible core return shapes (bare array,
 * `{ branches }`, `branchKey|key|id`, `kind|type`, `tier|level`, numeric or
 * object `nextTier`) so the UI contract is pinned in exactly one place.
 */

export type MasteryBranchKind = 'genre' | 'era';

export interface MasteryBranchVM {
  /** Raw core branch key, kept for analytics `result` (<=40 chars). */
  branchKey: string;
  /** branchKey without any `genre:`/`era:` prefix, used for labels. */
  displayKey: string;
  kind: MasteryBranchKind;
  /** Derived tier 0..3 (0 = no evidence yet). */
  tier: number;
  completedCount: number;
  ratedCount: number;
  /** Next tier to aim for (1..3), or null when tier 3 is reached. */
  nextTier: number | null;
  /** Whether the branch's knowledge evidence (D5) is already satisfied. */
  knowledgeSatisfied: boolean;
  /** Whether the next tier still needs knowledge evidence. */
  needKnowledge: boolean;
}

/** Completed-title thresholds per §5.2: tier 1/2/3 evidence targets. */
export const TIER_COMPLETED_TARGETS: readonly number[] = [3, 8, 15];

const asRecord = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;

const toCount = (value: unknown): number => {
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0;
};

const clampTier = (value: unknown): number => Math.min(3, Math.max(0, Math.round(toCount(value))));

const firstString = (record: Record<string, unknown>, keys: string[]): string => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return '';
};

const normalizeBranch = (raw: unknown): MasteryBranchVM | null => {
  const record = asRecord(raw);
  if (!record) return null;

  const branchKey = firstString(record, ['branchKey', 'key', 'id', 'branch', 'genre', 'era', 'name']);
  if (!branchKey) return null;

  const rawKind = firstString(record, ['kind', 'type', 'axis']).toLocaleLowerCase('en');
  const prefixedKind: MasteryBranchKind | null = /^era[:_-]/i.test(branchKey)
    ? 'era'
    : /^genre[:_-]/i.test(branchKey)
      ? 'genre'
      : null;
  const kind: MasteryBranchKind =
    rawKind === 'era' || prefixedKind === 'era' ? 'era' : 'genre';

  const displayKey = branchKey.replace(/^(genre|era)[:_-]/i, '');
  const tier = clampTier(record.tier ?? record.level);
  const rawNext = record.nextTier;
  const nextRecord = asRecord(rawNext);
  const nextTier: number | null =
    typeof rawNext === 'number' && rawNext >= 1 && rawNext <= 3
      ? Math.round(rawNext)
      : tier < 3
        ? tier + 1
        : null;

  return {
    branchKey,
    displayKey: displayKey || branchKey,
    kind,
    tier,
    completedCount: toCount(record.completedCount ?? record.completed ?? record.doneCount ?? record.count),
    ratedCount: toCount(record.ratedCount ?? record.rated ?? record.ratingCount),
    nextTier,
    knowledgeSatisfied: record.knowledgeSatisfied === true,
    needKnowledge: record.needKnowledge === true || nextRecord?.needKnowledge === true,
  };
};

/** Normalize any plausible `deriveMastery` return into branch view models. */
export function normalizeMasteryBranches(raw: unknown): MasteryBranchVM[] {
  const record = asRecord(raw);
  const list: unknown[] = Array.isArray(raw)
    ? raw
    : Array.isArray(record?.branches)
      ? (record.branches as unknown[])
      : Array.isArray(record?.genreBranches) || Array.isArray(record?.eraBranches)
        ? [
            ...(Array.isArray(record?.genreBranches) ? (record.genreBranches as unknown[]) : []),
            ...(Array.isArray(record?.eraBranches) ? (record.eraBranches as unknown[]) : []),
          ]
        : [];

  const byKey = new Map<string, MasteryBranchVM>();
  for (const item of list) {
    const branch = normalizeBranch(item);
    if (!branch) continue;
    const mapKey = `${branch.kind}:${branch.displayKey.toLocaleLowerCase('en')}`;
    const existing = byKey.get(mapKey);
    if (!existing || branch.tier > existing.tier || branch.completedCount > existing.completedCount) {
      byKey.set(mapKey, branch);
    }
  }
  return [...byKey.values()];
}

/** Map a core era branch key (e.g. `1990s`, `era:2010s`) to an i18n label key. */
export function eraLabelKeyForBranch(displayKey: string): string {
  const key = displayKey.toLocaleLowerCase('en');
  if (key.includes('1990') || key.includes('pre2000') || key === '90s' || key.includes('<2000')) {
    return 'exp_era_pre2000';
  }
  if (key.includes('2000')) return 'exp_era_2000s';
  if (key.includes('2010')) return 'exp_era_2010s';
  if (key.includes('2020') || key.includes('current') || key.includes('now')) return 'exp_era_2020s';
  return displayKey;
}

const sortBranches = (branches: MasteryBranchVM[]): MasteryBranchVM[] =>
  [...branches].sort(
    (a, b) =>
      b.tier - a.tier ||
      b.completedCount - a.completedCount ||
      a.displayKey.localeCompare(b.displayKey),
  );

interface MasteryTreeProps {
  branches: MasteryBranchVM[];
}

export const MasteryTree: React.FC<MasteryTreeProps> = ({ branches }) => {
  const { t } = useAppTranslation();

  const genreBranches = useMemo(
    () => sortBranches(branches.filter((branch) => branch.kind === 'genre')),
    [branches],
  );
  const eraBranches = useMemo(
    () => sortBranches(branches.filter((branch) => branch.kind === 'era')),
    [branches],
  );

  const branchLabel = (branch: MasteryBranchVM): string => {
    if (branch.kind === 'era') {
      const labelKey = eraLabelKeyForBranch(branch.displayKey);
      const localized = t(labelKey);
      return localized === labelKey ? branch.displayKey : localized;
    }
    return localizeGenre(branch.displayKey);
  };

  const renderBranch = (branch: MasteryBranchVM) => {
    const label = branchLabel(branch);
    const target = branch.nextTier !== null ? TIER_COMPLETED_TARGETS[branch.nextTier - 1] : null;
    const tier3Pending =
      branch.tier < 3 && branch.nextTier === 3 && branch.needKnowledge && !branch.knowledgeSatisfied;
    const tier3Done = branch.tier >= 3;

    return (
      <li
        key={`${branch.kind}:${branch.branchKey}`}
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-2 border-white/15 px-3 py-3"
      >
        <span className="min-w-40 flex-1 truncate text-sm font-black uppercase tracking-wide text-white">
          {label}
        </span>

        <span
          role="img"
          aria-label={t('exp_mastery_tier_of', { tier: branch.tier })}
          className="flex shrink-0 items-center gap-1.5"
        >
          {[1, 2, 3].map((step) => (
            <span
              key={step}
              aria-hidden="true"
              className={
                step <= branch.tier
                  ? 'h-3 w-3 border-2 border-amber-400 bg-amber-400'
                  : 'h-3 w-3 border-2 border-white/30 bg-transparent'
              }
            />
          ))}
        </span>

        <span className="text-xs font-bold uppercase tracking-wide text-neutral-300">
          {tier3Done
            ? t('exp_mastery_tier3_done')
            : target !== null
              ? t('exp_mastery_evidence', { done: branch.completedCount, total: target })
              : t('exp_mastery_no_evidence')}
        </span>

        {branch.ratedCount > 0 && (
          <span className="text-xs font-bold uppercase tracking-wide text-neutral-400">
            {t('exp_mastery_rated', { count: branch.ratedCount })}
          </span>
        )}

        {tier3Pending && (
          <span className="border border-amber-400/60 px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-amber-300">
            {t('exp_mastery_tier3_pending')}
          </span>
        )}

        {branch.tier === 0 && branch.completedCount === 0 && (
          <span className="text-[10px] font-black uppercase tracking-widest text-neutral-500">
            {t('exp_mastery_no_evidence')}
          </span>
        )}
      </li>
    );
  };

  if (branches.length === 0) {
    return (
      <p className="border-2 border-dashed border-white/20 px-4 py-6 text-center text-sm font-bold uppercase tracking-wide text-neutral-400">
        {t('exp_mastery_no_evidence')}
      </p>
    );
  }

  return (
    <div className="space-y-6">
      {genreBranches.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-neutral-400">
            {t('exp_mastery_genres')}
          </h3>
          <ul className="space-y-2">{genreBranches.map(renderBranch)}</ul>
        </div>
      )}
      {eraBranches.length > 0 && (
        <div>
          <h3 className="mb-3 text-xs font-black uppercase tracking-[0.2em] text-neutral-400">
            {t('exp_mastery_eras')}
          </h3>
          <ul className="space-y-2">{eraBranches.map(renderBranch)}</ul>
        </div>
      )}
    </div>
  );
};
