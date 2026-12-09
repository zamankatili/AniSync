import React, { useMemo, useState, useEffect } from 'react';
import { AIRING_SCHEDULE, AiringAnime, DAYS_OF_WEEK } from '../data/airingSchedule';
import { fetchLiveScheduleForDay } from '../lib/airingService';
import { Calendar, Clock, ChevronRight, Bell } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getSafeImageUrl, cn } from '../lib/utils';
import { SoundStateIcon } from './icons/SoundIcons';
import { feedback } from '../lib/feedback';
import { animeDetailPath } from '../lib/mediaLinks';
import { useReminderStore } from '../store/useReminderStore';
import { useToastStore } from '../store/useToastStore';
import { useAppTranslation } from '../hooks/useAppTranslation';

export const TodayAiringWidget: React.FC = () => {
  const navigate = useNavigate();
  const goToAnime = (anime: { mal_id?: number | null; anilist_id?: number | null }) => {
    const path = animeDetailPath(anime);
    if (path) navigate(path);
  };
  const { t } = useAppTranslation();
  const { isReminderSet, addReminder, removeReminder, openScheduleModal, notificationPermission, requestPermission } = useReminderStore();
  const { addToast } = useToastStore();

  const todayKey = useMemo(() => {
    const dayIndex = new Date().getDay();
    const map: Record<number, AiringAnime['day']> = {
      0: 'sunday',
      1: 'monday',
      2: 'tuesday',
      3: 'wednesday',
      4: 'thursday',
      5: 'friday',
      6: 'saturday',
    };
    return map[dayIndex] || 'monday';
  }, []);

  const [liveTodayAnime, setLiveTodayAnime] = useState<AiringAnime[]>([]);
  const [scheduleStale, setScheduleStale] = useState(true);
  const [scheduleIsLive, setScheduleIsLive] = useState(false);

  useEffect(() => {
    let isMounted = true;
    fetchLiveScheduleForDay(todayKey).then(res => {
      if (isMounted) {
        setScheduleStale(res.stale);
        setScheduleIsLive(Boolean(res.isLive));
        if (res.list && res.list.length > 0) {
          setLiveTodayAnime(res.list.slice(0, 3));
        }
      }
    }).catch(() => {
      // Canlı takvim alınamazsa arşiv gösterilir; rozet "güncel değil" kalır.
      if (isMounted) {
        setScheduleStale(true);
        setScheduleIsLive(false);
      }
    });
    return () => { isMounted = false; };
  }, [todayKey]);

  const todayAnime = useMemo(() => {
    if (liveTodayAnime.length > 0) return liveTodayAnime;
    return AIRING_SCHEDULE.filter(a => a.day === todayKey).slice(0, 3);
  }, [liveTodayAnime, todayKey]);

  // Gösterilen liste gerçekten canlı kaynaktan geldiyse sezon rozeti; arşiv/
  // önbellekse yalnız "güncel değil" rozeti. İkisi aynı anda gösterilmez ve
  // rozet, o an ekrandaki listenin kaynağıyla eşleşir (fetch öncesi arşiv
  // yedeği de "güncel değil" etiketini taşır).
  const showingLiveSchedule = scheduleIsLive && !scheduleStale && liveTodayAnime.length > 0;

  const todayLabel = t(`day_${todayKey}`);

  const handleToggleReminder = async (e: React.MouseEvent, anime: AiringAnime) => {
    e.stopPropagation();
    if (isReminderSet(anime.mal_id)) {
      feedback('reminderOff');
      await removeReminder(anime.mal_id);
      addToast(t('airing_removed_toast', { title: anime.title_english || anime.title }), 'info');
    } else {
      if (notificationPermission === 'default') {
        const perm = await requestPermission();
        if (perm === 'granted') {
          addToast(t('airing_notifications_active'), 'success');
        }
      }
      feedback('reminderOn');
      await addReminder(anime, { notifyBeforeMinutes: 15, soundEnabled: true, browserNotify: true });
      addToast(t('today_reminder_set', { title: anime.title_english || anime.title }), 'success');
    }
  };

  return (
    <div className="bg-black p-5 border-4 border-white/20 neo-shadow-white">
      <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-white/10">
        <div className="flex items-center gap-2">
          <Calendar size={18} className="text-amber-400 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          <h3 className="font-black tracking-widest uppercase text-white text-sm">
            {t('today_airing_title', { day: todayLabel })}
          </h3>
          {showingLiveSchedule ? (
            <span className="bg-amber-400 text-black text-[9px] font-black px-1.5 py-0.2 border border-black uppercase">
              {t('season_2026_badge')}
            </span>
          ) : (
            <span className="bg-neutral-800 text-neutral-300 text-[9px] font-black px-1.5 py-0.2 border border-white/30 uppercase">
              {t('data_stale_badge')}
            </span>
          )}
        </div>
        <button
          onClick={() => { feedback('open'); openScheduleModal('schedule'); }}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center text-[10px] font-black uppercase bg-rose-600 hover:bg-white hover:text-black text-white px-3 py-2 border border-white transition-colors cursor-pointer active:scale-95"
        >
          {t('open_schedule')}
        </button>
      </div>

      <div className="space-y-3">
        {todayAnime.length === 0 && (
          <p role="status" className="text-[10px] font-black uppercase tracking-widest text-neutral-500 border border-white/15 bg-neutral-950 px-3 py-4 text-center">
            <Calendar size={20} strokeWidth={2.5} className="mx-auto mb-1.5 text-neutral-600" aria-hidden="true" />
            {t('airing_empty_title')}
          </p>
        )}
        {todayAnime.map(anime => {
          const isSet = isReminderSet(anime.mal_id);

          return (
            <div
              key={anime.id}
              tabIndex={0}
              aria-label={anime.title_english || anime.title}
              onClick={() => goToAnime(anime)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  goToAnime(anime);
                }
              }}
              className={cn(
                "flex items-center gap-3 p-2 bg-neutral-900 border transition-colors cursor-pointer group",
                isSet ? "border-amber-400 bg-neutral-950" : "border-white/20 hover:border-amber-400"
              )}
            >
              <img 
                src={getSafeImageUrl(anime.image)} 
                alt={anime.title} 
                className="w-12 h-16 object-cover border border-white/30 shrink-0 group-hover:scale-105 transition-transform" 
                referrerPolicy="no-referrer" loading="lazy" decoding="async" />
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <span className="text-[10px] font-black uppercase text-amber-400 flex items-center gap-1">
                  <Clock size={10} /> {anime.timeTR} {t('airing_timezone_suffix')}
                  {typeof anime.currentEpisode === 'number' && (
                    <> • {t('airing_ep_watched', { count: anime.currentEpisode })}</>
                  )}
                </span>
                <h4 lang="en" className="text-xs font-black uppercase text-white truncate group-hover:text-amber-400 transition-colors mt-0.5">
                  {anime.title_english || anime.title}
                </h4>
                <p lang="en" className="neo-eyebrow truncate mt-0.5">
                  {anime.studio}
                </p>
              </div>

              {/* Quick Reminder Bell Button */}
              <button
                type="button"
                onClick={(e) => handleToggleReminder(e, anime)}
                aria-label={isSet ? t('reminder_set_title') : t('reminder_set_hint')}
                aria-pressed={isSet}
                className={cn(
                  "flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border transition-all cursor-pointer active:scale-95",
                  isSet
                    ? "bg-amber-400 text-black border-black hover:bg-rose-600 hover:text-white"
                    : "bg-black text-white border-white/20 hover:border-amber-400 hover:text-amber-400"
                )}
                title={isSet ? t('reminder_set_title') : t('reminder_set_hint')}
              >
                <span className={cn('inline-flex', isSet && 'fb-pop')} key={isSet ? 'on' : 'off'}>
                  {isSet ? <SoundStateIcon state="notification" size={14} /> : <Bell size={14} />}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          onClick={() => { feedback('open'); openScheduleModal('reminders'); }}
          className="min-h-[44px] py-2 px-2 bg-black text-amber-400 hover:bg-amber-400 hover:text-black font-black text-xs uppercase tracking-wider border-2 border-amber-400 flex items-center justify-center gap-1 transition-colors cursor-pointer active:scale-95"
        >
          <span className="fb-wiggle inline-flex"><SoundStateIcon state="notification" size={12} /></span>
          <span>{t('reminders_short')}</span>
        </button>

        <button
          onClick={() => navigate('/calendar')}
          className="min-h-[44px] py-2 px-2 bg-white text-black hover:bg-neutral-200 font-black text-xs uppercase tracking-wider border-2 border-black flex items-center justify-center gap-1 transition-colors cursor-pointer"
        >
          <span>{t('full_calendar')}</span>
          <ChevronRight size={13} strokeWidth={3} />
        </button>
      </div>
    </div>
  );
};
