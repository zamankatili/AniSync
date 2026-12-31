import React, { useState, useEffect, useRef, Suspense } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, List, User, Users, Search, Loader2, LogIn, Compass, LayoutList, Calendar, Grid3X3, Music2, Tv2, Flame, Sparkles, MoreHorizontal, X as CloseIcon, Gamepad2, Dices, ChevronRight, Mic2, BookOpen, Terminal, ShieldAlert, Clapperboard, Lock, StickyNote } from 'lucide-react';
import { cn, getSafeImageUrl, handleImageError, getReadableTextColor } from '../lib/utils';
import { animeDetailPath } from '../lib/mediaLinks';
import { motion, AnimatePresence } from 'motion/react';
import { ToastContainer } from './Toast';
import { useAnimeData } from '../hooks/useAnimeData';
import {
  useAuthState,
  useUserProfile,
  useWatchlist,
  useWatchlistActions,
} from '../hooks/useAppStoreSelectors';
import { useToastStore } from '../store/useToastStore';
import { AuthModal } from './AuthModal';
import { DailyModalManager } from './DailyModalManager';
import { HowItWorksModal } from './HowItWorksModal';
import { XpBridge } from './XpBridge';
import { resolveAvatar } from '../lib/avatar';
import { AnimeRadioPlayer } from './AnimeRadioPlayer';
import { ThemeSwitcher } from './ThemeSwitcher';
import { GlobalChat } from './GlobalChat';
import { usePresenceHeartbeat } from '../hooks/usePresence';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useReminderStore } from '../store/useReminderStore';
import { useThemeStore, THEME_CONFIGS } from '../store/useThemeStore';
import { useModalStore } from '../store/useModalStore';

import { useDialogA11y } from '../hooks/useDialogA11y';
import { AnimeErrorBoundary } from './AnimeErrorBoundary';
import { Footer } from './Footer';
import { SoundStateIcon } from './icons/SoundIcons';
import { feedback } from '../lib/feedback';

// P1-6: ağır, sık kullanılmayan modallar ilk açılışa kadar entry'de taşınmaz.
// İlk açıldığında lazy chunk iner; sonrasında mount'lu kalır (durum/animasyon korunur).
// AuthModal, DailyModalManager, GlobalChat (FAB) ve HowItWorks bilinçli statik.
// Ambiyans katmanı dekoratif ve etkileşim gerektirmiyor: entry'den çıkarıldı
// (SeasonalAmbience + AmbienceControl + lib/ambience ≈ 74 kB ham).
const AiringScheduleModal = React.lazy(() =>
  import('./AiringScheduleModal').then((m) => ({ default: m.AiringScheduleModal })),
);
const GlobalSearchModal = React.lazy(() =>
  import('./GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })),
);
const ErrorConsoleModal = React.lazy(() =>
  import('./ErrorConsoleModal').then((m) => ({ default: m.ErrorConsoleModal })),
);
const SeasonalAmbience = React.lazy(() =>
  import('./SeasonalAmbience').then((m) => ({ default: m.SeasonalAmbience })),
);
const AmbienceControl = React.lazy(() =>
  import('./AmbienceControl').then((m) => ({ default: m.AmbienceControl })),
);

// Sol kenarlık menüsü — gruplu ve ölçeklenebilir yapı.
// Her grup bir bölüm başlığı (i18n) ve maddelerden oluşur; sıra mobil alt menüyle tutarlıdır.
const NAV_GROUPS: { sectionKey: string; items: { path: string; labelKey: string; icon: any; requiresAuth?: boolean }[] }[] = [
  {
    sectionKey: 'nav_section_browse',
    items: [
      { path: '/', labelKey: 'home', icon: Home },
      { path: '/discover', labelKey: 'discover', icon: Compass },
      { path: '/calendar', labelKey: 'calendar', icon: Calendar },
      { path: '/list', labelKey: 'my_list', icon: List },
      { path: '/lists', labelKey: 'top_lists', icon: LayoutList },
    ],
  },
  {
    sectionKey: 'nav_section_social',
    items: [
      { path: '/watch-party', labelKey: 'watch_party', icon: Tv2, requiresAuth: true },
      { path: '/online', labelKey: 'online_nav', icon: Users },
      { path: '/confessions', labelKey: 'confession_nav', icon: StickyNote },
      { path: '/music-quiz', labelKey: 'music_quiz', icon: Music2 },
      { path: '/voice-duel', labelKey: 'voice_duel', icon: Mic2 },
      { path: '/arcade', labelKey: 'arcade', icon: Gamepad2 },
      { path: '/text-adventure', labelKey: 'text_adventure', icon: Terminal },
      { path: '/dle', labelKey: 'dle', icon: Sparkles },
      { path: '/challenge', labelKey: 'weekly_challenge', icon: Flame },
    ],
  },
  {
    sectionKey: 'nav_section_explore',
    items: [
      { path: '/lore', labelKey: 'fan_lore', icon: BookOpen },
      { path: '/scenes', labelKey: 'nav_iconic_scenes', icon: Clapperboard },
      { path: '/expeditions', labelKey: 'exp_title', icon: Compass },
      { path: '/grid-maker', labelKey: 'grid_maker', icon: Grid3X3, requiresAuth: true },
      { path: '/anime-life-sim', labelKey: 'anime_life_sim', icon: Dices },
    ],
  },
  {
    sectionKey: 'nav_section_account',
    items: [
      { path: '/profile', labelKey: 'profile', icon: User, requiresAuth: true },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

// Mobil alt menüde en fazla 5 birincil sekme gösterilir (taşmayı önler).
const PRIMARY_NAV_PATHS = ['/', '/discover', '/list', '/calendar', '/profile'];
const PRIMARY_NAV_ITEMS = NAV_ITEMS.filter((item) => PRIMARY_NAV_PATHS.includes(item.path));
const MORE_GROUPS = NAV_GROUPS
  .map((group) => ({ ...group, items: group.items.filter((item) => !PRIMARY_NAV_PATHS.includes(item.path)) }))
  .filter((group) => group.items.length > 0);

const LANGUAGES = [
  { code: 'tr', short: 'TR', label: 'Türkçe' },
  { code: 'en', short: 'EN', label: 'English' },
  { code: 'ja', short: 'JA', label: '日本語' },
  { code: 'fr', short: 'FR', label: 'Français' },
];

export const Layout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t, i18n } = useAppTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const isAuthModalOpen = useModalStore((s) => s.stack.includes('auth'));
  const isGlobalSearchOpen = useModalStore((s) => s.stack.includes('globalSearch'));
  const isErrorConsoleOpen = useModalStore((s) => s.stack.includes('errorConsole'));
  // P1-6 lazy-mount mandalları: ilgili modal store'da bir kez açıldıysa mount'lu say.
  const [hasOpenedAiringSchedule, setHasOpenedAiringSchedule] = useState(false);
  const [hasOpenedGlobalSearch, setHasOpenedGlobalSearch] = useState(false);
  const [hasOpenedErrorConsole, setHasOpenedErrorConsole] = useState(false);
  const openModal = useModalStore((s) => s.open);
  const closeModal = useModalStore((s) => s.close);
  const [isMoreNavOpen, setIsMoreNavOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);

  const { searchAnime, data: searchResults, loading: searchLoading } = useAnimeData();
  const watchlist = useWatchlist();
  const { addToWatchlist } = useWatchlistActions();
  const userProfile = useUserProfile();
  const { currentUser, authLoading } = useAuthState();
  const { addToast } = useToastStore();
  const {
    reminders,
    openScheduleModal,
    isScheduleModalOpen,
    closeScheduleModal,
    modalInitialTab,
    initReminders,
    playChimeSound,
    getTimeUntilAiring
  } = useReminderStore();
  const { checkAutoTheme, currentTheme } = useThemeStore();
  const activeConfig = THEME_CONFIGS[currentTheme] || THEME_CONFIGS.noon;
  const searchRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const moreNavPanelRef = useRef<HTMLDivElement>(null);
  // Mobil "Daha fazla" çekmecesi gerçek bir dialog: sözleşmeye al (Esc/tuzak/odak-iadesi/scroll kilidi).
  useDialogA11y(moreNavPanelRef, { active: isMoreNavOpen, onClose: () => setIsMoreNavOpen(false) });
  const notifiedRemindersRef = useRef<Set<string>>(new Set());
  usePresenceHeartbeat(currentUser?.uid ?? null);

  // Ban bilgisi `users/{uid}` dinleyicisinden gelir; yazma kuralları da aynı alanı okur.
  const banActive = Boolean(currentUser && userProfile.banUntil && userProfile.banUntil > Date.now());
  const banEndsAt = banActive && userProfile.banUntil
    ? new Date(userProfile.banUntil).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
    : '';

  // Global keyboard shortcut for search (Cmd+K / Ctrl+K)
  // Başka modal açıkken aramayı açma; arama açıksa kapat.
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const state = useModalStore.getState();
        if (state.top() === 'globalSearch') {
          state.close('globalSearch');
        } else if (state.stack.length === 0) {
          state.open('globalSearch');
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    initReminders();
    checkAutoTheme();
    const themeTimer = setInterval(checkAutoTheme, 60000 * 5);
    return () => clearInterval(themeTimer);
  }, [initReminders, checkAutoTheme]);

  // Periodic reminder alert checker (every 60 seconds)
  useEffect(() => {
    const notifiedMap = notifiedRemindersRef.current;

    const checkReminders = () => {
      reminders.forEach((rem) => {
        const timeInfo = getTimeUntilAiring(rem.day, rem.timeTR);
        if (timeInfo.isToday && timeInfo.days === 0 && timeInfo.hours === 0 && timeInfo.minutes <= (rem.notifyBeforeMinutes || 15)) {
          const key = `${rem.mal_id}_${new Date().toDateString()}`;
          if (!notifiedMap.has(key)) {
            notifiedMap.add(key);
            if (rem.soundEnabled) playChimeSound();
            addToast(t('reminder_toast', { title: rem.title_english || rem.title, time: rem.timeTR }), 'info');
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted' && rem.browserNotify) {
              new Notification(t('reminder_notify_title', { title: rem.title_english || rem.title }), {
                body: rem.currentEpisode
                  ? t('reminder_notify_body_ep', { episode: rem.currentEpisode, time: rem.timeTR })
                  : t('reminder_notify_body', { time: rem.timeTR }),
                icon: rem.image,
              });
            }
          }
        }
      });
    };

    checkReminders();
    const interval = setInterval(checkReminders, 60000);
    return () => clearInterval(interval);
  }, [reminders, getTimeUntilAiring, playChimeSound, addToast]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sayfa değişince mobil "daha fazla" ve dil menülerini kapat
  useEffect(() => {
    setIsMoreNavOpen(false);
    setIsLangMenuOpen(false);
  }, [location.pathname]);

  // Yeni kayıt olanları nazikçe karşılama akışına yönlendir (anlık tanıtım yok)
  useEffect(() => {
    try {
      if (authLoading || !currentUser) return;
      if (localStorage.getItem('anisync_onboarding_pending') !== '1') return;
      if (location.pathname === '/onboarding') return;
      navigate('/onboarding', { replace: true });
    } catch {
      // localStorage kapalıysa engelleme
    }
  }, [authLoading, currentUser, location.pathname, navigate]);

  // Açık modal/dialog varken body ve main scroll kilidi useDialogA11y'de
  // (ref-count'lu) yönetilir; burada ayrıca main'e dokunulmaz.

  // Çekmece açıkken merkezi modal kaydına yaz (DailyPollModal self-registration deseni):
  // Ctrl+K guard'ı çekmeceyi görünür sayar.
  useEffect(() => {
    if (!isMoreNavOpen) return;
    useModalStore.getState().open('mobileMoreNav');
    return () => {
      useModalStore.getState().close('mobileMoreNav');
    };
  }, [isMoreNavOpen]);

  // P1-6: lazy modallar ilk açık sinyalinde mount edilir, sonra canlı kalır.
  useEffect(() => {
    if (isScheduleModalOpen) setHasOpenedAiringSchedule(true);
    if (isGlobalSearchOpen) setHasOpenedGlobalSearch(true);
    if (isErrorConsoleOpen) setHasOpenedErrorConsole(true);
  }, [isScheduleModalOpen, isGlobalSearchOpen, isErrorConsoleOpen]);

  const changeLanguage = (code: string) => {
    i18n.changeLanguage(code);
    setIsLangMenuOpen(false);
  };

  const currentLang = (i18n.language || 'tr').split('-')[0];

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim().length > 2) {
        searchAnime(searchQuery);
        setIsSearchOpen(true);
      } else {
        setIsSearchOpen(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery, searchAnime]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (searchResults && searchResults.length > 0) {
        setIsSearchOpen(false);
        const topResult = searchResults[0];
        setSearchQuery('');
        const path = animeDetailPath(topResult);
        if (path) navigate(path);
      } else if (searchQuery.trim().length > 0) {
        searchAnime(searchQuery);
        setIsSearchOpen(true);
      }
    } else if (e.key === 'Escape') {
      setIsSearchOpen(false);
    }
  };

  return (
    <div className="flex h-dvh bg-transparent text-neutral-100 font-sans overflow-hidden selection:bg-rose-500 selection:text-white relative">
      {/* Dynamic Atmospheric Ambient Glow Layer */}
      <div 
        className="pointer-events-none fixed inset-0 -z-10 transition-all duration-700 opacity-70"
        style={{
          background: `radial-gradient(ellipse at 50% -5%, ${activeConfig.glowColor} 0%, transparent 60%)`
        }}
      />

      {/* Klavye kullanıcıları için içeriğe atlama bağlantısı */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:bg-white focus:text-black focus:px-4 focus:py-2 focus:border-4 focus:border-black focus:font-black focus:uppercase focus:text-xs"
      >
        {t('skip_to_content')}
      </a>

      {/* Seasonal ambience (decorative; no weather/live data) */}
      <Suspense fallback={null}>
        <SeasonalAmbience />
      </Suspense>

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 xl:w-72 border-r-2 border-white/20 bg-black/85 backdrop-blur-md p-5 safe-area-top overflow-y-auto [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.25)_transparent]">
        <div className="flex items-center gap-3 mb-6 px-1">
          <div
            className="w-10 h-10 border-2 border-white flex items-center justify-center font-black text-xl neo-shadow-white transition-colors duration-500 shrink-0"
            style={{ backgroundColor: activeConfig.accentColor, color: getReadableTextColor(activeConfig.accentColor) }}
          >
            A
          </div>
          <div className="min-w-0">
            <div className="text-2xl font-black tracking-tighter uppercase text-white leading-none">AniSync</div>
            <span className="text-[9px] font-black uppercase tracking-widest text-neutral-400 block truncate">
              {t(`theme_${activeConfig.id}_name`).split(' ')[0]}
            </span>
          </div>
        </div>

        <nav className="flex-1 flex flex-col">
          {NAV_GROUPS.map((group) => (
            <div key={group.sectionKey} className="mb-2 last:mb-0">
              <div className="flex items-center gap-2 px-3 pt-3 pb-1.5">
                <span
                  className="w-1.5 h-1.5 shrink-0"
                  style={{ backgroundColor: activeConfig.accentColor }}
                  aria-hidden="true"
                />
                <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-500">
                  {t(group.sectionKey)}
                </h2>
                <div className="flex-1 h-px bg-white/10" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                {group.items.map((item) => (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.path === '/' || item.path === '/list'}
                    style={({ isActive }) => isActive ? {
                      backgroundColor: activeConfig.accentColor,
                      borderColor: activeConfig.accentColor,
                      boxShadow: `4px 4px 0px 0px ${activeConfig.secondaryColor}`,
                      color: getReadableTextColor(activeConfig.accentColor)
                    } : undefined}
                    className={({ isActive }) => cn(
                      "flex items-center gap-3 px-3 py-2.5 border-2 transition-all font-bold uppercase tracking-wide text-[13px] whitespace-nowrap min-h-[44px]",
                      !isActive && "border-transparent text-neutral-300 hover:text-white hover:border-white/20 hover:bg-white/5"
                    )}
                  >
                    <item.icon size={19} strokeWidth={2.25} className="shrink-0" />
                    <span className="truncate">{t(item.labelKey)}</span>
                    {item.requiresAuth && !currentUser && (
                      <span className="ml-auto flex shrink-0 items-center" aria-hidden="true">
                        <Lock size={12} strokeWidth={2.5} />
                        <span className="sr-only">{t('login_required')}</span>
                      </span>
                    )}
                    {item.path === '/anime-life-sim' && (
                      <span className="ml-auto text-[8px] font-black uppercase px-1.5 py-0.5 bg-rose-600 text-white border border-white shrink-0">
                        {t('new_badge')}
                      </span>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar alt bilgisi — tema + telif */}
        <div className="mt-4 pt-4 border-t-2 border-white/10 px-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] font-black uppercase tracking-widest text-neutral-600">
              AniSync LOGOS
            </span>
            <a
              href="https://anisync-tau.vercel.app/"
              className="text-[9px] font-black uppercase tracking-widest text-neutral-600 hover:text-white transition-colors flex items-center gap-1"
              target="_blank"
              rel="noreferrer"
            >
              {t('about')} <ChevronRight size={10} strokeWidth={3} />
            </a>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main id="main-content" tabIndex={-1} ref={mainRef} className="flex-1 min-w-0 flex flex-col h-full relative overflow-y-auto overflow-x-hidden scroll-smooth safe-area-top outline-none">
        {/* Dynamic Atmospheric Top Ambiance Bar */}
        <div 
          className="h-1.5 w-full shrink-0 transition-all duration-700 z-50 sticky top-0"
          style={{
            background: `linear-gradient(90deg, ${activeConfig.accentColor}, ${activeConfig.secondaryColor}, ${activeConfig.accentColor})`
          }}
        />

        {/* Mobile Header */}
        <header className="md:hidden flex items-center justify-between gap-2 p-2 sm:p-4 border-b-2 border-white/20 bg-black/90 backdrop-blur-md sticky top-1.5 z-50">
           {isSearchOpen ? (
             <div className="flex-1 min-w-0 flex gap-2 items-center relative" ref={searchRef}>
               <input 
                 type="text" 
                 placeholder={t('search_placeholder')} aria-label={t('search_placeholder')} 
                 autoFocus
                 value={searchQuery}
                 onChange={(e) => setSearchQuery(e.target.value)}
                 onKeyDown={handleSearchKeyDown}
                 className="flex-1 bg-black border-2 border-white/30 py-2 px-3 text-sm focus:outline-none focus:border-rose-500 font-bold uppercase tracking-wider text-white placeholder-neutral-600 transition-all neo-shadow"
               />
               <button type="button" aria-label={t('close')} onClick={() => { setIsSearchOpen(false); setSearchQuery(''); }} className="touch-target shrink-0 text-white border-2 border-white/20 hover:bg-rose-600 font-black neo-shadow-white transition-transform active:scale-95">
                 X
               </button>
               
               {/* Mobile Search Results */}
               <AnimatePresence>
                 {searchQuery.length > 2 && (
                   <motion.div 
                     initial={{ opacity: 0, y: 10 }}
                     animate={{ opacity: 1, y: 0 }}
                     exit={{ opacity: 0, y: 10 }}
                     className="absolute top-full left-0 right-0 max-w-full mt-2 bg-black border-2 border-white neo-shadow-white max-h-80 overflow-y-auto"
                   >
                     {searchLoading ? (
                        <div className="p-4 flex justify-center"><Loader2 className="animate-spin text-rose-500" /></div>
                     ) : searchResults && searchResults.length > 0 ? (
                       <div className="p-2">
                         {searchResults.slice(0, 5).map(anime => (
                           <button type="button" 
                             key={anime.mal_id} 
                             onClick={() => {
                                 setIsSearchOpen(false);
                                 setSearchQuery('');
                                 const path = animeDetailPath(anime);
                                 if (path) navigate(path);
                             }}
                             className="flex w-full gap-2 p-2 text-left hover:bg-white/10 border-b border-white/10 last:border-0 transition-colors group"
                           >
                             <img 
                               src={getSafeImageUrl(anime.images.webp.image_url)} 
                               alt={anime.title} 
                               className="w-10 h-14 object-cover border border-white/20" 
                               referrerPolicy="no-referrer" 
                               onError={handleImageError} loading="lazy" decoding="async" />
                             <div className="flex-1 flex flex-col justify-center">
                               <h4 className="text-xs font-black uppercase text-white line-clamp-1">{anime.title_english || anime.title}</h4>
                             </div>
                           </button>
                         ))}
                       </div>
                     ) : (
                       <div className="p-4 text-center text-neutral-500 text-xs font-bold uppercase tracking-wider">
                         {t('no_results')}
                       </div>
                     )}
                   </motion.div>
                 )}
               </AnimatePresence>
             </div>
           ) : (
             <>
               <div className="flex min-w-0 items-center gap-1 sm:gap-2">
                 <div 
                   className="w-8 h-8 border-2 border-white flex items-center justify-center font-black uppercase transition-colors duration-500 shrink-0"
                   style={{ backgroundColor: activeConfig.accentColor, color: getReadableTextColor(activeConfig.accentColor) }}
                 >
                   A
                 </div>
                 <span className="min-w-0 font-black text-white uppercase tracking-tighter text-lg sm:text-xl truncate">AniSync</span>
               </div>

               <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                 {/* Atmosphere Theme Switcher — çok dar ekranlarda taşmayı önlemek için gizli */}
                 <div className="hidden min-[430px]:block">
                 <ThemeSwitcher />
                 </div>

                 {/* Language Picker */}
                 <div className="relative">
                   <button
                     type="button"
                     aria-haspopup="menu"
                     aria-expanded={isLangMenuOpen}
                     aria-label={`${t('language')}: ${currentLang.toUpperCase()}`}
                     onClick={() => setIsLangMenuOpen((v) => !v)}
                     className="touch-target shrink-0 px-1.5 sm:px-2 text-white border-2 border-transparent hover:border-white/20 uppercase font-black text-xs transition-transform active:scale-95"
                   >
                     {currentLang.toUpperCase()}
                   </button>
                   {isLangMenuOpen && (
                     <>
                       <div className="fixed inset-0 z-40" onClick={() => setIsLangMenuOpen(false)} />
                       <div role="menu" className="absolute top-full right-0 mt-2 w-36 bg-black border-2 border-white neo-shadow-white flex flex-col z-50">
                         {LANGUAGES.map((lang) => (
                           <button
                             key={lang.code}
                             role="menuitem"
                             onClick={() => changeLanguage(lang.code)}
                             className={cn(
                               'px-3 py-2.5 text-left font-black uppercase text-xs min-h-[44px] hover:bg-white hover:text-black transition-colors',
                               currentLang === lang.code ? 'bg-white text-black' : 'text-white'
                             )}
                           >
                             <span className="inline-block w-7">{lang.short}</span>
                             <span className="normal-case font-bold">{lang.label}</span>
                           </button>
                         ))}
                       </div>
                     </>
                   )}
                 </div>

                 {/* Global Search Button */}
                 <button onClick={() => { feedback('open'); openModal('globalSearch'); }} aria-label={t('search_placeholder')} className="touch-target shrink-0 text-white border-2 border-transparent hover:border-white/20 transition-transform active:scale-95">
                   <Search size={20} strokeWidth={2.5} />
                 </button>

                 {/* Airing Schedule & Reminders Bell */}
                 <button 
                   onClick={() => { feedback('open'); openScheduleModal('reminders'); }} 
                   aria-label={reminders.length > 0 ? `${t('reminders')} (${reminders.length})` : t('reminders')} className="touch-target relative shrink-0 text-white border-2 border-transparent hover:border-white/20 transition-transform active:scale-95"
                   title={t('reminders')}
                 >
                   <span className="fb-pop inline-flex" key={reminders.length > 0 ? 'has' : 'none'}>
                      <SoundStateIcon state="notification" size={20} />
                    </span>
                   {reminders.length > 0 && (
                     <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-amber-400 rounded-full border border-black animate-pulse" />
                   )}
                 </button>

                 {!authLoading && !currentUser && (
                   <button 
                     onClick={() => { feedback('open'); openModal('auth'); }}
                      className="inline-flex min-h-[44px] shrink-0 items-center justify-center px-2 py-1.5 bg-white text-black border-2 border-white font-black uppercase tracking-wide text-[10px] neo-shadow-white transition-transform active:translate-x-0.5 active:translate-y-0.5"
                   >
                     {t('login')}
                   </button>
                 )}
                 {!authLoading && currentUser && (
                   <button type="button" 
                     onClick={() => navigate('/profile')}
                     aria-label={t('profile')} className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center"
                   >
                     <div className="w-9 h-9 shrink-0 bg-white flex items-center justify-center overflow-hidden border-2 border-white p-[2px]">
                       <img src={resolveAvatar(currentUser.photoURL, userProfile.avatarSeed)} alt={userProfile.name || ''} className="w-full h-full grayscale hover:grayscale-0 transition-all" loading="lazy" decoding="async" />
                     </div>
                   </button>
                 )}
               </div>
             </>
           )}
        </header>

        {/* Desktop Topbar */}
        <header className="hidden md:flex items-center justify-between p-6 sticky top-1.5 z-50 bg-black/90 backdrop-blur-md border-b-2 border-white/10">
           <button
             type="button"
             onClick={() => { feedback('open'); openModal('globalSearch'); }}
             className="relative w-96 flex-1 max-w-xl cursor-pointer group text-left"
           >
             <Search size={20} strokeWidth={2.5} className="absolute left-4 top-1/2 -translate-y-1/2 text-white group-hover:text-rose-500 transition-colors" />
             <div 
               className="w-full bg-black border-2 border-white/30 group-hover:border-white py-3 pl-12 pr-20 text-sm font-bold uppercase tracking-wider text-neutral-400 group-hover:text-white transition-all flex items-center justify-between neo-shadow"
             >
               <span>{t('search_placeholder')}</span>
               <span className="text-[10px] bg-neutral-800 text-neutral-300 border border-neutral-700 px-2 py-0.5 font-black uppercase tracking-widest">
                 Ctrl + K
               </span>
             </div>
           </button>
           
           <div className="flex items-center gap-4 ml-6">
             {/* Atmospheric Theme Switcher */}
             <ThemeSwitcher />

             {/* Seasonal Ambience */}
             <Suspense fallback={null}>
               <AmbienceControl />
             </Suspense>

             {/* Language Dropdown */}
             <div className="relative">
               <button
                 type="button"
                 aria-haspopup="menu"
                 aria-expanded={isLangMenuOpen}
                 aria-label={`${t('language')}: ${currentLang.toUpperCase()}`}
                 onClick={() => setIsLangMenuOpen((v) => !v)}
                 className="flex items-center gap-1 w-12 h-12 justify-center border-2 border-white/20 hover:border-white hover:bg-white hover:text-black text-white transition-all bg-black font-black uppercase text-xs"
               >
                 {currentLang.toUpperCase()}
               </button>
               {isLangMenuOpen && (
                 <>
                   <div className="fixed inset-0 z-40" onClick={() => setIsLangMenuOpen(false)} />
                   <div role="menu" className="absolute top-full right-0 mt-2 w-36 bg-black border-2 border-white neo-shadow-white flex flex-col z-50">
                     {LANGUAGES.map((lang) => (
                       <button
                         key={lang.code}
                         role="menuitem"
                         onClick={() => changeLanguage(lang.code)}
                         className={cn(
                           'px-3 py-2.5 text-left font-black uppercase text-xs min-h-[44px] hover:bg-white hover:text-black transition-colors',
                           currentLang === lang.code ? 'bg-white text-black' : 'text-white'
                         )}
                       >
                         <span className="inline-block w-7">{lang.short}</span>
                         <span className="normal-case font-bold">{lang.label}</span>
                       </button>
                     ))}
                   </div>
                 </>
               )}
             </div>

             {/* Airing Schedule & Reminders Bell Button */}
             <button 
               onClick={() => { feedback('open'); openScheduleModal('reminders'); }} 
               className="w-12 h-12 flex items-center justify-center border-2 border-white/20 hover:border-amber-400 hover:bg-amber-400 hover:text-black text-white transition-all bg-black relative cursor-pointer"
               title={t('airing_title')}
             >
               <span className="fb-pop inline-flex" key={reminders.length > 0 ? 'has' : 'none'}>
                      <SoundStateIcon state="notification" size={20} />
                    </span>
               {reminders.length > 0 && (
                 <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.2 bg-amber-400 text-black font-black text-[10px] border border-black neo-shadow-2-black">
                   {reminders.length}
                 </span>
               )}
             </button>
             
             {authLoading ? (
               <div className="w-12 h-12 border-2 border-white/20 bg-white/5 animate-pulse"></div>
             ) : currentUser ? (
               <div 
                 onClick={() => navigate('/profile')}
                 className="w-12 h-12 border-2 border-white cursor-pointer bg-white p-[2px]"
               >
                 <div className="w-full h-full bg-black flex items-center justify-center overflow-hidden">
                   <img src={resolveAvatar(currentUser.photoURL, userProfile.avatarSeed)} alt={userProfile.name || ''} className="w-full h-full grayscale hover:grayscale-0 transition-all" loading="lazy" decoding="async" />
                 </div>
               </div>
             ) : (
               <button 
                 onClick={() => { feedback('open'); openModal('auth'); }}
                  className="flex items-center gap-2 border-2 border-white bg-white hover:bg-rose-600 hover:border-rose-600 hover:text-white text-black px-6 py-3 font-black uppercase tracking-wider transition-all neo-shadow-white active:scale-95"
               >
                 <LogIn size={18} strokeWidth={2.5} /> {t('login')}
               </button>
             )}
           </div>
        </header>

        {banActive && (
          <div role="status" className="border-b-4 border-rose-500 bg-rose-950/70 px-4 py-3">
            <div className="max-w-7xl mx-auto flex items-start gap-3">
              <ShieldAlert size={18} strokeWidth={2.5} className="text-rose-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wider text-rose-300">
                  {t('restriction_banner_title')}
                </p>
                <p className="text-[11px] font-bold text-rose-100/85">
                  {t('restriction_banner_body', { date: banEndsAt })}
                </p>
                {userProfile.banReason && (
                  <p className="text-[11px] font-bold text-rose-200/70 break-words">
                    {t('restriction_banner_reason', { reason: userProfile.banReason })}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="p-4 md:p-6 pb-28 md:pb-6 flex-1">
          <AnimeErrorBoundary>
            <Outlet />
          </AnimeErrorBoundary>
          <Footer />
        </div>
      </main>

      <AuthModal isOpen={isAuthModalOpen} onClose={() => closeModal('auth')} />
      <HowItWorksModal />
      <DailyModalManager />
      <XpBridge />
      {(hasOpenedAiringSchedule || isScheduleModalOpen) && (
        <Suspense fallback={null}>
          <AiringScheduleModal
            isOpen={isScheduleModalOpen}
            onClose={closeScheduleModal}
            initialTab={modalInitialTab}
          />
        </Suspense>
      )}
      <AnimeErrorBoundary>
        <GlobalChat />
      </AnimeErrorBoundary>
      <AnimeRadioPlayer />
      {(hasOpenedGlobalSearch || isGlobalSearchOpen) && (
        <Suspense fallback={null}>
          <GlobalSearchModal isOpen={isGlobalSearchOpen} onClose={() => closeModal('globalSearch')} />
        </Suspense>
      )}
      {(hasOpenedErrorConsole || isErrorConsoleOpen) && (
        <Suspense fallback={null}>
          <ErrorConsoleModal />
        </Suspense>
      )}

      {/* Mobile Bottom Navigation — en fazla 5 birincil sekme + "Daha fazla" */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-black border-t-2 border-white/20 safe-area-bottom z-50">
        <div className="flex items-stretch justify-around">
          {(() => {
            const isMoreActive = MORE_GROUPS.some((group) =>
              group.items.some((item) =>
                item.path === '/'
                  ? location.pathname === '/'
                  : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`),
              ),
            );
            return (
              <>
          {PRIMARY_NAV_ITEMS.map((item) => {
            const isActive =
              item.path === '/'
                ? location.pathname === '/'
                : location.pathname === item.path || location.pathname.startsWith(`${item.path}/`);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/' || item.path === '/list'}
                aria-label={t(item.labelKey)}
                aria-current={isActive ? 'page' : undefined}
                className="relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-w-[44px] sm:min-w-[56px] min-h-[56px] flex-1 transition-opacity active:opacity-70"
              >
                {isActive && (
                  <motion.div
                    layoutId="mobile-nav-indicator"
                    className="absolute inset-x-1 inset-y-1 border-2 -z-10"
                    style={{ backgroundColor: activeConfig.accentColor, borderColor: activeConfig.accentColor }}
                  />
                )}
                <item.icon size={22} strokeWidth={2.5} className={cn('transition-colors', !isActive && 'text-neutral-400')} style={isActive ? { color: getReadableTextColor(activeConfig.accentColor) } : undefined} />
                {item.requiresAuth && !currentUser && (
                  <Lock size={10} strokeWidth={3} className="absolute right-2 top-1.5 text-neutral-400" aria-hidden="true" />
                )}
                <span className={cn('max-w-full truncate text-[9px] font-black uppercase tracking-wider', !isActive && 'text-neutral-400')} style={isActive ? { color: getReadableTextColor(activeConfig.accentColor) } : undefined}>
                  {t(item.labelKey)}
                </span>
              </NavLink>
            );
          })}
          <button
            type="button"
            onClick={() => { feedback('open'); setIsMoreNavOpen(true); }}
            aria-haspopup="dialog"
            aria-expanded={isMoreNavOpen}
            aria-label={t('more')}
            className="relative flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-w-[44px] sm:min-w-[56px] min-h-[56px] flex-1 transition-opacity active:opacity-70"
          >
            {isMoreActive && (
              <motion.div
                layoutId="mobile-nav-indicator"
                className="absolute inset-x-1 inset-y-1 border-2 -z-10"
                style={{ backgroundColor: activeConfig.accentColor, borderColor: activeConfig.accentColor }}
              />
            )}
            <MoreHorizontal
              size={22}
              strokeWidth={2.5}
              className={cn('transition-colors', !isMoreActive && 'text-neutral-400')}
              style={isMoreActive ? { color: getReadableTextColor(activeConfig.accentColor) } : undefined}
            />
            <span
              className={cn('max-w-full truncate text-[9px] font-black uppercase tracking-wider', !isMoreActive && 'text-neutral-400')}
              style={isMoreActive ? { color: getReadableTextColor(activeConfig.accentColor) } : undefined}
            >
              {t('more')}
            </span>
          </button>
              </>
            );
          })()}
        </div>
      </nav>

      {/* Mobile "Daha fazla" alt sayfası */}
      <AnimatePresence>
        {isMoreNavOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => { feedback('close'); setIsMoreNavOpen(false); }}
              className="md:hidden fixed inset-0 bg-black/70 backdrop-blur-sm z-[60]"
            />
            <motion.div
              ref={moreNavPanelRef}
              tabIndex={-1}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%', opacity: 0 }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="layout-more-nav-title"
              className="md:hidden fixed bottom-0 left-0 right-0 z-[61] bg-black border-t-2 border-white/20 safe-area-bottom max-h-[80dvh] overflow-y-auto outline-none [scrollbar-width:thin]"
            >
              <div className="flex justify-center pb-1 pt-2" aria-hidden="true"><span className="h-1.5 w-12 bg-white/30" /></div>
              <div className="flex items-center justify-between p-4 border-b-2 border-white/10 sticky top-0 bg-black z-10">
                <span id="layout-more-nav-title" className="font-black uppercase tracking-widest text-sm">{t('more')}</span>
                <button
                  type="button"
                  onClick={() => { feedback('close'); setIsMoreNavOpen(false); }}
                  aria-label={t('close')}
                  className="touch-target border-2 border-white/20 hover:bg-white hover:text-black transition-colors"
                >
                  <CloseIcon size={20} />
                </button>
              </div>
              <div className="p-4 pb-6 space-y-4">
                {MORE_GROUPS.map((group) => (
                  <div key={group.sectionKey}>
                    <div className="flex items-center gap-2 px-1 pb-1.5">
                      <span className="w-1.5 h-1.5 shrink-0" style={{ backgroundColor: activeConfig.accentColor }} aria-hidden="true" />
                      <h2 className="text-[10px] font-black uppercase tracking-[0.2em] text-neutral-500">
                        {t(group.sectionKey)}
                      </h2>
                      <div className="flex-1 h-px bg-white/10" aria-hidden="true" />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {group.items.map((item) => (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          end={item.path === '/' || item.path === '/list'}
                          aria-current={
                            location.pathname === item.path || location.pathname.startsWith(`${item.path}/`)
                              ? 'page'
                              : undefined
                          }
                          onClick={() => setIsMoreNavOpen(false)}
                          style={({ isActive }) =>
                            isActive
                              ? {
                                  backgroundColor: activeConfig.accentColor,
                                  borderColor: activeConfig.accentColor,
                                  color: getReadableTextColor(activeConfig.accentColor),
                                }
                              : undefined
                          }
                          className={({ isActive }) =>
                            cn(
                              'flex items-center gap-3 border-2 px-3 py-3 min-h-[56px] font-black uppercase text-xs tracking-wide transition-colors',
                              isActive
                                ? 'border-transparent'
                                : 'border-white/15 hover:border-white hover:bg-white hover:text-black',
                            )
                          }
                        >
                          <item.icon size={20} strokeWidth={2.5} className="shrink-0" />
                          <span className="leading-tight">{t(item.labelKey)}</span>
                          {item.requiresAuth && !currentUser && (
                            <Lock size={12} strokeWidth={2.5} className="ml-auto shrink-0" aria-hidden="true" />
                          )}
                        </NavLink>
                      ))}
                    </div>
                  </div>
                ))}

                <section
                  aria-label={t('ambience_title')}
                  className="border-t-2 border-white/10 pt-4"
                >
                  <Suspense fallback={null}>
                    <AmbienceControl variant="inline" />
                  </Suspense>
                </section>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <ToastContainer />
    </div>
  );
};
