import React, { useState, useMemo, useEffect, lazy, Suspense } from 'react';
import { useAppStore, completedSeasonIdsFromRetention } from '../context/AppStore';
import { useToastStore } from '../store/useToastStore';
import { Settings, Play, CheckCircle, Heart, Clock, BarChart3, Navigation as NavigationIcon, ChevronRight, LogOut, PieChart as PieChartIcon, Grid3X3, FileUp, Compass, Download, Trash2, Trophy } from 'lucide-react';
import { motion } from 'motion/react';
import { cn, getSafeImageUrl } from '../lib/utils';
import { resolveAvatar } from '../lib/avatar';
import { animeDetailPath } from '../lib/mediaLinks';
import { AnimeCard } from '../components/AnimeCard';
import { LazyMount } from '../components/LazyMount';
import { useMediaQuery } from '../lib/useMediaQuery';

const ProfileAnalyticsDashboardLazy = lazy(() =>
  import('../components/ProfileAnalyticsDashboard').then((m) => ({ default: m.ProfileAnalyticsDashboard }))
);
const MonthlyActivityChartLazy = lazy(() =>
  import('../components/MonthlyActivityChart').then((m) => ({ default: m.MonthlyActivityChart }))
);
import { EditProfileModal } from '../components/EditProfileModal';
import { ReportButton } from '../components/ReportButton';
import { ImportExportModal } from '../components/ImportExportModal';
import { TasteProfileSurveyModal } from '../components/TasteProfileSurveyModal';
import { useNavigate, useParams } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import { doc, getDoc, collection, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { WatchlistItem, UserProfile } from '../types';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { OtakuRankBadges } from '../components/OtakuRankBadges';
import { XpLeaderboard } from '../components/XpLeaderboard';
import { calculateKarma, getLevelForKarma, BADGES } from '../data/badgeData';
import { localizeBadgeTitle, localizeLevelTitle } from '../lib/badgeLocalization';
import { civilizationById } from '../lib/civilization';
import { useQuizStore } from '../store/useQuizStore';

export const Profile = () => {
  const { t } = useAppTranslation();
  const { watchlist: myWatchlist, userProfile: myProfile, currentUser, logout, userNamedLists, retention, setFeaturedBadgeId: syncFeaturedBadgeId } = useAppStore();
  const { addToast } = useToastStore();
  const navigate = useNavigate();
  const { uid } = useParams();
  
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isTasteModalOpen, setIsTasteModalOpen] = useState(false);
  const [targetProfile, setTargetProfile] = useState<Partial<UserProfile> | null>(null);
  const [targetWatchlist, setTargetWatchlist] = useState<WatchlistItem[]>([]);
  const [targetWatchlistPrivate, setTargetWatchlistPrivate] = useState(false);
  const [targetProfileError, setTargetProfileError] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [deleteRequestPending, setDeleteRequestPending] = useState(false);
  const isNarrowScreen = useMediaQuery('(max-width: 639px)');

  const { arcadeHighScore, dailyStreak } = useQuizStore();
  // Öne çıkan rozet: gösterim profil SAHİBİNİN seçimini okur — başkasının
  // profilinde izleyicinin yerel seçimi asla gösterilmez. Sahibin seçimi
  // `usersPublic.featuredBadgeId` aynasında durur; seçim yoksa rozet
  // gösterilmez (uydurma varsayılan yok). Bu durum yalnız kendi profilinde
  // seçim anında anlık geri bildirim için kullanılır; yazım aynaya ajan 1'in
  // senkronuyla bağlanır.
  const [featuredBadgeId, setFeaturedBadgeId] = useState<string | undefined>(undefined);
  const [seedFeaturedBadgeId] = useState<string | undefined>(() => {
    return localStorage.getItem('user_featured_badge') || undefined;
  });
  const [ownPublicFeaturedBadgeId, setOwnPublicFeaturedBadgeId] = useState<string | undefined>(undefined);

  const handleSelectFeaturedBadge = (badgeId: string) => {
    setFeaturedBadgeId(badgeId);
    localStorage.setItem('user_featured_badge', badgeId);
    // Aynı sekmede anlık ayna senkronu (AppStore köprüsü yüklemede de çalışır).
    syncFeaturedBadgeId(badgeId);
  };

  // KVKK/GDPR: kullanıcının tüm yerel + senkron verisini JSON olarak indirme
  const handleExportData = () => {
    if (!currentUser) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      user: { uid: currentUser.uid, email: currentUser.email ?? null, name: myProfile.name ?? null, handle: myProfile.handle ?? null },
      profile: myProfile,
      watchlist: myWatchlist,
      namedLists: userNamedLists,
      quiz: { arcadeHighScore, dailyStreak },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `anisync-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addToast(t('account_export_ready'), 'success');
  };

  // KVKK/GDPR: hesap silme talebi → dataRequests koleksiyonu (admin 30 gün içinde işler)
  const handleDeleteRequest = async () => {
    if (!currentUser || deleteRequestPending) return;
    if (!window.confirm(`${t('confirm_delete_title')} ${t('confirm_delete_desc')}`)) return;
    setDeleteRequestPending(true);
    try {
      await addDoc(collection(db, 'dataRequests'), {
        userId: currentUser.uid,
        userName: myProfile.name || '',
        contact: currentUser.email || '',
        type: 'delete',
        status: 'pending',
        createdAt: serverTimestamp(),
      });
      addToast(t('account_delete_sent'), 'success');
    } catch (e) {
      console.warn('Data request failed:', e);
      addToast(t('account_delete_failed'), 'error');
    } finally {
      setDeleteRequestPending(false);
    }
  };

  const isOwnProfile = !uid || Boolean(currentUser && uid === currentUser.uid);
  const watchlist = isOwnProfile ? myWatchlist : targetWatchlist;
  const userProfile = isOwnProfile ? myProfile : (targetProfile || myProfile);

  useEffect(() => {
    if (!isOwnProfile && uid) {
      const fetchUserData = async () => {
        setLoadingProfile(true);
        setTargetProfileError(false);
        try {
          // G-01: başka profilin özel `users/{uid}` dokümanı artık kapalı;
          // halka açık alanlar `usersPublic/{uid}` aynasından okunur. Ayna
          // yoksa (eski hesap henüz aynalanmadıysa) gizemli izleyici
          // görünür — alan uydurulmaz. Okuma hatasında dürüst hata durumu
          // gösterilir; kendi profilin asla yerine konmaz.
          const docRef = doc(db, 'usersPublic', uid);
          const docSnap = await getDoc(docRef);
          const publicProfile: Partial<UserProfile> = docSnap.exists()
            ? (docSnap.data() as Partial<UserProfile>)
            : { name: t('mysterious_viewer'), handle: 'unknown', avatarSeed: '123' };

          // İzleme listesi kişisel veridir; kurallar başkasına okumayı kapatır.
          // Erişim yoksa uydurma 0/boş istatistik yerine dürüst "gizli" durumu.
          try {
            const wlistRef = collection(db, `users/${uid}/watchlist`);
            const wlistSnap = await getDocs(wlistRef);
            const wlist: WatchlistItem[] = [];
            wlistSnap.forEach(d => wlist.push(d.data() as WatchlistItem));
            setTargetWatchlist(wlist.sort((a,b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime()));
            setTargetWatchlistPrivate(false);
          } catch {
            setTargetWatchlist([]);
            setTargetWatchlistPrivate(true);
          }
          setTargetProfile(publicProfile);
        } catch (e) {
          console.error(e);
          setTargetProfileError(true);
          setTargetProfile({ name: t('mysterious_viewer'), handle: 'unknown', avatarSeed: '123' });
        } finally {
          setLoadingProfile(false);
        }
      };
      fetchUserData();
    }
  }, [uid, isOwnProfile]);

  const myUid = currentUser?.uid;
  useEffect(() => {
    if (!isOwnProfile || !myUid) return;
    let cancelled = false;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'usersPublic', myUid));
        if (cancelled) return;
        const raw = snap.exists()
          ? (snap.data() as { featuredBadgeId?: unknown }).featuredBadgeId
          : undefined;
        setOwnPublicFeaturedBadgeId(typeof raw === 'string' && BADGES.some(b => b.id === raw) ? raw : undefined);
      } catch {
        // Ayna okunamazsa alan uydurulmaz; yerel seçim (varsa) gösterilir.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOwnProfile, myUid]);

  const completed = watchlist.filter(item => item.status === 'completed');
  const watching = watchlist.filter(item => item.status === 'watching');
  
  const totalEpisodes = completed.reduce((acc, item) => acc + (item.anime.episodes || 0), 0);
  const totalDays = (totalEpisodes * 24) / 60 / 24; // approx 24 mins per ep
  
  const ratedItems = watchlist.filter(item => item.userScore > 0);
  const meanScore = ratedItems.length > 0
    ? (ratedItems.reduce((acc, item) => acc + item.userScore, 0) / ratedItems.length).toFixed(2)
    : '—';

  const userKarma = useMemo(() => {
    return calculateKarma(
      watchlist.length,
      completed.length,
      ratedItems.length,
      totalEpisodes,
      arcadeHighScore > 0 || dailyStreak > 0,
      arcadeHighScore
    );
  }, [watchlist.length, completed.length, ratedItems.length, totalEpisodes, arcadeHighScore, dailyStreak]);

  const levelInfo = useMemo(() => getLevelForKarma(userKarma), [userKarma]);
  // Gösterilecek öne çıkan rozet profil sahibinden okunur: başka profilde
  // yalnız sahibin `usersPublic.featuredBadgeId` alanı; kendi profilinde
  // ayna değeri (yoksa bu cihazda yapılan son seçim) geçerlidir. Bilinmeyen
  // kimlik ya da seçim yoksa rozet gösterilmez.
  const targetFeaturedBadgeId = !isOwnProfile
    ? (targetProfile as (Partial<UserProfile> & { featuredBadgeId?: unknown }) | null)?.featuredBadgeId
    : undefined;
  const effectiveFeaturedBadgeId =
    (typeof targetFeaturedBadgeId === 'string' && BADGES.some(b => b.id === targetFeaturedBadgeId)
      ? targetFeaturedBadgeId
      : undefined)
    ?? (isOwnProfile ? (featuredBadgeId ?? ownPublicFeaturedBadgeId ?? seedFeaturedBadgeId) : undefined);
  const featuredBadge = BADGES.find(b => b.id === effectiveFeaturedBadgeId);

  // Faz 3 (K2) uygarlık kimliği: başka profilde yalnız sahibin
  // `usersPublic.civId` aynası okunur; alan yoksa ya da kimlik bilinmiyorsa
  // rozet gösterilmez (uydurma kimlik yok). Kendi profilinde kimlik
  // Expeditions DNA kartında yaşar — burada tekrar gösterilmez.
  const targetCivId = !isOwnProfile
    ? (targetProfile as (Partial<UserProfile> & { civId?: unknown }) | null)?.civId
    : undefined;
  const visitorCiv = civilizationById(targetCivId);
  // Kendi sezon satırı retention'daki tamamlanmış sezondan türetilir;
  // tamamlanmış sezon yoksa satır hiç render edilmez.
  const ownSeasonBadgeIds = isOwnProfile ? completedSeasonIdsFromRetention(retention) : [];

  const stats = [
    { labelKey: 'total_anime', value: watchlist.length, icon: Play, color: 'text-black', bg: 'bg-white' },
    { labelKey: 'completed', value: completed.length, icon: CheckCircle, color: 'text-black', bg: 'bg-white' },
    { labelKey: 'days_watched', value: totalDays.toFixed(1), icon: Clock, color: 'text-black', bg: 'bg-white' },
    { labelKey: 'mean_score', value: meanScore, icon: BarChart3, color: 'text-black', bg: 'bg-white' },
  ];

  // Prepare data for the pie chart
  const typesData = useMemo(() => {
    const counts = watchlist.reduce((acc, item) => {
      const type = item.anime.type || 'Unknown';
      acc[type] = (acc[type] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(counts).map(([name, value]) => ({ name, value })).sort((a, b) => Number(b.value) - Number(a.value));
  }, [watchlist]);

  const COLORS = ['#f43f5e', '#ec4899', '#d946ef', '#a855f7', '#8b5cf6', '#6366f1', '#3b82f6'];

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-black border-4 border-rose-500 p-3 neo-shadow">
          <p className="text-white font-black uppercase tracking-widest text-sm">{`${payload[0].name} : ${payload[0].value}`}</p>
        </div>
      );
    }
    return null;
  };

  // Başka profil yüklenirken ziyaretçinin kendi profilini gösterme.
  if (!isOwnProfile && loadingProfile && !targetProfile) {
    return (
      <div className="max-w-5xl mx-auto py-12 text-center">
        <p role="status" className="text-sm font-black uppercase tracking-widest text-neutral-400">{t('loading')}</p>
        <div aria-hidden="true" className="mt-8 space-y-6 text-left">
          <div className="h-56 border-4 border-white/20 bg-white/5 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 border-4 border-white/20 bg-white/5 animate-pulse" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {!currentUser && (
        <div className="bg-rose-500 border-4 border-black p-4 text-white font-black uppercase tracking-widest text-sm md:text-base flex items-center justify-between gap-4 neo-shadow-white">
          <p>{t('profile_offline_warning')}</p>
        </div>
      )}
      {!isOwnProfile && targetProfileError && (
        <div className="bg-rose-500 border-4 border-black p-4 text-white font-black uppercase tracking-widest text-sm md:text-base neo-shadow-white" role="alert">
          <p>{t('data_load_error_title')} — {t('data_load_error_desc')}</p>
        </div>
      )}
      {/* Header Profile */}
      <div className="relative border-4 border-black bg-white neo-shadow-white overflow-hidden group">
        <div className="h-40 md:h-56 bg-black w-full border-b-4 border-black" />
        <div className="px-6 pb-8 md:px-10 md:pb-10 relative">
          <div className="flex flex-col md:flex-row gap-6 md:items-end -mt-16 md:-mt-20 mb-6">
            <div className="w-28 h-28 md:w-36 md:h-36 border-4 border-black overflow-hidden bg-white flex-shrink-0 relative z-10 transition-colors grayscale group-hover:grayscale-0">
              <img src={resolveAvatar(isOwnProfile ? currentUser?.photoURL : (targetProfile as any)?.photoURL, userProfile.avatarSeed)} alt={userProfile.name || ''} className="w-full h-full object-cover" loading="lazy" decoding="async" />
            </div>
            <div className="flex-1 pb-2 md:pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h1 className="max-w-full break-words text-3xl md:text-5xl font-black text-black uppercase tracking-tighter">{userProfile.name}</h1>
                  <span className="bg-amber-400 text-black border-2 border-black font-black text-[11px] px-2 py-0.5 uppercase tracking-wider flex items-center gap-1 shadow-[2px_2px_0px_0px_#000]">
                    <span>{levelInfo.currentLevel.badge}</span>
                    <span>LVL {levelInfo.currentLevel.level} • {localizeLevelTitle(levelInfo.currentLevel.level, levelInfo.currentLevel.title)}</span>
                  </span>
                  {featuredBadge && (
                    <span 
                      className="text-white border-2 border-black font-black text-[11px] px-2 py-0.5 uppercase tracking-wider flex items-center gap-1 shadow-[2px_2px_0px_0px_#000]"
                      style={{ backgroundColor: featuredBadge.color }}
                    >
                      <span>{featuredBadge.icon}</span>
                      <span>{localizeBadgeTitle(featuredBadge.id, featuredBadge.titleTr)}</span>
                    </span>
                  )}
                  {visitorCiv && (
                    <span
                      className="text-white border-2 border-black font-black text-[11px] px-2 py-0.5 uppercase tracking-wider flex items-center gap-1 shadow-[2px_2px_0px_0px_#000]"
                      style={{ backgroundColor: visitorCiv.color }}
                    >
                      <span>{visitorCiv.icon}</span>
                      <span>{t(visitorCiv.titleKey)}</span>
                    </span>
                  )}
                </div>
                <p className="break-words text-black/70 font-bold mt-2 uppercase tracking-widest text-xs md:text-sm">@{userProfile.handle} {isOwnProfile && currentUser && `• ${currentUser.email}`}{userProfile.joinYear ? ` • ${t('joined_label')} ${userProfile.joinYear}` : ''}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {isOwnProfile && (
                  <>
                    <button 
                      onClick={() => navigate('/grid-maker')} 
                      className="flex items-center gap-2 bg-amber-400 hover:bg-white text-black border-2 border-black transition-colors px-4 py-3 min-h-[44px] text-xs font-black w-fit uppercase tracking-widest neo-shadow"
                    >
                      <Grid3X3 size={16} strokeWidth={2.5} />
                      {t('card_3x3')}
                    </button>
                    <button 
                      onClick={() => setIsTasteModalOpen(true)} 
                      className="flex items-center gap-2 bg-purple-500 hover:bg-white text-white hover:text-black border-2 border-black transition-colors px-4 py-3 min-h-[44px] text-xs font-black w-fit uppercase tracking-widest neo-shadow"
                    >
                      <Compass size={16} strokeWidth={2.5} />
                      {t('taste_survey')}
                    </button>
                    <button 
                      onClick={() => setIsImportModalOpen(true)} 
                      className="flex items-center gap-2 bg-white hover:bg-black text-black hover:text-white border-2 border-black transition-colors px-4 py-3 min-h-[44px] text-xs font-black w-fit uppercase tracking-widest neo-shadow"
                    >
                      <FileUp size={16} strokeWidth={2.5} />
                      {t('import_mal')}
                    </button>
                    <button 
                      onClick={() => setIsEditModalOpen(true)} 
                      className="flex items-center gap-2 bg-black hover:bg-white hover:text-black border-2 border-black transition-colors px-5 py-3 min-h-[44px] text-white text-xs font-black w-fit uppercase tracking-widest neo-shadow"
                    >
                      <Settings size={16} strokeWidth={2.5} />
                      {t('edit_profile')}
                    </button>
                  </>
                )}
                {isOwnProfile && currentUser && (
                  <button
                    onClick={async () => {
                      await logout();
                      navigate('/');
                      addToast(t('logout_toast'), 'info');
                    }}
                    className="flex items-center gap-2 bg-rose-600 hover:bg-black text-white hover:text-rose-500 transition-colors px-5 py-3 min-h-[44px] text-xs font-black w-fit border-2 border-black uppercase tracking-widest neo-shadow"
                  >
                    <LogOut size={16} strokeWidth={2.5} />
                    {t('logout')}
                  </button>
                )}
                {isOwnProfile && currentUser && (
                  <>
                    <button
                      onClick={handleExportData}
                      className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-2 border-black transition-colors px-5 py-3 min-h-[44px] text-xs font-black w-fit uppercase tracking-widest neo-shadow"
                      title={t('account_export_data')}
                    >
                      <Download size={16} strokeWidth={2.5} />
                      {t('account_export_data')}
                    </button>
                    <button
                      onClick={handleDeleteRequest}
                      disabled={deleteRequestPending}
                      className="flex items-center gap-2 bg-transparent hover:bg-rose-950 text-rose-400 border-2 border-rose-800 transition-colors px-5 py-3 min-h-[44px] text-xs font-black w-fit uppercase tracking-widest disabled:opacity-50 disabled:cursor-not-allowed"
                      title={t('account_delete_request')}
                    >
                      <Trash2 size={16} strokeWidth={2.5} />
                      {t('account_delete_request')}
                    </button>
                  </>
                )}
                {!isOwnProfile && (
                  <ReportButton
                    target={{ targetPath: `users/${uid}`, targetLabel: targetProfile?.name || myProfile.name }}
                    className="bg-rose-600 hover:bg-black text-white hover:text-rose-500 px-6 py-3 min-h-[44px] border-2 border-black uppercase tracking-widest neo-shadow"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {!isOwnProfile && targetWatchlistPrivate && (
        <div className="bg-white border-4 border-black p-5 md:p-6 neo-shadow" role="status">
          <p className="text-sm md:text-base font-black text-black uppercase tracking-widest">
            {t('profile_watchlist_private')}
          </p>
        </div>
      )}

      {/* Stats Grid */}
      {(isOwnProfile || !targetWatchlistPrivate) && (
      <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={stat.labelKey} 
            className="bg-white p-4 sm:p-6 border-4 border-black flex items-center gap-3 sm:gap-4 neo-shadow hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none transition-all group/stat cursor-default"
          >
            <div className={cn("w-12 h-12 shrink-0 sm:w-14 sm:h-14 border-4 border-black bg-black flex items-center justify-center transition-colors grayscale group-hover/stat:grayscale-0", stat.color)}>
              <stat.icon size={28} strokeWidth={2.5} />
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-black text-black uppercase tracking-tighter leading-none mb-1">{stat.value}</div>
              <div className="text-xs text-black/60 font-black uppercase tracking-widest">{t(stat.labelKey)}</div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Data Visualization Dashboard with Recharts Radar Chart, Hours Spent & Completion Progress Bars */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        <LazyMount fallback={<div className="h-40 bg-white/5 border-2 border-white/20 animate-pulse" />}>
          <Suspense fallback={<div className="h-40 bg-white/5 border-2 border-white/20 animate-pulse" />}>
            <ProfileAnalyticsDashboardLazy watchlist={watchlist} isOwnProfile={isOwnProfile} />
          </Suspense>
        </LazyMount>
      </motion.div>

      {/* Monthly User Activity Tracking Chart */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <LazyMount fallback={<div className="h-40 bg-white/5 border-2 border-white/20 animate-pulse" />}>
          <Suspense fallback={<div className="h-40 bg-white/5 border-2 border-white/20 animate-pulse" />}>
            <MonthlyActivityChartLazy watchlist={watchlist} isOwnProfile={isOwnProfile} />
          </Suspense>
        </LazyMount>
      </motion.div>

      {/* Community Badges & Karma Level System */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
      >
        <OtakuRankBadges
          watchlist={watchlist}
          isOwnProfile={isOwnProfile}
          featuredBadgeId={effectiveFeaturedBadgeId}
          onSelectFeaturedBadge={handleSelectFeaturedBadge}
        />
      </motion.div>
      </>
      )}

      {/* Kendi sezon rozetleri (Faz 3): yalnız tamamlanmış sezon varsa */}
      {ownSeasonBadgeIds.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.28 }}
        >
          <div className="bg-white border-4 border-black p-6 neo-shadow">
            <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-black">
              <Trophy size={18} strokeWidth={2.5} aria-hidden="true" />
              {t('season_news')}
            </h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {ownSeasonBadgeIds.map((seasonId) => (
                <span
                  key={seasonId}
                  className="bg-amber-400 text-black border-2 border-black font-black text-[11px] px-2 py-0.5 uppercase tracking-wider flex items-center gap-1 shadow-[2px_2px_0px_0px_#000]"
                >
                  <Trophy size={12} strokeWidth={2.5} aria-hidden="true" />
                  <span>{seasonId}</span>
                </span>
              ))}
            </div>
          </div>
        </motion.div>
      )}

      {/* XP liderlik tablosu + kazanım kuralları */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        <XpLeaderboard />
      </motion.div>

      {/* Analytics Chart */}
      {typesData.length > 0 && (
        <motion.div
           initial={{ opacity: 0, scale: 0.95 }}
           animate={{ opacity: 1, scale: 1 }}
           className="bg-white border-4 border-black p-6 md:p-8 neo-shadow relative overflow-hidden"
        >
          <div className="absolute -right-10 -top-10 opacity-5 pointer-events-none">
            <PieChartIcon size={240} />
          </div>
          <div className="flex items-center gap-3 mb-6 relative z-10">
            <div className="w-10 h-10 border-4 border-rose-500 bg-black text-rose-500 flex items-center justify-center">
               <BarChart3 size={20} strokeWidth={3} />
            </div>
            <h2 className="text-xl md:text-2xl font-black text-black uppercase tracking-widest">{t('anime_stats_chart')}</h2>
          </div>
          
          <div className="h-64 sm:h-80 w-full relative z-10">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={typesData}
                  cx="50%"
                  cy="50%"
                  outerRadius={isNarrowScreen ? 80 : 120}
                  fill="#8884d8"
                  dataKey="value"
                  stroke="#000"
                  strokeWidth={4}
                  label={({ name, percent }: any) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                  labelLine={true}
                >
                  {typesData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
                <Legend iconType="square" wrapperStyle={{ paddingTop: '20px', fontWeight: '900', fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pt-4">
        {/* Left Col - Activity */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between mb-6 pb-4 border-b-4 border-white/20">
            <h2 className="text-2xl font-black text-white uppercase tracking-tighter">{t('currently_watching')}</h2>
          </div>
          {watching.length === 0 ? (
            <div className="bg-black border-4 border-white/20 p-10 flex flex-col items-center gap-3 text-center neo-shadow">
              <Play size={32} strokeWidth={2.5} aria-hidden="true" className="text-neutral-600" />
              <p className="text-neutral-500 font-black uppercase tracking-widest">{t('no_watching_anime')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
              {watching.slice(0, 3).map(item => (
                <AnimeCard key={item.anime.mal_id} anime={item.anime} />
              ))}
            </div>
          )}
        </div>

        {/* Right Col - Favorites (Mock) */}
        <div className="space-y-6">
          <div className="flex items-center justify-between mb-6 pb-4 border-b-4 border-white/20">
            <h2 className="text-2xl font-black text-white flex items-center gap-3 uppercase tracking-tighter">
              <Heart size={24} strokeWidth={2.5} className="text-rose-500" /> {t('favorites')}
            </h2>
          </div>
          <div className="bg-black p-6 border-4 border-rose-500 neo-shadow space-y-4">
             {/* Using the 10/10 rated animes or just top from completed list */}
             {ratedItems.length > 0 || completed.length > 0 ? (
               (ratedItems.length > 0 ? ratedItems.sort((a,b) => b.userScore - a.userScore) : completed).slice(0, 4).map((item, i) => (
                 <div 
                   key={item.anime.mal_id} 
                   tabIndex={animeDetailPath(item.anime) ? 0 : undefined}
                   role={animeDetailPath(item.anime) ? 'button' : undefined}
                   aria-label={animeDetailPath(item.anime) ? (item.anime.title_english || item.anime.title) : undefined}
                   onClick={() => {
                     const path = animeDetailPath(item.anime);
                     if (path) navigate(path);
                   }}
                   onKeyDown={(e) => {
                     const path = animeDetailPath(item.anime);
                     if (path && (e.key === 'Enter' || e.key === ' ')) {
                       e.preventDefault();
                       navigate(path);
                     }
                   }}
                   className="flex gap-4 border-b-2 border-white/20 pb-4 mb-4 last:border-0 last:pb-0 last:mb-0 transition-colors cursor-pointer group/fav"
                 >
                   <div className="text-2xl font-black text-white/20 group-hover/fav:text-rose-500 transition-colors w-6 flex justify-start">{i + 1}</div>
                   <img src={getSafeImageUrl(item.anime.images.webp.image_url)} className="w-14 h-20 object-cover border-2 border-white transition-all hover:scale-105" alt={item.anime.title} referrerPolicy="no-referrer" loading="lazy" decoding="async" />
                   <div className="flex flex-col justify-center flex-1">
                     <span className="text-sm font-black text-white uppercase tracking-tight line-clamp-1 group-hover/fav:text-rose-500 transition-colors leading-tight mb-1">{item.anime.title_english || item.anime.title}</span>
                     <span className="text-xs text-neutral-400 font-bold uppercase tracking-wider">{item.anime.year || 'N/A'} • {t('score_label')} {item.userScore > 0 ? item.userScore : '-'}</span>
                   </div>
                   <div className="flex items-center justify-center text-neutral-600 group-hover/fav:text-rose-500 lg:opacity-0 lg:group-hover/fav:opacity-100 transition-all">
                     <ChevronRight size={24} strokeWidth={2.5} />
                   </div>
                 </div>
               ))
             ) : (
                <>
                  <Heart size={28} strokeWidth={2.5} aria-hidden="true" className="mx-auto text-neutral-600" />
                  <p className="text-neutral-500 text-sm font-black uppercase tracking-widest text-center py-2">{t('no_favorites_yet')}</p>
                </>
             )}
          </div>
        </div>
      </div>
      
      <EditProfileModal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} />
      <ImportExportModal isOpen={isImportModalOpen} onClose={() => setIsImportModalOpen(false)} />
      <TasteProfileSurveyModal isOpen={isTasteModalOpen} onClose={() => setIsTasteModalOpen(false)} />
    </div>
  );
};
