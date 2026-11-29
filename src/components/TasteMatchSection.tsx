import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useTasteMatches } from '../hooks/useTasteMatches';
import { localizeGenre } from '../lib/genreNames';
import { resolveAvatar } from '../lib/avatar';
import { TASTE_LOOP_EVENTS, trackEvent } from '../lib/analytics';

/** Ortak türlere göre profil önerisi; yüzde, takip veya arkadaşlık iddiası yok. */
export const TasteMatchSection: React.FC = () => {
  const { t, i18n } = useAppTranslation();
  const { matches, loading, error, hasSignal } = useTasteMatches();
  const titleId = useId();

  const body = !hasSignal ? (
    <p role="status" className="mt-3 text-[11px] font-bold text-neutral-400">
      {t('taste_matches_no_signal')}
    </p>
  ) : error ? (
    <p role="status" className="mt-3 text-[11px] font-bold text-neutral-400">
      {t('taste_matches_error')}
    </p>
  ) : loading ? (
    <p role="status" className="mt-3 text-[11px] font-bold text-neutral-400">
      {t('taste_matches_loading')}
    </p>
  ) : matches.length === 0 ? (
    <p role="status" className="mt-3 text-[11px] font-bold text-neutral-400">
      {t('taste_matches_empty')}
    </p>
  ) : (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {matches.map((match) => {
        const displayName = match.name || match.handle || match.uid.slice(0, 6);
        const shared = match.sharedKeys
          .slice(0, 3)
          .map((key) => localizeGenre(key, i18n.language))
          .join(' · ');
        return (
          <li key={match.uid} className="min-w-0">
            <Link
              to={`/profile/${match.uid}`}
              onClick={() =>
                trackEvent(TASTE_LOOP_EVENTS.TASTE_MATCH_OPENED, {
                  surface: 'home',
                  source: 'shared_genre',
                  count: match.sharedKeys.length,
                  result: 'profile',
                })
              }
              title={displayName}
              className="flex min-h-[44px] items-center gap-3 border-2 border-white/20 bg-neutral-950 p-2 transition-colors hover:border-amber-400 focus-visible:border-amber-400 focus-visible:outline-none"
            >
              <img
                src={resolveAvatar(match.photoURL, match.avatarSeed || match.handle || match.uid)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-11 w-11 shrink-0 border-2 border-white bg-neutral-900 object-cover"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-black uppercase tracking-wide text-neutral-100">
                  {displayName}
                </span>
                {match.handle && (
                  <span className="block truncate text-[10px] font-bold text-neutral-500">
                    @{match.handle}
                  </span>
                )}
                <span className="block truncate text-[10px] font-bold text-amber-300">
                  {t('taste_matches_shared', { count: match.sharedKeys.length })} · {shared}
                </span>
              </span>
              <span className="shrink-0 border border-amber-400/60 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-amber-300">
                {t('taste_matches_view_profile')}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section
      aria-labelledby={titleId}
      className="border-4 border-white bg-black text-white neo-shadow-white p-5 mb-8"
    >
      <div className="flex items-center gap-1.5">
        <Users size={16} strokeWidth={2.5} className="shrink-0 text-amber-400" />
        <h2 id={titleId} className="text-sm font-black uppercase tracking-wider">
          {t('taste_matches_title')}
        </h2>
      </div>
      <p className="mt-1 text-[10px] font-bold uppercase tracking-wide text-neutral-400">
        {t('taste_matches_desc')}
      </p>
      {body}
      <p className="mt-3 border-t border-white/10 pt-2 text-[9px] font-bold uppercase tracking-wide text-neutral-500">
        {t('taste_matches_disclaimer')}
      </p>
    </section>
  );
};

export default TasteMatchSection;
