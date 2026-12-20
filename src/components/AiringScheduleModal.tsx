import React, { useState, useMemo, useEffect, useRef } from 'react';
import { DAYS_OF_WEEK, AIRING_SCHEDULE, AiringAnime } from '../data/airingSchedule';
import { useAppStore } from '../context/AppStore';
import { useToastStore } from '../store/useToastStore';
import { useReminderStore } from '../store/useReminderStore';
import {
  Calendar as CalendarIcon, Clock, Star, Tv, Plus, Check,
  ExternalLink, Bell, BellOff,
  Share2, Download, CalendarCheck, CheckCircle2, X, ChevronRight,
  Filter, Sparkles, AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, getSafeImageUrl } from '../lib/utils';
import { SoundStateIcon } from './icons/SoundIcons';
import { feedback } from '../lib/feedback';
import { animeDetailPath } from '../lib/mediaLinks';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useNavigate } from 'react-router-dom';
import { isNativeApp } from '../lib/apiBase';
import { Anime, DayOfWeek } from '../types';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface AiringScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'schedule' | 'reminders' | 'season';
}

export const AiringScheduleModal: React.FC<AiringScheduleModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'schedule'
}) => {
  const navigate = useNavigate();
  const goToAnime = (anime: { mal_id?: number | null; anilist_id?: number | null }) => {
    const path = animeDetailPath(anime);
    if (path) navigate(path);
  };
  const { t } = useAppTranslation();
  const { watchlist, addToWatchlist, incrementEpisode } = useAppStore();
  const { addToast } = useToastStore();
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: isOpen, onClose });
  const {
    reminders,
    addReminder,
    removeReminder,
    isReminderSet,
    getReminder,
    updateReminder,
    notificationPermission,
    requestPermission,
    sendTestNotification,
    downloadIcsFile,
    generateGoogleCalendarUrl,
    getTimeUntilAiring,
    initReminders
  } = useReminderStore();

  const [activeTab, setActiveTab] = useState<'schedule' | 'reminders' | 'season'>(initialTab);
  const [selectedReminderAnime, setSelectedReminderAnime] = useState<AiringAnime | null>(null);
  const [notifyOffset, setNotifyOffset] = useState<number>(15);
  const [onlyWatchlist, setOnlyWatchlist] = useState<boolean>(false);

  // Sync tab if initialTab changes
  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (isOpen) {
      initReminders();
    }
  }, [isOpen, initReminders]);

  // Detect current day
  const todayKey = useMemo(() => {
    const dayIndex = new Date().getDay();
    const map: Record<number, DayOfWeek> = {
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

  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(todayKey);

  // Filter anime for selected day
  const dayAnimeList = useMemo(() => {
    return AIRING_SCHEDULE.filter((anime) => {
      if (anime.day !== selectedDay) return false;
      if (onlyWatchlist) {
        return watchlist.some((w) => w.anime.mal_id === anime.mal_id);
      }
      return true;
    });
  }, [selectedDay, onlyWatchlist, watchlist]);

  // Counts
  const dayCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    DAYS_OF_WEEK.forEach((d) => {
      counts[d.key] = AIRING_SCHEDULE.filter((a) => a.day === d.key).length;
    });
    return counts;
  }, []);

  const handleToggleReminder = async (anime: AiringAnime) => {
    if (isReminderSet(anime.mal_id)) {
      feedback('reminderOff');
      await removeReminder(anime.mal_id);
      addToast(t('airing_removed_toast', { title: anime.title_english || anime.title }), 'info');
    } else {
      // Check notification permission
      if (notificationPermission === 'default') {
        const perm = await requestPermission();
        if (perm === 'granted') {
          addToast(t('airing_notifications_active'), 'success');
        }
      }
      feedback('reminderOn');
      await addReminder(anime, { notifyBeforeMinutes: notifyOffset, soundEnabled: true, browserNotify: true });
      addToast(t('airing_reminder_set_toast', {
        title: anime.title_english || anime.title,
        when: notifyOffset === 0 ? t('airing_at_air') : t('airing_min_before', { count: notifyOffset })
      }), 'success');
    }
  };

  const handleAddAnime = (animeItem: AiringAnime) => {
    const animeObj: Anime = {
      mal_id: animeItem.mal_id,
      title: animeItem.title,
      title_english: animeItem.title_english,
      images: {
        jpg: { image_url: animeItem.image, large_image_url: animeItem.image },
        webp: { image_url: animeItem.image, large_image_url: animeItem.image },
      },
      synopsis: animeItem.synopsis,
      score: animeItem.score,
      episodes: animeItem.totalEpisodes,
      status: 'Airing',
      genres: animeItem.genres.map((g, i) => ({ mal_id: i, name: g })),
      year: 2026,
    };

    addToWatchlist(animeObj, 'watching');
    addToast(t('airing_added_toast', { title: animeItem.title_english || animeItem.title }), 'success');
  };

  const handleIncrement = async (mal_id: number) => {
    const res = await incrementEpisode(mal_id);
    if (res.completed) {
      addToast(t('airing_completed_toast', { title: res.title }), 'success');
    } else {
      addToast(t('airing_ep_increment', { ep: res.newEp }), 'info');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-3 md:p-6 bg-black/85 backdrop-blur-sm overflow-y-auto">
      <motion.div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={t('airing_title')}
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="neo-surface-dark w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden my-auto outline-none"
      >
        {/* Modal Header */}
        <div className="p-4 md:p-6 border-b-4 border-white/20 bg-neutral-950 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 border-2 border-white bg-rose-600 text-white flex items-center justify-center font-black neo-shadow-white shrink-0">
              <CalendarIcon size={24} strokeWidth={2.5} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl md:text-2xl font-black text-white tracking-tight uppercase">
                  {t('airing_title')}
                </h2>
                <span className="hidden sm:inline-block bg-amber-400 text-black text-[10px] font-black px-2 py-0.5 border border-black uppercase tracking-widest">
                  {t('airing_season_badge')}
                </span>
              </div>
              <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider mt-0.5">
                {t('airing_subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto">
            <button
              type="button"
              onClick={onClose}
              aria-label={t('close_label')}
              className="min-h-[44px] p-2.5 bg-white text-black hover:bg-rose-600 hover:text-white border-2 border-black transition-colors font-black uppercase text-xs flex items-center gap-1 neo-shadow-white cursor-pointer"
            >
              <X size={18} strokeWidth={3} />
              <span className="hidden sm:inline">{t('close_label')}</span>
            </button>
          </div>
        </div>

        {/* Tab Buttons & Permission Status */}
        <div className="bg-black border-b-2 border-white/20 px-4 md:px-6 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-2">
            <button
              onClick={() => setActiveTab('schedule')}
              className={cn(
                "px-4 py-2 border-2 font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer",
                activeTab === 'schedule'
                  ? "bg-white text-black border-white neo-shadow-white -translate-y-0.5"
                  : "bg-neutral-900 text-white border-white/20 hover:border-white/50"
              )}
            >
              <CalendarIcon size={14} strokeWidth={2.5} />
              <span>{t('airing_tab_schedule')}</span>
            </button>

            <button
              onClick={() => setActiveTab('reminders')}
              className={cn(
                "px-4 py-2 border-2 font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer relative",
                activeTab === 'reminders'
                  ? "bg-amber-400 text-black border-amber-400 neo-shadow-white -translate-y-0.5"
                  : "bg-neutral-900 text-white border-white/20 hover:border-white/50"
              )}
            >
              <SoundStateIcon state="notification" size={14} />
              <span>{t('airing_tab_reminders')}</span>
              <span className={cn(
                "px-1.5 py-0.2 text-[10px] font-black border",
                activeTab === 'reminders' ? "bg-black text-amber-400 border-black" : "bg-amber-400 text-black border-black"
              )}>
                {reminders.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('season')}
              className={cn(
                "px-4 py-2 border-2 font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 cursor-pointer",
                activeTab === 'season'
                  ? "bg-rose-600 text-white border-rose-600 neo-shadow-white -translate-y-0.5"
                  : "bg-neutral-900 text-white border-white/20 hover:border-white/50"
              )}
            >
              <Sparkles size={14} strokeWidth={2.5} />
              <span>{t('airing_tab_season')}</span>
            </button>
          </div>

          {/* Quick Notification Permission Status */}
          <div className="pb-2 flex items-center gap-2">
            {notificationPermission === 'granted' ? (
              <button
                onClick={() => { feedback('preview', { sound: false }); sendTestNotification(); }}
                className="text-[11px] font-black bg-emerald-950 text-emerald-300 border border-emerald-500 hover:bg-emerald-800 hover:text-white px-2.5 py-1.5 flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                title={t('airing_test_notify_title')}
              >
                <span className="fb-wiggle inline-flex"><CheckCircle2 size={13} className="text-emerald-400" /></span>
                <span>{t('airing_test_notify')}</span>
              </button>
            ) : (
              <button
                onClick={async () => {
                  const perm = await requestPermission();
                  if (perm === 'granted') {
                    addToast(t('airing_notify_enabled'), 'success');
                    sendTestNotification();
                  } else {
                    addToast(t('airing_notify_denied'), 'info');
                  }
                }}
                className="text-[11px] font-black bg-amber-400 text-black hover:bg-white border border-black px-2.5 py-1.5 flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <SoundStateIcon state="notification" size={13} />
                <span>{t('airing_allow_notifications')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
          {/* TAB 1: WEEKLY SCHEDULE */}
          {activeTab === 'schedule' && (
            <div className="space-y-6">
              {/* Day Selection Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                {DAYS_OF_WEEK.map((day) => {
                  const isToday = day.key === todayKey;
                  const isSelected = day.key === selectedDay;

                  return (
                    <button
                      key={day.key}
                      onClick={() => setSelectedDay(day.key as DayOfWeek)}
                      className={cn(
                        "relative p-2.5 flex flex-col items-center justify-center border-2 transition-all cursor-pointer font-black",
                        isSelected
                          ? "bg-white text-black border-white neo-shadow-white -translate-y-1"
                          : "bg-neutral-950 text-neutral-300 hover:bg-neutral-900 border-white/20",
                        isToday && !isSelected && "border-rose-500 text-rose-400"
                      )}
                    >
                      {isToday && (
                        <span className="absolute -top-2.5 px-1.5 py-0.2 bg-rose-600 text-white text-[8px] font-black uppercase tracking-widest border border-white">
                          {t('airing_today')}
                        </span>
                      )}
                      <span className="text-[11px] uppercase tracking-wider">{t(`day_${day.key}_short`)}</span>
                      <span className="text-lg font-black mt-0.5">{dayCounts[day.key] || 0}</span>
                      <span className="text-[9px] text-neutral-400 uppercase">{t('airing_series_unit')}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-bar: Filter and Day Title */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-neutral-950 border-2 border-white/20 p-3">
                <div className="flex items-center gap-2">
                  <Clock size={16} className="text-amber-400" />
                  <span className="text-xs font-black text-white uppercase tracking-wider">
                    {t('airing_day_airing', { day: t(`day_${selectedDay}`) })}
                  </span>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  <button
                    onClick={() => setOnlyWatchlist(!onlyWatchlist)}
                    className={cn(
                      "px-3 py-1.5 border font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer",
                      onlyWatchlist
                        ? "bg-amber-400 text-black border-black"
                        : "bg-black text-neutral-300 border-white/30 hover:border-white"
                    )}
                  >
                    <Filter size={12} strokeWidth={2.5} />
                    <span>{onlyWatchlist ? t('airing_filter_mine') : t('airing_filter_all')}</span>
                  </button>

                  <span className="text-xs font-black bg-rose-600 text-white px-2 py-1 uppercase tracking-widest border border-white">
                    {t('airing_anime_count', { count: dayAnimeList.length })}
                  </span>
                </div>
              </div>

              {/* Anime Cards Grid */}
              {dayAnimeList.length === 0 ? (
                <div className="p-12 text-center bg-neutral-950 border-2 border-white/20">
                  <Tv size={40} className="mx-auto text-neutral-600 mb-3" />
                  <h4 className="text-base font-black text-white uppercase">
                    {onlyWatchlist ? t('airing_empty_mine_title') : t('airing_empty_title')}
                  </h4>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1">
                    {onlyWatchlist ? t('airing_empty_mine_desc') : t('airing_empty_desc')}
                  </p>
                  {onlyWatchlist && (
                    <button
                      onClick={() => setOnlyWatchlist(false)}
                      className="mt-3 px-4 py-2 bg-white text-black font-black uppercase text-xs border border-black hover:bg-amber-400"
                    >
                      {t('airing_show_all')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {dayAnimeList.map((anime) => {
                    const isSet = isReminderSet(anime.mal_id);
                    const rem = getReminder(anime.mal_id);
                    const watchItem = watchlist.find((w) => w.anime.mal_id === anime.mal_id);
                    const timeInfo = getTimeUntilAiring(anime.day, anime.timeTR);

                    return (
                      <div
                        key={anime.id}
                        className={cn(
                          "bg-black border-2 transition-all p-3.5 flex flex-col justify-between",
                          isSet ? "border-amber-400 neo-shadow-white" : "border-white/30 hover:border-white"
                        )}
                      >
                        <div className="flex gap-3">
                          {/* Image */}
                          <div
                            onClick={() => {
                              onClose();
                              goToAnime(anime);
                            }}
                            className="w-20 h-28 shrink-0 border border-white/40 bg-neutral-900 cursor-pointer overflow-hidden relative group"
                          >
                            <img
                              src={getSafeImageUrl(anime.image)}
                              alt={anime.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              referrerPolicy="no-referrer" loading="lazy" decoding="async" />
                            <div className="absolute top-1 left-1 bg-black/90 text-amber-400 text-[9px] font-black px-1 py-0.2 border border-white flex items-center gap-0.5">
                              <Star size={9} fill="currentColor" /> {anime.score}
                            </div>
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              {typeof anime.currentEpisode === 'number' && (
                                <span className="bg-rose-600 text-white text-[9px] font-black px-1.5 py-0.5 border border-white uppercase tracking-wider">
                                  {t('airing_episode', { episode: anime.currentEpisode })}
                                </span>
                              )}
                              <span className="text-[11px] font-black text-amber-400 flex items-center gap-1">
                                <Clock size={11} /> {anime.timeTR} {t('airing_timezone_suffix')}
                              </span>
                              {timeInfo.isToday && (
                                <span className="bg-amber-400 text-black text-[9px] font-black px-1.5 py-0.2 border border-black uppercase animate-pulse">
                                  {timeInfo.text}
                                </span>
                              )}
                            </div>

                            <h3
                              onClick={() => {
                                onClose();
                                goToAnime(anime);
                              }}
                              className="font-black text-sm uppercase text-white truncate cursor-pointer hover:text-amber-400 transition-colors"
                              title={anime.title_english || anime.title}
                            >
                              {anime.title_english || anime.title}
                            </h3>

                            <p className="neo-eyebrow truncate mt-0.5">
                              {t('studio')}: <span className="text-white">{anime.studio}</span>
                            </p>

                            <p className="text-[11px] text-neutral-300 font-medium line-clamp-2 mt-1 leading-relaxed">
                              {anime.synopsis}
                            </p>

                            <div className="flex flex-wrap gap-1 mt-2">
                              {anime.streamingOn.map((platform) => (
                                <span
                                  key={platform}
                                  className="text-[8px] font-black uppercase bg-neutral-900 text-neutral-300 px-1.5 py-0.2 border border-white/20"
                                >
                                  {platform}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* Bottom Actions */}
                        <div className="mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                          {/* Reminder Toggle Button */}
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => handleToggleReminder(anime)}
                              aria-pressed={isSet}
                              className={cn(
                                "px-2.5 py-1.5 font-black text-[11px] uppercase tracking-wider border transition-colors flex items-center gap-1.5 cursor-pointer active:scale-95",
                                isSet
                                  ? "bg-amber-400 text-black border-black hover:bg-red-500 hover:text-white hover:border-red-600"
                                  : "bg-white text-black hover:bg-amber-400 border-black"
                              )}
                            >
                              {isSet ? (
                                <>
                                  <span className="fb-pop inline-flex" key="on"><SoundStateIcon state="notification" size={13} /></span>
                                  <span>{t('airing_reminder_on', { when: rem?.notifyBeforeMinutes === 0 ? t('airing_at_air') : t('airing_min_before', { count: rem?.notifyBeforeMinutes ?? 0 }) })}</span>
                                </>
                              ) : (
                                <>
                                  <Bell size={13} />
                                  <span>{t('airing_set_reminder')}</span>
                                </>
                              )}
                            </button>

                            {/* Google Calendar Link */}
                            <a
                              href={generateGoogleCalendarUrl(anime)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 bg-neutral-900 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-white/20 transition-colors"
                              title={t('airing_add_gcal')}
                            >
                              <CalendarCheck size={14} />
                            </a>

                            {/* Download ICS */}
                            <button
                              onClick={() => { feedback('confirm'); downloadIcsFile(anime); }}
                              className="p-1.5 bg-neutral-900 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-white/20 transition-colors cursor-pointer active:scale-95"
                              title={t('airing_download_ics_title')}
                              aria-label={t('airing_download_ics_title')}
                            >
                              <Download size={14} />
                            </button>
                          </div>

                          {/* Watchlist Quick Action */}
                          <div className="flex items-center gap-1.5">
                            {watchItem ? (
                              <button
                                onClick={() => { feedback('confirm'); handleIncrement(anime.mal_id); }}
                                className="px-2 py-1 bg-neutral-900 hover:bg-neutral-800 text-amber-400 text-[10px] font-black uppercase border border-white/20 flex items-center gap-1 active:scale-95"
                              >
                                <Plus size={11} strokeWidth={3} />
                                <span>{t('airing_ep_watched', { count: watchItem.episodesWatched || 0 })}</span>
                              </button>
                            ) : (
                              <button
                                onClick={() => { feedback('success'); handleAddAnime(anime); }}
                                className="px-2 py-1 bg-neutral-900 hover:bg-white hover:text-black text-white text-[10px] font-black uppercase border border-white/20 flex items-center gap-1 active:scale-95"
                              >
                                <Plus size={11} strokeWidth={3} />
                                <span>{t('airing_add_to_list')}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MY REMINDERS */}
          {activeTab === 'reminders' && (
            <div className="space-y-6">
              {/* Permission & Settings Bar */}
              <div className="bg-neutral-950 border-2 border-white/20 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                    <SoundStateIcon state="notification" size={16} className="text-amber-400" />
                    {t('airing_settings_title')}
                  </h3>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1">
                    {notificationPermission === 'granted'
                      ? t('airing_perm_granted')
                      : t('airing_perm_denied')}
                  </p>
                  {isNativeApp() && (
                    <p className="text-[10px] text-amber-400 font-bold uppercase mt-1.5">
                      {t('airing_native_notice')}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1 bg-black border border-white/20 px-2 py-1">
                    <span className="text-[10px] font-black text-neutral-400 uppercase">{t('airing_warn_before')}</span>
                    <select
                      value={notifyOffset}
                      onChange={(e) => setNotifyOffset(Number(e.target.value))}
                      className="bg-black text-white text-xs font-black uppercase outline-none cursor-pointer"
                    >
                      <option value={0}>{t('airing_at_air_option')}</option>
                      <option value={5}>{t('airing_min_before_option', { count: 5 })}</option>
                      <option value={15}>{t('airing_min_before_option', { count: 15 })}</option>
                      <option value={30}>{t('airing_min_before_option', { count: 30 })}</option>
                      <option value={60}>{t('airing_hour_before_option')}</option>
                    </select>
                  </div>

                  <button
                    onClick={() => { feedback('preview', { sound: false }); sendTestNotification(); }}
                    className="px-3 py-1.5 bg-amber-400 text-black hover:bg-white font-black text-xs uppercase tracking-wider border border-black flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 fb-ring"
                  >
                    <span className="fb-wiggle inline-flex">
                      <SoundStateIcon state="notification" size={13} />
                    </span>
                    <span>{t('airing_test_alert')}</span>
                  </button>
                </div>
              </div>

              {/* List of active reminders */}
              {reminders.length === 0 ? (
                <div className="p-16 text-center bg-neutral-950 border-2 border-white/20">
                  <BellOff size={48} className="mx-auto text-neutral-600 mb-3" />
                  <h4 className="text-lg font-black text-white uppercase tracking-tight">
                    {t('airing_no_reminders_title')}
                  </h4>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1 max-w-md mx-auto">
                    {t('airing_no_reminders_desc')}
                  </p>
                  <button
                    onClick={() => setActiveTab('schedule')}
                    className="mt-4 px-6 py-2.5 bg-white text-black hover:bg-amber-400 font-black text-xs uppercase tracking-wider border-2 border-black transition-colors"
                  >
                    {t('airing_browse_schedule')}
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-black uppercase text-neutral-400 px-1">
                    <span>{t('airing_total_reminders', { count: reminders.length })}</span>
                    <span>{t('airing_sync_all')}</span>
                  </div>

                  {reminders.map((rem) => {
                    const timeInfo = getTimeUntilAiring(rem.day, rem.timeTR);
                    const dayObj = DAYS_OF_WEEK.find((d) => d.key === rem.day);

                    return (
                      <div
                        key={rem.id}
                        className="bg-neutral-950 border-2 border-white/20 hover:border-amber-400 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={getSafeImageUrl(rem.image)}
                            alt={rem.title}
                            className="w-14 h-20 object-cover border border-white/30 shrink-0"
                            referrerPolicy="no-referrer" loading="lazy" decoding="async" />

                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="bg-amber-400 text-black text-[10px] font-black px-2 py-0.2 border border-black uppercase">
                                {t(`day_${rem.day}`)} • {rem.timeTR} {t('airing_timezone_suffix')}
                              </span>
                              {typeof rem.currentEpisode === 'number' && (
                                <span className="bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.2 uppercase">
                                  {t('airing_episode', { episode: rem.currentEpisode })}
                                </span>
                              )}
                            </div>

                            <h4
                              onClick={() => {
                                onClose();
                                goToAnime(rem);
                              }}
                              className="font-black text-white uppercase text-base hover:text-amber-400 cursor-pointer"
                            >
                              {rem.title_english || rem.title}
                            </h4>

                            <div className="flex items-center gap-3 text-xs text-neutral-400 font-bold uppercase mt-1">
                              <span className="text-amber-300 flex items-center gap-1">
                                <Clock size={12} /> {timeInfo.text}
                              </span>
                              <span>• {t('studio')}: {rem.studio || 'N/A'}</span>
                            </div>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-2 self-end md:self-auto">
                          {/* Google Calendar Link */}
                          <a
                            href={generateGoogleCalendarUrl(rem)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-black uppercase border border-white/30 flex items-center gap-1.5 transition-colors"
                          >
                            <CalendarCheck size={14} className="text-amber-400" />
                            <span>{t('airing_gcal')}</span>
                          </a>

                          {/* Download ICS */}
                          <button
                            onClick={() => { feedback('confirm'); downloadIcsFile(rem); }}
                            className="px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-black uppercase border border-white/30 flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95"
                          >
                            <Download size={14} />
                            <span>{t('airing_ics')}</span>
                          </button>

                          {/* Remove */}
                          <button
                            onClick={() => {
                              feedback('reminderOff');
                              removeReminder(rem.mal_id);
                              addToast(t('airing_reminder_deleted'), 'info');
                            }}
                            className="p-2 bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white border border-red-500 transition-colors cursor-pointer active:scale-95"
                            title={t('airing_remove_reminder_title')}
                          >
                            <BellOff size={16} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: SEASON OVERVIEW */}
          {activeTab === 'season' && (
            <div className="space-y-6">
              <div className="bg-neutral-950 border-2 border-white/20 p-5">
                <div className="flex items-center gap-3 mb-3">
                  <Sparkles size={20} className="text-amber-400" />
                  <h3 className="font-black text-lg text-white uppercase tracking-tight">
                    {t('airing_season_map_title')}
                  </h3>
                </div>
                <p className="text-xs text-neutral-300 font-medium leading-relaxed">
                  {t('airing_season_map_desc')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                <div className="bg-black border-2 border-white/20 p-4">
                  <span className="text-[10px] font-black bg-rose-600 text-white px-2 py-0.5 uppercase tracking-wider">
                    {t('airing_featured_action')}
                  </span>
                  <h4 className="text-sm font-black text-white uppercase mt-2">Dan Da Dan &amp; Bleach</h4>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1">
                    {t('airing_featured_action_desc')}
                  </p>
                </div>

                <div className="bg-black border-2 border-white/20 p-4">
                  <span className="text-[10px] font-black bg-amber-400 text-black px-2 py-0.5 uppercase tracking-wider">
                    {t('airing_fantasy_drama')}
                  </span>
                  <h4 className="text-sm font-black text-white uppercase mt-2">Re:Zero 3 &amp; Frieren</h4>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1">
                    {t('airing_fantasy_drama_desc')}
                  </p>
                </div>

                <div className="bg-black border-2 border-white/20 p-4">
                  <span className="text-[10px] font-black bg-cyan-400 text-black px-2 py-0.5 uppercase tracking-wider">
                    {t('airing_weekend_marathon')}
                  </span>
                  <h4 className="text-sm font-black text-white uppercase mt-2">One Piece &amp; Solo Leveling</h4>
                  <p className="text-xs text-neutral-400 font-bold uppercase mt-1">
                    {t('airing_weekend_desc')}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t-2 border-white/20 bg-neutral-950 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-neutral-400 font-bold uppercase">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
            <span>{t('airing_live_note')}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                onClose();
                navigate('/calendar');
              }}
              className="px-4 py-2 bg-neutral-900 text-white hover:bg-neutral-800 border border-white/20 font-black uppercase text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>{t('airing_open_calendar')}</span>
              <ChevronRight size={14} strokeWidth={3} />
            </button>
            <button
              onClick={onClose}
              className="px-4 py-2 bg-white text-black hover:bg-amber-400 font-black uppercase text-xs border-2 border-black transition-colors cursor-pointer"
            >
              {t('airing_done')}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
