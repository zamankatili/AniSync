import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { withdrawAnalyticsConsent } from '../lib/analytics';
import { SiteVisitCounter } from './SiteVisitCounter';

/**
 * Tüm sayfaların altında görünen yasal/veri kaynağı şeridi.
 * Bağlantılar SPA içinde kalır; dış kaynaklar yeni sekmede açılır.
 * "Gizlilik tercihleri" GA4 rızasını geri çeker (saklanan anahtar
 * silinir, oturum `denied` olur) — bkz. `withdrawAnalyticsConsent`.
 */
export const Footer: React.FC = () => {
  const { t } = useAppTranslation();
  const [consentWithdrawn, setConsentWithdrawn] = useState(false);

  const handleWithdrawConsent = () => {
    withdrawAnalyticsConsent();
    setConsentWithdrawn(true);
  };

  return (
    <footer className="mt-10 border-t-2 border-white/20 pt-6 pb-2 text-neutral-500">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] font-black uppercase tracking-widest">
          <Link to="/privacy" className="inline-flex min-h-[44px] items-center hover:text-white transition-colors">
            {t('privacy')}
          </Link>
          <Link to="/terms" className="inline-flex min-h-[44px] items-center hover:text-white transition-colors">
            {t('terms')}
          </Link>
          <Link to="/guidelines" className="inline-flex min-h-[44px] items-center hover:text-white transition-colors">
            {t('guidelines')}
          </Link>
          <button
            type="button"
            onClick={handleWithdrawConsent}
            aria-pressed={consentWithdrawn}
            className="inline-flex min-h-[44px] items-center cursor-pointer hover:text-white transition-colors"
          >
            {consentWithdrawn ? t('fin_consent_withdrawn') : t('fin_privacy_preferences')}
          </button>
        </nav>

        <p className="text-[11px] font-bold uppercase tracking-wider leading-relaxed md:text-right max-w-xl">
          {t('footer_data_note')}
          {' '}
          <a href="https://anilist.co" target="_blank" rel="noreferrer" className="underline hover:text-white">AniList</a>
          {' · '}
          <a href="https://myanimelist.net" target="_blank" rel="noreferrer" className="underline hover:text-white">MyAnimeList/Jikan</a>
          {' · '}
          <a href="https://openlibrary.org" target="_blank" rel="noreferrer" className="underline hover:text-white">OpenLibrary</a>
          {' · '}
          <a href="https://store.steampowered.com" target="_blank" rel="noreferrer" className="underline hover:text-white">Steam</a>
        </p>
      </div>

      <div className="mt-4">
        <SiteVisitCounter variant="compact" />
      </div>
    </footer>
  );
};
