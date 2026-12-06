import React from 'react';
import { Link } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useSiteVisits, useVisitCountries } from '../hooks/useSiteVisits';
import { formatCountryName } from '../lib/visitGeo';
import { cn } from '../lib/utils';

interface SiteVisitCounterProps {
  variant?: 'compact' | 'detailed';
}

interface VisitCell {
  key: string;
  label: string;
  value: number | null;
}

/**
 * Anonim ziyaret kayıtlarından gün/hafta/ay/yıl/toplam sayıları gösterir.
 * Firestore okunamıyorsa yalnızca bu cihazın gün kayıtlarını gösterir;
 * kaynağı her zaman açıkça etiketler.
 */
export const SiteVisitCounter: React.FC<SiteVisitCounterProps> = ({ variant = 'compact' }) => {
  const { t, i18n } = useAppTranslation();
  const { counts, source, loading } = useSiteVisits();
  const detailed = variant === 'detailed';
  const visitCountries = useVisitCountries(detailed);

  const cells: VisitCell[] = [
    { key: 'day', label: t('site_visits_day'), value: counts.day },
    { key: 'week', label: t('site_visits_week'), value: counts.week },
    { key: 'month', label: t('site_visits_month'), value: counts.month },
    { key: 'year', label: t('site_visits_year'), value: counts.year },
    { key: 'total', label: t('site_visits_total'), value: counts.total },
  ];

  const formatValue = (value: number | null): string => {
    if (loading) return '…';
    if (value === null) return '—';
    return new Intl.NumberFormat(i18n.language).format(value);
  };

  const sourceLabel =
    source === 'community' ? t('site_visits_source_community') : t('site_visits_source_device');

  if (detailed) {
    return (
      <section aria-labelledby="site-visits-heading" className="border-4 border-amber-400 bg-black p-5 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="site-visits-heading" className="flex items-center gap-2 text-sm font-black uppercase tracking-wider">
            <BarChart3 size={16} strokeWidth={2.5} className="text-amber-400" />
            {t('site_visits_title')}
          </h2>
          <span
            className={cn(
              'border px-2 py-0.5 text-[9px] font-black uppercase tracking-wider',
              source === 'community'
                ? 'border-emerald-400 bg-emerald-950/40 text-emerald-300'
                : 'border-amber-400 bg-amber-950/40 text-amber-300',
            )}
          >
            {sourceLabel}
          </span>
        </div>

        <p className="mt-2 text-[10px] font-bold uppercase leading-relaxed tracking-wide text-neutral-400">
          {source === 'community' ? t('site_visits_community_desc') : t('site_visits_device_desc')}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {cells.map((cell) => (
            <div key={cell.key} className="flex min-h-[44px] flex-col justify-center border-2 border-white/20 bg-neutral-950 p-2">
              <span className="text-[9px] font-black uppercase tracking-widest text-neutral-500">{cell.label}</span>
              <span className="mt-0.5 text-2xl font-black leading-none tracking-tighter text-amber-300">
                {formatValue(cell.value)}
              </span>
            </div>
          ))}
        </div>

        {source === 'community' && (
          <div className="mt-5 border-t-2 border-white/15 pt-4">
            <h3 className="text-[11px] font-black uppercase tracking-widest text-white">
              {t('site_visits_countries_title')}
            </h3>
            <p className="mt-1 text-[10px] font-bold uppercase leading-relaxed tracking-wide text-neutral-500">
              {t('site_visits_countries_note')}
            </p>
            {visitCountries.loading ? (
              <p className="mt-3 text-xs font-black uppercase tracking-widest text-neutral-400">…</p>
            ) : visitCountries.countries.length === 0 ? (
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-neutral-400">
                {t('site_visits_countries_empty')}
              </p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {visitCountries.countries.slice(0, 8).map((entry) => {
                  // Max TÜM kovalar üzerinden (bilinmeyen kova en büyük olabilir;
                  // aksi hâlde genişlik %100'ü aşıp çubuğu taşırır).
                  const max = Math.max(
                    1,
                    ...visitCountries.countries.map((c) => c.count),
                  );
                  const name = entry.code
                    ? formatCountryName(entry.code, i18n.language)
                    : t('site_visits_country_unknown');
                  return (
                    <li key={entry.code ?? '__unknown'} className="flex items-center gap-2 text-xs">
                      <span className="w-36 shrink-0 truncate font-bold uppercase tracking-wide text-neutral-300">
                        {name}
                        {entry.code && <span className="text-neutral-500"> ({entry.code})</span>}
                      </span>
                      <span className="h-2 min-w-0 flex-1 overflow-hidden border border-white/20 bg-neutral-900" aria-hidden="true">
                        <span
                          className="block h-full bg-amber-400"
                          style={{
                            width: `${Math.min(100, Math.max(4, Math.round((entry.count / max) * 100)))}%`,
                          }}
                        />
                      </span>
                      <span className="shrink-0 font-black text-amber-300">
                        {new Intl.NumberFormat(i18n.language).format(entry.count)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-3 text-[9px] font-black uppercase tracking-widest">
      <span className="flex items-center gap-1 text-neutral-300">
        <BarChart3 size={11} strokeWidth={2.5} />
        {t('site_visits_title')}
      </span>
      {cells.map((cell) => (
        <span key={cell.key} className="text-neutral-500">
          {cell.label} <span className="text-amber-300">{formatValue(cell.value)}</span>
        </span>
      ))}
      <span
        className={cn(
          'border-b border-dotted',
          source === 'community' ? 'text-emerald-400' : 'text-amber-400',
        )}
        title={source === 'community' ? t('site_visits_community_desc') : t('site_visits_device_desc')}
      >
        {sourceLabel}
      </span>
      <Link
        to="/online"
        className="inline-flex min-h-[44px] items-center text-neutral-400 underline transition-colors hover:text-white"
      >
        {t('site_visits_details')}
      </Link>
    </div>
  );
};

export default SiteVisitCounter;
