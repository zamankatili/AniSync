import React, { useState, useEffect } from 'react';
import { useAppStore } from '../context/AppStore';
import { useToastStore } from '../store/useToastStore';
import {
  Sparkles, Search as SearchIcon, Image as ImageIcon, Flame,
  Activity, Music, ChevronRight, Tv2, Newspaper, BookOpen,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { unifiedDetailPath } from '../lib/mediaLinks';
import { resolveAvatar } from '../lib/avatar';
import { useDailyPicks } from '../hooks/useDailyPicks';
import { DailyPollModal } from '../components/DailyPollModal';
import { DailyChallengeModal } from '../components/DailyChallengeModal';
import { TasteProfileSurveyModal } from '../components/TasteProfileSurveyModal';
import { OtakuLevelBadge } from '../components/OtakuLevelBadge';
import { DailyPromptCard } from '../components/DailyPromptCard';
import { DailyQuestsPanel } from '../components/DailyQuestsPanel';
import { WelcomeBackCard } from '../components/WelcomeBackCard';
import { diffDayKeys, getLocalDayKey, isValidDayKey } from '../lib/dayKey';
import { DailyPickModal } from '../components/DailyPickModal';
import { UnifiedRecommendationHub } from '../components/UnifiedRecommendationHub';
import { TasteMatchSection } from '../components/TasteMatchSection';
import { TASTE_LOOP_EVENTS, trackEvent } from '../lib/analytics';
import { useHowItWorksStore } from '../store/useHowItWorksStore';


import { MemeZone } from '../components/MemeZone';
import { RecentActivityFeed } from '../components/RecentActivityFeed';
import { TodayAiringWidget } from '../components/TodayAiringWidget';
import { AnimeNewsFeed } from '../components/AnimeNewsFeed';
import { CommunityPulse } from '../components/CommunityPulse';
import { OnlineNow } from '../components/OnlineNow';
import { MultiMediaHub } from '../components/MultiMediaHub';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useIsLargeScreen } from '../lib/useMediaQuery';
import { LazyMount } from '../components/LazyMount';

/** Sekme sırası — klavye (ok tuşları) gezinmesi ve roving tabindex bunu kullanır. */
const HOME_TAB_IDS = ['feed', 'activity', 'multimedia', 'memes', 'news'] as const;
type HomeTabId = (typeof HOME_TAB_IDS)[number];

/**
 * Son-görülme takibi (Faz 3, 03 §5.7.2): yerel gün anahtarı (`dayKey` lib)
 * localStorage'da saklanır; bugünle farkı ≥7 günse Hoş Geldin Dönüşü kartı
 * gösterilmeye aday olur. İlk ziyarette önceki gün yoktur → kart çıkmaz.
 * Anlık görüntü modülde bir kez hesaplanır (StrictMode çift mount'unda
 * "bugün" karşılaştırması sıfırlanmasın diye); yazım effect'te yapılır.
 */
const LAST_SEEN_DAY_STORAGE_KEY = 'anisync_last_seen_day';

interface LastSeenSnapshot {
  today: string;
  lastSeenDay: string | null;
  gapDays: number | null;
}

let cachedLastSeenSnapshot: LastSeenSnapshot | null = null;

function readLastSeenSnapshot(): LastSeenSnapshot {
  if (cachedLastSeenSnapshot) return cachedLastSeenSnapshot;
  const today = getLocalDayKey();
  let lastSeenDay: string | null = null;
  try {
    const raw = localStorage.getItem(LAST_SEEN_DAY_STORAGE_KEY);
    if (raw && isValidDayKey(raw)) lastSeenDay = raw;
  } catch {
    // Depolama kapalıysa ilk ziyaret sayılır; kart çıkmaz.
  }
  const gap = lastSeenDay ? diffDayKeys(lastSeenDay, today) : null;
  cachedLastSeenSnapshot = {
    today,
    lastSeenDay,
    gapDays: gap !== null && Number.isFinite(gap) ? gap : null,
  };
  return cachedLastSeenSnapshot;
}

export const Home = () => {
  const { t } = useAppTranslation();
  const isLargeScreen = useIsLargeScreen();
  const navigate = useNavigate();
  const { addForumPost, userProfile, currentUser, activePoll } = useAppStore();
  const { addToast } = useToastStore();

  const [activeTab, setActiveTab] = useState<HomeTabId>('feed');
  const [newPostContent, setNewPostContent] = useState('');

  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isChallengeModalOpen, setIsChallengeModalOpen] = useState(false);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const [isDailyPickOpen, setIsDailyPickOpen] = useState(false);
  const [dailyPickAutoOpened, setDailyPickAutoOpened] = useState(false);
  const dailyPickTriggerRef = React.useRef<HTMLButtonElement>(null);

  /**
   * WAI-ARIA sekmeler deseni: ok tuşları sekmeler arasında gezinir, Home/End
   * ilk/son sekmeye gider. `role="tab"` verip klavye desteğini atlamak, ekran
   * okuyucuya "sekme" deyip klavyeye hiçbir şey vermemek olurdu.
   */
  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    const current = HOME_TAB_IDS.indexOf(activeTab);
    const next =
      e.key === 'ArrowRight'
        ? (current + 1) % HOME_TAB_IDS.length
        : e.key === 'ArrowLeft'
          ? (current - 1 + HOME_TAB_IDS.length) % HOME_TAB_IDS.length
          : e.key === 'Home'
            ? 0
            : HOME_TAB_IDS.length - 1;
    e.preventDefault();
    setActiveTab(HOME_TAB_IDS[next]);
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  const { getOverallProgress, streakDays, totalChallengeXp, selectDay } = useWeeklyChallengeStore();
  const challengeProgress = getOverallProgress();

  /** Günün Görevleri paneli: anket modalı kapanınca oy durumunu tazeler. */
  const [panelRefreshKey, setPanelRefreshKey] = useState(0);

  /** Hoş Geldin Dönüşü (03 §5.7.2): son görülme gününü bugünle işaretle. */
  const welcomeSnapshot = readLastSeenSnapshot();
  useEffect(() => {
    try {
      localStorage.setItem(LAST_SEEN_DAY_STORAGE_KEY, welcomeSnapshot.today);
    } catch {
      // Depolama kapalıysa takip oturumluk kalır; kart da çıkmaz.
    }
  }, [welcomeSnapshot.today]);

  /** Panelden meydan okuma: DailyModalManager deseniyle bugünün günü seçilerek açılır. */
  const openTodayChallenge = () => {
    const jsDay = new Date().getDay();
    selectDay(jsDay === 0 ? 6 : jsDay - 1);
    setIsChallengeModalOpen(true);
  };

  const postInputRef = React.useRef<HTMLTextAreaElement>(null);
  const howItWorksOpen = useHowItWorksStore((s) => s.isOpen);
  const howItWorksSeen = useHowItWorksStore((s) => s.hasSeen);
  const openHowItWorks = useHowItWorksStore((s) => s.open);
  const maybeAutoOpenHowItWorks = useHowItWorksStore((s) => s.maybeAutoOpen);

  /** Günün sorusu yanıtla → feed sekmesine geç, soru ile doldur, odaklan. */
  const handleDailyQuestionAnswer = (question: string) => {
    setActiveTab('feed');
    setNewPostContent(`${question} - `);
    window.setTimeout(() => postInputRef.current?.focus(), 60);
  };

  const location = useLocation();
  useEffect(() => {
    const prompt = (location.state as { engagementPrompt?: unknown } | null)?.engagementPrompt;
    if (typeof prompt !== 'string' || !prompt.trim()) return;
    handleDailyQuestionAnswer(prompt);
    navigate('/', { replace: true, state: {} });
  }, [location.state, navigate]);

  // İlk ziyaret rehberini otomatik aç (günde değil, ilk kez).
  useEffect(() => {
    if (howItWorksSeen) return;
    const timer = window.setTimeout(() => maybeAutoOpenHowItWorks(), 1200);
    return () => window.clearTimeout(timer);
  }, [howItWorksSeen, maybeAutoOpenHowItWorks]);

  const { items: picksToday, personalized: picksPersonalized, state: picksState } = useDailyPicks(1);
  const todayPick = picksToday[0] ?? null;

  // Günün ilk ziyaretinde Günün Önerisi popup'ını otomatik aç.
  // İlk ziyaret rehberi açıkken veya henüz görülmediyse bekle; çakışma olmasın.
  useEffect(() => {
    if (dailyPickAutoOpened || picksState !== 'ready' || !todayPick) return;
    if (howItWorksOpen || !howItWorksSeen) return;
    const todayKey = `anisync_daily_pick_seen_${new Date().toLocaleDateString('en-CA')}`;
    try {
      if (localStorage.getItem(todayKey)) {
        setDailyPickAutoOpened(true);
        return;
      }
      localStorage.setItem(todayKey, '1');
    } catch {
      // localStorage erişilemezse sessizce devam et; popup yine de gösterilir.
    }
    setIsDailyPickOpen(true);
    setDailyPickAutoOpened(true);
  }, [dailyPickAutoOpened, picksState, todayPick, howItWorksOpen, howItWorksSeen]);

  const closeDailyPick = () => {
    setIsDailyPickOpen(false);
    dailyPickTriggerRef.current?.focus();
  };

  const handleViewDailyPick = () => {
    closeDailyPick();
    const source = picksPersonalized ? 'taste' : 'trending';
    trackEvent(TASTE_LOOP_EVENTS.RECOMMENDATION_OPENED, {
      surface: 'daily_pick',
      source,
      result: 'details',
    });
    const path = unifiedDetailPath(todayPick?.id);
    if (path) navigate(path);
  };

  const handleDiscussDailyPick = () => {
    closeDailyPick();
    trackEvent(TASTE_LOOP_EVENTS.RECOMMENDATION_OPENED, {
      surface: 'daily_pick',
      source: picksPersonalized ? 'taste' : 'trending',
      result: 'discussion',
    });
    setActiveTab('feed');
    setNewPostContent(`${t('daily_pick_discussion_prefix', { title: todayPick?.displayTitle ?? '' })} `);
    window.setTimeout(() => postInputRef.current?.focus(), 60);
  };

  const handlePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostContent.trim()) return;
    if (!currentUser) {
      // Misafir gönderileri yalnızca yerel kalır ve yenileyince kaybolur — engellenir
      addToast(t('chat_login_required'), 'info');
      return;
    }

    addForumPost({
      title: t('community_post'),
      content: newPostContent,
      likes: 0,
      replies: 0,
      category: 'Discussion',
      type: 'discussion'
    });
    setNewPostContent('');
    addToast(t('post_shared'), 'success');
  };

  return (
    <div className="w-full min-w-0 max-w-7xl mx-auto flex flex-col lg:flex-row gap-8">
      {/* Başlık/meta SEOManager (App seviyesi, i18n'li) tarafından yönetilir */}

      {/* Main Feed — flex-col: mobilde sekme paneli (composer/feed) widget şeridi,
          OnlineNow, Hoş Geldin ve Günün Görevleri'nin önüne alınır (order-*);
          lg:order-* masaüstündeki mevcut göreli sırayı birebir korur. DOM sırası
          (sekme → panel) ve sidebar düzeni değişmez. */}
      <div className="flex flex-col flex-1 min-w-0 max-w-2xl w-full">
        <div className="order-1 lg:order-1 mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h1 className="text-4xl font-black text-white tracking-tighter uppercase whitespace-pre-wrap">{t('home')}</h1>
            <button
              type="button"
              onClick={openHowItWorks}
              className="min-h-[44px] px-3 py-2 border-2 border-white bg-black text-white font-black uppercase tracking-wider text-[10px] sm:text-xs hover:bg-white hover:text-black transition-colors neo-shadow-white"
            >
              {t('how_it_works_cta')}
            </button>
          </div>
          
          {/* Mobilde tek satırda kaydırılabilir sekme şeridi; masaüstünde tamamı sığar. */}
          <div
            role="tablist"
            aria-label={t('home')}
            onKeyDown={handleTabKeyDown}
            className="flex bg-black border-4 border-white neo-shadow overflow-x-auto hide-scrollbar max-w-full"
          >
            <button 
              role="tab"
              id="home-tab-feed"
              aria-controls="home-tabpanel"
              aria-selected={activeTab === 'feed'}
              tabIndex={activeTab === 'feed' ? 0 : -1}
              onClick={() => setActiveTab('feed')}
              className={cn("shrink-0 min-h-[44px] px-2.5 font-black uppercase tracking-wide text-[10px] sm:text-xs whitespace-nowrap transition-colors cursor-pointer flex items-center justify-center gap-1", activeTab === 'feed' ? "bg-white text-black" : "text-white hover:bg-neutral-900")}
            >
              {t('home_tab_feed')}
            </button>
            <button 
              role="tab"
              id="home-tab-activity"
              aria-controls="home-tabpanel"
              aria-selected={activeTab === 'activity'}
              tabIndex={activeTab === 'activity' ? 0 : -1}
              onClick={() => setActiveTab('activity')}
              className={cn("shrink-0 min-h-[44px] px-2.5 font-black uppercase tracking-wide text-[10px] sm:text-xs whitespace-nowrap transition-colors border-l-4 border-white flex items-center justify-center gap-1 cursor-pointer", activeTab === 'activity' ? "bg-amber-400 text-black" : "text-white hover:bg-neutral-900")}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping shrink-0" />
              <Activity size={14} strokeWidth={3} className={activeTab === 'activity' ? "text-black" : "text-amber-400"} />
              {t('home_tab_activity')}
            </button>
            <button 
              role="tab"
              id="home-tab-multimedia"
              aria-controls="home-tabpanel"
              aria-selected={activeTab === 'multimedia'}
              tabIndex={activeTab === 'multimedia' ? 0 : -1}
              onClick={() => setActiveTab('multimedia')}
              className={cn("shrink-0 min-h-[44px] px-2.5 font-black uppercase tracking-wide text-[10px] sm:text-xs whitespace-nowrap transition-colors border-l-4 border-white flex items-center justify-center gap-1 cursor-pointer", activeTab === 'multimedia' ? "bg-rose-600 text-white" : "text-white hover:bg-neutral-900")}
            >
              <BookOpen size={14} strokeWidth={2.5} className="shrink-0" />
              {t('home_tab_multimedia')}
            </button>
            <button 
              role="tab"
              id="home-tab-memes"
              aria-controls="home-tabpanel"
              aria-selected={activeTab === 'memes'}
              tabIndex={activeTab === 'memes' ? 0 : -1}
              onClick={() => setActiveTab('memes')}
              className={cn("shrink-0 min-h-[44px] px-2.5 font-black uppercase tracking-wide text-[10px] sm:text-xs whitespace-nowrap transition-colors border-l-4 border-white flex items-center justify-center gap-1 cursor-pointer", activeTab === 'memes' ? "bg-cyan-500 text-white" : "text-white hover:bg-neutral-900")}
            >
              {t('home_tab_memes')}
            </button>
            <button 
              role="tab"
              id="home-tab-news"
              aria-controls="home-tabpanel"
              aria-selected={activeTab === 'news'}
              tabIndex={activeTab === 'news' ? 0 : -1}
              onClick={() => setActiveTab('news')}
              className={cn("shrink-0 min-h-[44px] px-2.5 font-black uppercase tracking-wide text-[10px] sm:text-xs whitespace-nowrap transition-colors border-l-4 border-white flex items-center justify-center gap-1 cursor-pointer", activeTab === 'news' ? "bg-cyan-400 text-black" : "text-white hover:bg-neutral-900")}
            >
              <Newspaper size={14} strokeWidth={2.5} className="shrink-0" />
              {t('home_tab_news')}
            </button>
          </div>
        </div>

        {/* Mobil: widget şeridi (sidebar yalnızca lg+ ekranda; mobilde bunlar görünür) */}
        <div className="order-3 lg:order-2 flex lg:hidden gap-2 mb-6 overflow-x-auto hide-scrollbar pb-1 -mx-1 px-1">
          {activePoll && (
            <button
              onClick={() => setIsPollModalOpen(true)}
              className="flex items-center gap-1.5 shrink-0 px-3 py-2 min-h-[44px] bg-black border-2 border-orange-500 text-orange-400 text-[10px] font-black uppercase tracking-wider cursor-pointer"
            >
              <Flame size={14} strokeWidth={2.5} /> {t('daily_poll')}
            </button>
          )}
          <button
            onClick={() => setIsChallengeModalOpen(true)}
            className="flex items-center gap-1.5 shrink-0 px-3 py-2 min-h-[44px] bg-black border-2 border-rose-600 text-rose-400 text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            <Flame size={14} strokeWidth={2.5} /> {t('challenge_title')}
          </button>
          <button
            onClick={() => navigate('/music-quiz')}
            className="flex items-center gap-1.5 shrink-0 px-3 py-2 min-h-[44px] bg-black border-2 border-amber-400 text-amber-400 text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            <Music size={14} strokeWidth={2.5} /> {t('anime_music_quiz')}
          </button>
          <button
            onClick={() => navigate('/watch-party')}
            className="flex items-center gap-1.5 shrink-0 px-3 py-2 min-h-[44px] bg-black border-2 border-rose-500 text-rose-300 text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            <Tv2 size={14} strokeWidth={2.5} /> {t('watch_party_title')}
          </button>
          <button
            onClick={() => setIsTasteModalOpen(true)}
            className="flex items-center gap-1.5 shrink-0 px-3 py-2 min-h-[44px] bg-black border-2 border-cyan-400 text-cyan-300 text-[10px] font-black uppercase tracking-wider cursor-pointer"
          >
            <Sparkles size={14} strokeWidth={2.5} /> {t('taste_badge')}
          </button>
        </div>

        {!isLargeScreen && <OnlineNow variant="compact" className="order-4 lg:order-3 mb-6" />}

        {/* Hoş Geldin Dönüşü kartı (03 §5.7.2) — ≥7 gün aradan dönüşte tek seferlik;
            masaüstünde panelin üstünde, mobilde panelin altında (order-5/lg:order-4) */}
        {welcomeSnapshot.gapDays !== null && welcomeSnapshot.gapDays >= 7 && welcomeSnapshot.lastSeenDay && (
          <div className="order-5 lg:order-4 mb-6">
            <WelcomeBackCard
              gapDays={welcomeSnapshot.gapDays}
              lastSeenDay={welcomeSnapshot.lastSeenDay}
              onOpenPoll={() => setIsPollModalOpen(true)}
            />
          </div>
        )}

        {/* Günün Görevleri paneli (03 §5.5) — ana sütunda, tüm ekranlarda görünür;
            mobilde panelin altında, masaüstünde panelin üstünde (mevcut sıra) */}
        <div className="order-6 lg:order-5 mb-6">
          <DailyQuestsPanel
            onOpenPoll={() => setIsPollModalOpen(true)}
            onOpenChallenge={openTodayChallenge}
            refreshKey={panelRefreshKey}
          />
        </div>

        <div
          role="tabpanel"
          id="home-tabpanel"
          aria-labelledby={`home-tab-${activeTab}`}
          tabIndex={0}
          className="order-2 lg:order-6"
        >
        {activeTab === 'feed' ? (
          <motion.div
            key="feed"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="pb-20"
          >
            {/* Create Post (Twitter/X style) */}
            <div className="bg-black p-4 md:p-6 border-2 border-white/20 neo-shadow-white mb-8">
              <div className="flex gap-4">
                <img src={resolveAvatar(currentUser?.photoURL, userProfile.avatarSeed)} alt="Me" className="w-12 h-12 border-2 border-white bg-white shrink-0 grayscale hover:grayscale-0 transition-all" loading="lazy" decoding="async" />
                <form onSubmit={handlePost} className="flex-1">
                  <textarea 
                    ref={postInputRef}
                    placeholder={t('what_are_you_watching')}
                    value={newPostContent}
                    onChange={(e) => setNewPostContent(e.target.value)}
                    className="w-full bg-transparent border-b-2 border-white/20 px-0 py-2 text-xl font-bold uppercase tracking-wider text-white placeholder-neutral-700 focus:border-rose-500 min-h-[60px] resize-none outline-none transition-colors"
                  />
                  <div className="flex items-center justify-between pt-4 mt-2">
                    <div className="flex items-center gap-3">
                      <button onClick={() => addToast(t('image_feature_soon'), 'info')} type="button" aria-label={t('image_feature_soon')} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-white hover:text-rose-500 transition-colors">
                        <ImageIcon size={24} strokeWidth={2.5} />
                      </button>
                      <button onClick={() => addToast(t('tag_feature_soon'), 'info')} type="button" aria-label={t('tag_feature_soon')} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-white hover:text-rose-500 transition-colors">
                        <SearchIcon size={24} strokeWidth={2.5} />
                      </button>
                    </div>
                    <button 
                      type="submit"
                      disabled={!newPostContent.trim()}
                      className="bg-white text-black border-2 border-white font-black px-8 py-3 uppercase tracking-wider hover:bg-rose-600 hover:text-white transition-all disabled:opacity-50 neo-shadow-white"
                    >
                      {t('share')}
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Community Pulse Social Stream (Watch status, reviews, collection updates) */}
            <CommunityPulse />

            {/* Compact Recent Activity Feed showing community list additions */}
            <RecentActivityFeed compact={true} maxItems={3} />

            {/* Günün Önerisi — popup tetikleyicisi */}
            {picksState === 'ready' && todayPick && (
            <div className="bg-rose-600 p-4 md:p-5 border-2 border-white neo-shadow-white mb-8 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-20 pointer-events-none">
                <Sparkles size={100} strokeWidth={1} />
              </div>
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="mb-1 flex items-center gap-2">
                    <Sparkles size={18} className="text-white" strokeWidth={2.5} />
                    <span className="text-xs font-black uppercase tracking-widest text-white">{t('daily_pick')}{picksPersonalized ? ` · ${t('picks_personalized')}` : ''}</span>
                  </div>
                  <h2 lang="en" className="truncate text-xl font-black uppercase tracking-tight text-white md:text-2xl">{todayPick.title.english || todayPick.title.romaji || todayPick.displayTitle}</h2>
                </div>
                <button
                  ref={dailyPickTriggerRef}
                  type="button"
                  onClick={() => setIsDailyPickOpen(true)}
                  aria-haspopup="dialog"
                  aria-expanded={isDailyPickOpen}
                  className="flex min-h-[44px] items-center gap-2 border-2 border-white bg-black px-4 py-2 text-xs font-black uppercase tracking-wider text-white transition-colors hover:bg-white hover:text-black"
                >
                  <Sparkles size={16} strokeWidth={2.5} /> {t('open_daily_pick')}
                </button>
              </div>
            </div>
            )}

            {/* Zevke göre öneri, küratör seçkisi ve rastgele keşif */}
            <UnifiedRecommendationHub />

            {/* Aynı türleri seçen herkese açık profiller — fetch'i görünür olunca */}
            <LazyMount>
              <TasteMatchSection />
            </LazyMount>

          </motion.div>
        ) : activeTab === 'activity' ? (
          <motion.div
            key="activity"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="pb-20"
          >
            <RecentActivityFeed />
          </motion.div>
        ) : activeTab === 'multimedia' ? (
          <motion.div
            key="multimedia"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            className="pb-20"
          >
            <MultiMediaHub />
          </motion.div>
        ) : activeTab === 'news' ? (
          <motion.div
            key="news"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="pb-20"
          >
            <AnimeNewsFeed />
          </motion.div>
        ) : (
          <motion.div
            key="memes"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="pb-20"
          >
            <MemeZone />
          </motion.div>
        )}
        </div>
      </div>

      {/* Right Sidebar - Widgets */}
      <div className="hidden lg:block w-full lg:w-80 shrink-0 space-y-8">
        
        {/* Recent Community Activity Widget */}
        <div className="bg-black p-6 border-2 border-white/30 neo-shadow-white relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3 border-b-2 border-white/10 pb-3">
            <h2 className="font-black text-white uppercase tracking-widest text-sm flex items-center gap-2">
              <Activity size={18} className="text-amber-400" strokeWidth={2.5} /> {t('live_stream')}
            </h2>
            <span className="px-2 py-0.5 bg-red-600 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 border border-white">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" /> {t('live_badge')}
            </span>
          </div>
          <p className="font-bold text-neutral-400 text-xs uppercase tracking-wide mb-4 leading-relaxed">
            {t('live_stream_desc')}
          </p>
          <button 
            onClick={() => setActiveTab('activity')}
            className="w-full bg-amber-400 text-black font-black uppercase tracking-widest py-2.5 min-h-[44px] border-2 border-black hover:bg-amber-300 transition-all text-xs flex items-center justify-center gap-2 neo-shadow cursor-pointer active:translate-x-0.5 active:translate-y-0.5"
          >
            <Activity size={15} strokeWidth={2.5} /> {t('open_live_stream')} →
          </button>
        </div>

        {isLargeScreen && <OnlineNow />}

        {/* Daily Poll Widget */}
        {activePoll ? (
          <div className="bg-black p-6 border-2 border-white neo-shadow-white relative overflow-hidden group">
            <h2 className="font-black text-white mb-2 flex items-center gap-2 relative z-10 uppercase tracking-widest text-lg">
              <Flame size={24} strokeWidth={2.5} className="text-orange-500" /> {t('daily_poll')}
            </h2>
            <p className="font-bold text-neutral-400 mb-6 relative z-10 uppercase tracking-wider text-sm mt-3">
              {activePoll.question} <span className="text-orange-500">{activePoll.highlight}</span>{activePoll.questionEnd || ''} {t('decide')}
            </p>
            <button 
              onClick={() => setIsPollModalOpen(true)}
              className="w-full bg-white text-black font-black uppercase tracking-widest py-3 border-2 border-white hover:bg-orange-500 hover:border-orange-500 hover:text-white transition-all relative z-10"
            >
              {t('join_poll')}
            </button>
          </div>
        ) : (
          <div className="bg-black p-6 border-2 border-white/20 relative overflow-hidden">
            <h2 className="font-black text-white mb-2 flex items-center gap-2 relative z-10 uppercase tracking-widest text-lg">
              <Flame size={20} strokeWidth={2.5} className="text-neutral-500" /> {t('poll_empty_title')}
            </h2>
            <p className="text-sm text-neutral-400 font-bold mb-2 relative z-10 uppercase tracking-wider mt-3">
              {t('poll_empty_desc')}
            </p>
          </div>
        )}



        {/* Anime Music Quiz Teaser Widget */}
        <div className="bg-black p-5 border-4 border-amber-400 neo-shadow-white relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-amber-400 text-black flex items-center justify-center font-black border border-black shrink-0">
                <Music size={18} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="font-black text-white text-sm uppercase tracking-wider">
                  {t('anime_music_quiz')}
                </h2>
                <span className="text-[10px] text-amber-400 font-bold uppercase">
                  {t('quiz_sub')}
                </span>
              </div>
            </div>
            <span className="text-[9px] font-black uppercase bg-rose-600 text-white px-2 py-0.5 border border-white shrink-0">
              {t('new_badge')}
            </span>
          </div>

          <p className="text-xs text-neutral-300 font-medium leading-relaxed mb-4">
            {t('quiz_desc')}
          </p>

          <button
            onClick={() => navigate('/music-quiz')}
            className="w-full py-2.5 min-h-[44px] bg-amber-400 text-black hover:bg-white font-black text-xs uppercase tracking-wider border-2 border-black flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>{t('start_quiz')}</span>
            <ChevronRight size={14} strokeWidth={3} />
          </button>
        </div>

        {/* Watch Party Widget */}
        <div className="bg-black p-5 border-2 border-amber-400 neo-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-rose-600 text-white flex items-center justify-center font-black border border-white shrink-0">
                <Tv2 size={18} strokeWidth={2.5} />
              </div>
              <div>
                <h2 className="font-black text-white text-sm uppercase tracking-wider">
                  {t('watch_party_title')}
                </h2>
                <span className="text-[10px] text-amber-400 font-bold uppercase flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  {t('live_synced')}
                </span>
              </div>
            </div>
            <span className="text-[9px] font-black uppercase bg-emerald-500 text-black px-1.5 py-0.5 border border-black shrink-0">
              {t('live_badge')}
            </span>
          </div>

          <p className="text-xs text-neutral-300 font-medium leading-relaxed mb-4">
            {t('watch_party_desc')}
          </p>

          <button
            onClick={() => navigate('/watch-party')}
            className="w-full py-2.5 min-h-[44px] bg-rose-600 text-white hover:bg-amber-400 hover:text-black font-black text-xs uppercase tracking-wider border-2 border-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>{t('join_rooms')}</span>
            <ChevronRight size={14} strokeWidth={3} />
          </button>
        </div>

        {/* Today's Airing Anime Widget */}
        {isLargeScreen && <TodayAiringWidget />}

        {/* Weekly 50-Challenge Loop Widget */}
        <div className="bg-black p-5 border-4 border-rose-600 neo-shadow-white relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="bg-rose-600 text-white font-black text-[10px] px-2 py-0.5 border border-white uppercase flex items-center gap-1">
              <Flame size={12} /> {t('daily_questions')}
            </span>
            <span className="text-[10px] text-amber-400 font-mono font-bold uppercase">
              {t('challenge_progress', { done: challengeProgress.completedCount, percent: challengeProgress.percent })}
            </span>
          </div>
          <h2 className="font-black text-white text-sm uppercase tracking-wider mb-1">
            {t('challenge_title')}
          </h2>
          <p className="text-xs text-neutral-300 font-medium leading-relaxed mb-3">
            {t('challenge_desc', { xp: totalChallengeXp })}
          </p>
          <div className="h-2 w-full bg-neutral-900 border border-white/20 mb-3 overflow-hidden">
            <div 
              className="h-full bg-rose-500 transition-all duration-300"
              style={{ width: `${challengeProgress.percent}%` }}
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setIsChallengeModalOpen(true)}
              className="flex-1 py-2 bg-neutral-900 hover:bg-neutral-800 text-white font-black text-xs uppercase border-2 border-white/40 flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>{t('quick_open')}</span>
            </button>
            <button
              onClick={() => navigate('/challenge')}
              className="flex-1 py-2 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider border-2 border-white flex items-center justify-center gap-1 cursor-pointer shadow-[2px_2px_0px_0px_#fff]"
            >
              <span>{t('full_page')}</span>
              <ChevronRight size={14} strokeWidth={3} />
            </button>
          </div>
        </div>

        {/* Anime Taste Profiler Survey Widget */}
        <div className="bg-black p-5 border-4 border-amber-400 neo-shadow relative overflow-hidden group">
          <div className="flex items-center justify-between mb-2">
            <span className="bg-amber-400 text-black font-black text-[10px] px-2 py-0.5 border border-black uppercase flex items-center gap-1">
              <Sparkles size={12} /> {t('taste_badge')}
            </span>
            <span className="text-[10px] text-cyan-400 font-mono font-bold uppercase">
              {t('home_otaku_dna')}
            </span>
          </div>
          <h2 className="font-black text-white text-sm uppercase tracking-wider mb-1">
            {t('taste_title')}
          </h2>
          <p className="text-xs text-neutral-300 font-medium leading-relaxed mb-4">
            {t('taste_desc')}
          </p>
          <button
            onClick={() => setIsTasteModalOpen(true)}
            className="w-full py-2.5 min-h-[44px] bg-amber-400 hover:bg-white text-black font-black text-xs uppercase tracking-wider border-2 border-black flex items-center justify-center gap-2 transition-colors cursor-pointer neo-shadow"
          >
            <span>{t('build_taste_profile')}</span>
            <ChevronRight size={14} strokeWidth={3} />
          </button>
        </div>

        {/* Otaku Rübesi — XP & Seviye */}
        <OtakuLevelBadge />

        {/* Günün Sorusu — herkes aynı soruyu görür */}
        <DailyPromptCard onAnswer={handleDailyQuestionAnswer} />

      </div>
    
      <DailyPollModal
        isOpen={isPollModalOpen}
        onClose={() => {
          setIsPollModalOpen(false);
          setPanelRefreshKey((k) => k + 1);
        }}
      />

      <DailyChallengeModal 
        isOpen={isChallengeModalOpen}
        onClose={() => setIsChallengeModalOpen(false)}
      />

      <TasteProfileSurveyModal
        isOpen={isTasteModalOpen}
        onClose={() => setIsTasteModalOpen(false)}
      />

      <DailyPickModal
        open={isDailyPickOpen}
        anime={todayPick}
        personalized={picksPersonalized}
        onClose={closeDailyPick}
        onViewDetails={handleViewDailyPick}
        onDiscuss={handleDiscussDailyPick}
      />
    </div>
  );
};
