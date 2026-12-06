import React, { useState } from 'react';
import { useRemoteConfig } from '../hooks/useRemoteConfig';
import { useAppTranslation } from '../hooks/useAppTranslation';

const DISMISSED_KEY = 'anisync_announcement_dismissed';

/**
 * `config/app.announcement` varsa ve tarih aralığı içerideyse
 * gösteren tek satırlık duyuru banner'ı. Kapatma, duyuru değişene
 * (mesaj/son tarih) kadar localStorage'da kalıcıdır.
 */
export const AnnouncementBanner: React.FC = () => {
  const { config } = useRemoteConfig();
  const { t, currentLang } = useAppTranslation();
  const [dismissedFor, setDismissedFor] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DISMISSED_KEY);
    } catch {
      return null;
    }
  });

  const announcement = config?.announcement;
  if (!announcement) return null;

  const startOk = !announcement.startsAt || new Date(announcement.startsAt).getTime() <= Date.now();
  const endOk = !announcement.endsAt || new Date(announcement.endsAt).getTime() >= Date.now();
  if (!startOk || !endOk) return null;

  const lang = (currentLang || 'tr').slice(0, 2);
  const message = (announcement as any)[lang] ?? announcement.tr ?? announcement.en ?? '';
  if (!message) return null;

  const dismissKey = `${message}|${announcement.endsAt || ''}`;
  if (dismissedFor === dismissKey) return null;

  const color = announcement.type === 'critical' ? 'bg-rose-600' : announcement.type === 'warning' ? 'bg-amber-400' : announcement.type === 'success' ? 'bg-emerald-500' : 'bg-cyan-400';

  const handleDismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, dismissKey);
    } catch {
      // localStorage kapalıysa yalnız bu oturumda gizle
    }
    setDismissedFor(dismissKey);
  };

  return (
    <div className={`${color} text-black w-full py-2 px-4 flex items-center justify-center gap-3 border-b-2 border-white/50`} role="status" aria-live="polite">
      <span title={message} className="text-[10px] font-black uppercase tracking-widest line-clamp-2 max-w-[90%]">{message}</span>
      <button type="button" onClick={handleDismiss} aria-label={t('close')} className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-[10px] font-black border-2 border-black bg-black text-white cursor-pointer">✕</button>
    </div>
  );
};
