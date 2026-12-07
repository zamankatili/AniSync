import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { WatchlistItem } from '../types';
import { localizeGenre, normalizeGenreKey } from '../lib/genreNames';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';
import { useAppTranslation } from '../hooks/useAppTranslation';

/**
 * Genre x era exploration matrix (retention Phase 2, docs/product/03 §5.4).
 *
 * Region state is derived only from the user's own watchlist:
 * - settled:    cell holds tier-1 evidence (>= 3 completed titles, §5.2)
 * - discovered: at least 1 completed title in the cell
 * - unknown:    no completion evidence (shown as "unknown", never as a lock;
 *               D7 — no fog/conquest language anywhere on this surface)
 */

const MAP_GENRES = [
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Horror',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Psychological',
  'Supernatural',
  'Thriller',
] as const;

interface EraColumn {
  key: string;
  labelKey: string;
  test: (year: number) => boolean;
}

const ERA_COLUMNS: EraColumn[] = [
  { key: 'pre2000', labelKey: 'exp_era_pre2000', test: (year) => year < 2000 },
  { key: '2000s', labelKey: 'exp_era_2000s', test: (year) => year >= 2000 && year <= 2009 },
  { key: '2010s', labelKey: 'exp_era_2010s', test: (year) => year >= 2010 && year <= 2019 },
  { key: '2020s', labelKey: 'exp_era_2020s', test: (year) => year >= 2020 },
];

type RegionState = 'settled' | 'discovered' | 'unknown';

interface CellStats {
  completed: number;
  rated: number;
}

const EMPTY_CELL: CellStats = { completed: 0, rated: 0 };

const cellKey = (genreKey: string, eraKey: string): string => `${genreKey}|${eraKey}`;

const regionStateOf = (stats: CellStats): RegionState => {
  if (stats.completed >= 3) return 'settled';
  if (stats.completed >= 1) return 'discovered';
  return 'unknown';
};

interface ExplorationMapProps {
  watchlist: WatchlistItem[];
}

export const ExplorationMap: React.FC<ExplorationMapProps> = ({ watchlist }) => {
  const { t } = useAppTranslation();
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const mapOpenedRef = useRef(false);

  useEffect(() => {
    if (mapOpenedRef.current) return;
    mapOpenedRef.current = true;
    trackEvent(PROGRESS_EVENTS.EXPLORATION_MAP_OPENED, { surface: 'expeditions', source: 'map' });
  }, []);

  const genreKeys = useMemo(
    () => MAP_GENRES.map((genre) => normalizeGenreKey(genre)),
    [],
  );
  const knownGenreKeys = useMemo(() => new Set(genreKeys), [genreKeys]);

  const cells = useMemo(() => {
    const map = new Map<string, CellStats>();
    for (const item of watchlist ?? []) {
      if (item.status !== 'completed') continue;
      const year = item.anime?.year;
      if (typeof year !== 'number' || !Number.isFinite(year)) continue;
      const era = ERA_COLUMNS.find((column) => column.test(year));
      if (!era) continue;

      const seenForItem = new Set<string>();
      for (const genre of item.anime?.genres ?? []) {
        const genreKey = normalizeGenreKey(genre?.name ?? '');
        if (!genreKey || !knownGenreKeys.has(genreKey) || seenForItem.has(genreKey)) continue;
        seenForItem.add(genreKey);
        const key = cellKey(genreKey, era.key);
        const current = map.get(key) ?? { completed: 0, rated: 0 };
        current.completed += 1;
        if (item.userScore > 0) current.rated += 1;
        map.set(key, current);
      }
    }
    return map;
  }, [watchlist, knownGenreKeys]);

  const totalRegions = genreKeys.length * ERA_COLUMNS.length;
  const knownRegions = useMemo(() => {
    let count = 0;
    for (const genreKey of genreKeys) {
      for (const era of ERA_COLUMNS) {
        if ((cells.get(cellKey(genreKey, era.key)) ?? EMPTY_CELL).completed >= 1) count += 1;
      }
    }
    return count;
  }, [cells, genreKeys]);

  const statusLabel = (state: RegionState): string =>
    state === 'settled'
      ? t('exp_map_settled')
      : state === 'discovered'
        ? t('exp_map_discovered')
        : t('exp_map_unknown');

  const cellClassName = (state: RegionState, selected: boolean): string => {
    const base =
      'flex min-h-[44px] min-w-[5.5rem] items-center justify-center border-2 px-2 py-2 text-center text-[10px] font-black uppercase tracking-wide transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';
    const tone =
      state === 'settled'
        ? 'border-amber-400 bg-amber-400 text-black hover:bg-amber-300'
        : state === 'discovered'
          ? 'border-white/60 bg-white/10 text-white hover:bg-white/20'
          : 'border-dashed border-white/20 bg-transparent text-neutral-500 hover:border-white/50 hover:text-neutral-300';
    const selection = selected ? ' ring-2 ring-white ring-offset-2 ring-offset-black' : '';
    return `${base} ${tone}${selection}`;
  };

  const selectCell = (genreKey: string, era: EraColumn) => {
    const key = cellKey(genreKey, era.key);
    setSelectedKey(key);
    trackEvent(PROGRESS_EVENTS.EXPLORATION_REGION_OPENED, {
      surface: 'expeditions',
      source: 'map',
      result: `${genreKey}:${era.key}`.slice(0, 40),
    });
  };

  const selected = useMemo(() => {
    if (!selectedKey) return null;
    const [genreKey, eraKey] = selectedKey.split('|');
    const era = ERA_COLUMNS.find((column) => column.key === eraKey);
    if (!era) return null;
    const stats = cells.get(selectedKey) ?? EMPTY_CELL;
    return { genreKey, era, stats, state: regionStateOf(stats) };
  }, [selectedKey, cells]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-xs font-black uppercase tracking-widest text-neutral-300">
          {t('exp_map_coverage', { known: knownRegions, total: totalRegions })}
        </p>
        <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
          {t('exp_map_note')}
        </p>
      </div>

      <ul className="mb-4 flex flex-wrap gap-2" aria-label={t('exp_map_note')}>
        <li className="flex items-center gap-2 border border-amber-400 bg-amber-400 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-black">
          {t('exp_map_settled')}
        </li>
        <li className="flex items-center gap-2 border border-white/60 bg-white/10 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-white">
          {t('exp_map_discovered')}
        </li>
        <li className="flex items-center gap-2 border border-dashed border-white/25 px-2 py-1 text-[10px] font-black uppercase tracking-widest text-neutral-400">
          {t('exp_map_unknown')}
        </li>
      </ul>

      <div className="overflow-x-auto pb-2">
        <div
          className="grid min-w-[44rem] gap-2"
          style={{
            gridTemplateColumns: `minmax(7rem, 1.1fr) repeat(${ERA_COLUMNS.length}, minmax(6.5rem, 1fr))`,
          }}
          role="group"
          aria-label={t('exp_map_axis')}
        >
          <div className="flex items-end px-1 pb-1 text-[10px] font-black uppercase tracking-widest text-neutral-500">
            {t('exp_map_axis')}
          </div>
          {ERA_COLUMNS.map((era) => (
            <div
              key={era.key}
              className="flex items-end justify-center px-1 pb-1 text-center text-[10px] font-black uppercase tracking-widest text-neutral-400"
            >
              {t(era.labelKey)}
            </div>
          ))}

          {genreKeys.map((genreKey) => {
            const genreLabel = localizeGenre(genreKey);
            return (
              <Fragment key={genreKey}>
                <div
                  className="flex min-h-[44px] items-center truncate px-2 text-xs font-black uppercase tracking-wide text-white"
                >
                  {genreLabel}
                </div>
                {ERA_COLUMNS.map((era) => {
                  const key = cellKey(genreKey, era.key);
                  const stats = cells.get(key) ?? EMPTY_CELL;
                  const state = regionStateOf(stats);
                  const isSelected = selectedKey === key;
                  const ariaLabel =
                    stats.completed > 0
                      ? `${genreLabel} · ${t(era.labelKey)}: ${statusLabel(state)} (${t('exp_map_cell_completed', { count: stats.completed })})`
                      : `${genreLabel} · ${t(era.labelKey)}: ${statusLabel(state)}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={ariaLabel}
                      onClick={() => selectCell(genreKey, era)}
                      className={cellClassName(state, isSelected)}
                    >
                      {statusLabel(state)}
                    </button>
                  );
                })}
              </Fragment>
            );
          })}
        </div>
      </div>

      <div aria-live="polite">
        {selected ? (
          <div className="mt-4 border-2 border-white/25 bg-white/5 px-4 py-4">
            <h3 className="text-sm font-black uppercase tracking-wide text-white">
              {localizeGenre(selected.genreKey)} · {t(selected.era.labelKey)}
            </h3>
            <p className="mt-2 text-xs font-black uppercase tracking-widest text-amber-300">
              {statusLabel(selected.state)}
            </p>
            {selected.stats.completed > 0 ? (
              <ul className="mt-2 space-y-1 text-sm font-bold text-neutral-200">
                <li>{t('exp_map_cell_completed', { count: selected.stats.completed })}</li>
                <li>{t('exp_map_cell_rated', { count: selected.stats.rated })}</li>
              </ul>
            ) : (
              <p className="mt-2 text-sm font-bold text-neutral-400">{t('exp_map_cell_empty')}</p>
            )}
          </div>
        ) : (
          <p className="mt-4 text-xs font-bold uppercase tracking-wide text-neutral-500">
            {t('exp_map_hint')}
          </p>
        )}
      </div>
    </div>
  );
};
