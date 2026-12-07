import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useAnimeData } from '../hooks/useAnimeData';
import { AnimeCard } from '../components/AnimeCard';
import { SimilarAnimeFinder } from '../components/SimilarAnimeFinder';
import { Sparkles, Loader2, Calendar, Filter, Shuffle, Search, RotateCcw, Globe2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Anime } from '../types';
import { useDailyPicks } from '../hooks/useDailyPicks';
import { toLegacyAnime } from '../lib/api/animeBridge';
import { searchAniList, type AniListCountry } from '../lib/api/anilist';
import { cn } from '../lib/utils';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { AnimeErrorCard } from '../components/AnimeErrorCard';
import { DonghuaShelf } from '../components/DonghuaShelf';
import { localizeGenre } from '../lib/genreNames';
import { LazyMount } from '../components/LazyMount';
import { useInViewOnce } from '../hooks/useInViewOnce';

const GENRES = [
  { id: 1, name: 'Action', emoji: '⚔️' },
  { id: 2, name: 'Adventure', emoji: '🗺️' },
  { id: 4, name: 'Comedy', emoji: '😂' },
  { id: 8, name: 'Drama', emoji: '🎭' },
  { id: 10, name: 'Fantasy', emoji: '🪄' },
  { id: 14, name: 'Horror', emoji: '👻' },
  { id: 22, name: 'Romance', emoji: '❤️' },
  { id: 24, name: 'Sci-Fi', emoji: '🚀' },
  { id: 36, name: 'Slice of Life', emoji: '☕' },
];

/**
 * Menşe ülke çipleri. AniList `countryOfOrigin` alanına dayanır; "Çin"
 * seçildiğinde donghua listelenir. Xianxia web romanları AniList'te
 * olmadığı için bu bölümde yer almaz — arayüz bunu açıkça söyler.
 */
const REGIONS: Array<{ id: AniListCountry; emoji: string; labelKey: string }> = [
  { id: 'CN', emoji: '🇨🇳', labelKey: 'discover_region_cn' },
  { id: 'JP', emoji: '🇯🇵', labelKey: 'discover_region_jp' },
];

/**
 * Alt bölümler bağlantı bölünmesiyle (code-split) yüklenir: LazyMount yalnız
 * render'ı erteler; ağır parçalar (recharts grafiği, Firestore akışı, medya
 * merkezi) sayfa chunk'ında olursa kullanıcı hiç kaydırmasa bile iner.
 * LazyMount + lazy birlikte: chunk da yalnızca bölüm görünür olunca istenir.
 */
const GenreTrendingVisualization = lazy(() =>
  import('../components/GenreTrendingVisualization').then((m) => ({ default: m.GenreTrendingVisualization })),
);
const MultiMediaHub = lazy(() =>
  import('../components/MultiMediaHub').then((m) => ({ default: m.MultiMediaHub })),
);
const SocialFeedSection = lazy(() =>
  import('../components/SocialFeedSection').then((m) => ({ default: m.SocialFeedSection })),
);

export const Discover = () => {
  const { t } = useAppTranslation();
  const { data: trending, loading, error, fetchTop, fetchRandom, fetchByCriteria } = useAnimeData();
  const [randomAnime, setRandomAnime] = useState<Anime | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedGenres, setSelectedGenres] = useState<number[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<AniListCountry | null>('JP');
  const [regionItems, setRegionItems] = useState<Anime[]>([]);
  const [regionState, setRegionState] = useState<'idle' | 'loading' | 'ready' | 'empty' | 'error'>('loading');
  const [heroEmpty, setHeroEmpty] = useState(false);
  const regionRequest = useRef(0);
  const regionRequested = useRef(false);
  const { items: dailyPicks, personalized, state: picksState, refresh: refreshPicks } = useDailyPicks(3);
  const activeFilterCount = selectedGenres.length + (selectedRegion ? 1 : 0);

  useEffect(() => {
    fetchTop();
  }, [fetchTop]);

  /**
   * Bölge seçimi — o bölgenin popüler yapımları AniList `countryOfOrigin`
   * üzerinden yüklenir. Sonuç yoksa Japon yedeğine DÜŞÜLMEZ: "Çin" isteyene
   * gizlice anime göstermek yanıltıcı olur. `regionRequest` sayaç, hızlı çip
   * değişimlerinde eski yanıtın yeni listeyi ezmesini engeller.
   */
  const selectRegion = (region: AniListCountry | null) => {
    regionRequested.current = true;
    setSelectedRegion(region);
    setHeroEmpty(false);
    // Önceki filtreyle gelen hero kartı yeni bölgeye aitmiş gibi durmasın.
    setRandomAnime(null);
    const requestId = regionRequest.current + 1;
    regionRequest.current = requestId;

    if (!region) {
      setRegionItems([]);
      setRegionState('idle');
      return;
    }

    setRegionState('loading');
    searchAniList({ kind: 'anime', country: region, perPage: 18 })
      .then((result) => {
        if (requestId !== regionRequest.current) return;
        const items = result.items.map((item) => toLegacyAnime(item));
        setRegionItems(items);
        setRegionState(items.length > 0 ? 'ready' : 'empty');
      })
      .catch(() => {
        if (requestId !== regionRequest.current) return;
        setRegionItems([]);
        setRegionState('error');
      });
  };

  // Varsayılan bölge Japonya: fetch'i bölge bölümü görünür olunca başlat.
  // Kullanıcı çipten daha önce bir bölge seçtiyse (veya TÜMÜ dediysa) otomatik
  // JP seçimi onun seçimini ezmez — `regionRequested` bunu ayırt eder.
  const { ref: regionSectionRef, inView: regionInView } = useInViewOnce<HTMLElement>('200px');
  useEffect(() => {
    if (regionInView && !regionRequested.current) {
      selectRegion('JP');
    }
  }, [regionInView]);

  const handleRandomize = async () => {
    setIsRolling(true);
    setHeroEmpty(false);
    try {
      let result: Anime | null = null;
      if (selectedGenres.length > 0 || selectedRegion) {
        const results = await fetchByCriteria(selectedGenres, selectedRegion ?? undefined);
        if (results && results.length > 0) {
          result = results[Math.floor(Math.random() * results.length)];
        }
        // Sonuç boşsa filtresiz rastgele karta DÜŞÜLMEZ: tür/bölge istemiş
        // kullanıcıya bambaşka bir kartı "filtre sonucu" gibi sunmak yanıltır.
      } else {
        result = await fetchRandom();
      }

      if (result) {
        setRandomAnime(result);
      } else {
        // Seçili bölgede/türde sonuç yok — eski kartı yeni sonuçmuş gibi
        // bırakmıyoruz; dürüst boş durumu gösteriyoruz.
        setRandomAnime(null);
        setHeroEmpty(true);
      }
    } catch (e) {
      console.warn('Randomize error:', e);
      setRandomAnime(null);
      setHeroEmpty(true);
    } finally {
      setIsRolling(false);
    }
  };

  const toggleGenre = (id: number) => {
    setSelectedGenres(prev =>
      prev.includes(id) ? prev.filter(g => g !== id) : [...prev, id]
    );
    // Önceki filtreyle gelen hero kartı yeni seçimlere aitmiş gibi durmasın.
    setRandomAnime(null);
    setHeroEmpty(false);
  };

  // LazyMount/lazy bölümler için yükseklik koruyan iskelet + ekran okuyucu durumu.
  const sectionSkeleton = (
    <>
      <span className="sr-only" role="status">{t('loading')}</span>
      <div aria-hidden="true" className="min-h-[240px] border-4 border-white/20 bg-white/5 animate-pulse" />
    </>
  );

  /**
   * Bölüm gezgini (hero altı sticky şerit) + bölüm kaydırma payı.
   * Pay hesabı Layout'taki sticky başlıklara dayanır (Layout.tsx): şerit
   * (6px) + mobil başlık (alt kenar 68px; sm'de 84px) / masaüstü başlık
   * (alt kenar ~104px) + gezgin yüksekliği (py-2 + 44px çip + kenarlık ≈ 64px)
   * + 8px nefes. Başlık yükseklikleri Layout'ta değişirse bu değerler de
   * güncellenmeli. Kök `flex flex-col gap-*`: space-y marjları sticky
   * hesabını belirsizleştirmesin diye aralık gap ile verilir, marj yok.
   * Çip tıklaması çapa (href="#id") gider; LazyMount bölümleri görünür
   * olunca mount olur — id'ler dış <section> sarmalayıcısında, mount
   * öncesinde de vardır.
   */
  const discNavLinkClass =
    'inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap px-3 py-2 border-2 border-white/30 bg-black text-white text-[10px] sm:text-xs font-black uppercase tracking-wider transition-colors hover:bg-white hover:text-black';
  const discSectionClass = 'scroll-mt-[140px] sm:scroll-mt-[156px] md:scroll-mt-[176px]';

  return (
    <div className="flex flex-col gap-10 md:gap-16">
      {/* Hero Section - Infinite Random Discovery Engine */}
      <section id="discover-random" className={`${discSectionClass} relative overflow-hidden bg-white border-4 border-black p-6 md:p-10 neo-shadow-white group`}>
        <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 mix-blend-overlay pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row items-center gap-10">
          <div className="flex-1 space-y-6 text-center md:text-left w-full h-full flex flex-col justify-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-black text-white text-xs font-black tracking-widest uppercase mb-1.5 border-2 border-transparent">
                <Sparkles size={14} className="text-white" />
                {t('discover_badge')}
              </div>
              <p className="text-[10px] font-bold text-black/50 uppercase tracking-widest mb-2">{t('discover_live_note')}</p>
              <h1 className="text-4xl md:text-5xl font-black text-black uppercase tracking-tighter leading-[1.1]" dangerouslySetInnerHTML={{ __html: t('cant_find_watch').replace('<br>', '<br class="hidden md:block"/>') }}>
              </h1>
              <p className="text-black/70 font-bold mt-4 max-w-md text-sm md:text-base mx-auto md:mx-0 uppercase tracking-wider">
                {t('discover_subtitle')}
              </p>
            </div>
            
            <AnimatePresence>
              {showFilters && (
                <motion.div
                  id="discover-filters"
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="bg-black p-4 border-2 border-black text-left space-y-4">
                    <div className="space-y-3">
                      <p className="text-xs font-black text-white uppercase tracking-widest ">{t('discover_region_title')}</p>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => selectRegion(null)}
                          aria-pressed={selectedRegion === null}
                          className={cn(
                            "px-4 py-2 min-h-[44px] text-sm transition-all duration-100 flex items-center gap-2 border-2 font-black uppercase tracking-wider",
                            selectedRegion === null
                              ? "bg-white border-white text-black neo-shadow-white"
                              : "bg-black border-white/30 text-neutral-400 hover:border-white hover:text-white"
                          )}
                        >
                          <Globe2 size={16} />
                          {t('discover_region_all')}
                        </button>
                        {REGIONS.map((region) => (
                          <button
                            key={region.id}
                            type="button"
                            onClick={() => selectRegion(selectedRegion === region.id ? null : region.id)}
                            aria-pressed={selectedRegion === region.id}
                            className={cn(
                              "px-4 py-2 min-h-[44px] text-sm transition-all duration-100 flex items-center gap-2 border-2 font-black uppercase tracking-wider",
                              selectedRegion === region.id
                                ? "bg-white border-white text-black neo-shadow-white"
                                : "bg-black border-white/30 text-neutral-400 hover:border-white hover:text-white"
                            )}
                          >
                            <span aria-hidden="true">{region.emoji}</span>
                            <span>{t(region.labelKey)}</span>
                          </button>
                        ))}
                      </div>
                      {selectedRegion === 'CN' && (
                        <p className="text-[10px] font-bold text-amber-300 uppercase tracking-wider leading-relaxed">
                          {t('discover_region_cn_hint')}
                        </p>
                      )}
                    </div>
                    <p className="text-xs font-black text-white uppercase tracking-widest pt-2 border-t-2 border-white/20">{t('genre_selection')}</p>
                    <div className="flex flex-wrap gap-3">
                      {GENRES.map(g => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleGenre(g.id)}
                          aria-pressed={selectedGenres.includes(g.id)}
                          className={cn(
                            "px-4 py-2 min-h-[44px] text-sm transition-all duration-100 flex items-center gap-2 border-2 font-black uppercase tracking-wider",
                            selectedGenres.includes(g.id)
                              ? "bg-white border-white text-black neo-shadow-white"
                              : "bg-black border-white/30 text-neutral-400 hover:border-white hover:text-white"
                          )}
                        >
                          <span aria-hidden="true">{g.emoji}</span>
                          <span>{localizeGenre(g.name)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="flex flex-col sm:flex-row items-center justify-center md:justify-start gap-4 pt-4">
              <button
                type="button"
                onClick={handleRandomize}
                disabled={isRolling}
                className="w-full sm:w-auto overflow-hidden bg-black text-white font-black px-8 py-4 uppercase tracking-widest flex items-center justify-center gap-3 border-4 border-black hover:bg-white hover:text-black transition-all shadow-[8px_8px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[8px] hover:translate-y-[8px] disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
              >
                <span className="relative z-10 flex items-center gap-2">
                  {isRolling ? <Loader2 size={24} strokeWidth={2.5} className="animate-spin" /> : (activeFilterCount > 0 ? <Search size={24} strokeWidth={2.5} /> : <Shuffle size={24} strokeWidth={2.5} />)}
                  {isRolling ? t('searching') : (activeFilterCount > 0 ? t('discover_cta_filter') : t('discover_cta_random'))}
                </span>
              </button>
              
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                aria-controls="discover-filters"
                className={cn(
                  "w-full sm:w-auto px-6 py-4 flex items-center justify-center gap-2 font-black uppercase tracking-widest transition-all border-4 cursor-pointer",
                  showFilters || activeFilterCount > 0
                    ? "bg-black border-black text-white"
                    : "bg-white border-black text-black hover:bg-black hover:text-white"
                )}
              >
                <Filter size={20} strokeWidth={2.5} />
                {activeFilterCount > 0 ? `${activeFilterCount} ${t('filters_active')}` : t('filter')}
              </button>
            </div>
          </div>

          <div className="w-full md:w-1/3 flex justify-center perspective-1000 relative z-20">
            <AnimatePresence mode="wait">
              {isRolling ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  className="w-56 sm:w-64 aspect-[3/4] border-4 border-black bg-white overflow-hidden flex flex-col animate-pulse neo-shadow"
                >
                  <div className="flex-1 bg-black/10" />
                  <div className="h-32 p-4 flex flex-col gap-3 bg-black">
                    <div className="h-6 w-4/5 bg-white/20 rounded-none animate-pulse" />
                    <div className="h-4 w-3/5 bg-white/20 rounded-none animate-pulse" />
                    <div className="flex gap-2 mt-auto">
                      <div className="h-6 w-20 bg-white/20 rounded-none animate-pulse" />
                      <div className="h-6 w-12 bg-white/20 rounded-none animate-pulse" />
                    </div>
                  </div>
                </motion.div>
              ) : randomAnime ? (
                <motion.div
                  key={randomAnime.mal_id}
                  initial={{ opacity: 0, scale: 0.8, rotateY: 90 }}
                  animate={{ opacity: 1, scale: 1, rotateY: 0 }}
                  exit={{ opacity: 0, scale: 0.8, rotateY: -90 }}
                  transition={{ type: "spring", bounce: 0.4, duration: 0.8 }}
                  className="w-56 sm:w-64 neo-shadow"
                >
                  <AnimeCard anime={randomAnime} />
                </motion.div>
              ) : (
                <motion.div
                  key="placeholder"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="w-56 sm:w-64 aspect-[3/4] border-4 border-black bg-white flex flex-col items-center justify-center text-black p-6 text-center neo-shadow"
                >
                  <Sparkles size={64} strokeWidth={1} className="mb-6 opacity-80" />
                  <p className="font-black uppercase tracking-wider text-sm leading-relaxed">
                    {heroEmpty ? t('disc_hero_empty') : t('click_discover')}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </section>

      {/* Bölüm gezgini: gerçek DOM sırasındaki 9 bölüme çapa bağlantıları.
          Etiketler bölüm başlık anahtarlarından (daily_recs, trending_now,
          discover_region_title, shelf_title, genre_watchlist_title,
          social_feed_title); kısa başlığı olmayanlar için discNav_* anahtarları. */}
      <nav
        aria-label={t('discNav_label')}
        className="sticky top-[68px] sm:top-[84px] md:top-[104px] z-40 bg-black/95 backdrop-blur-md border-2 border-white/25 neo-shadow-white px-2 py-2"
      >
        <ul className="flex gap-2 overflow-x-auto hide-scrollbar">
          <li className="shrink-0">
            <a href="#discover-random" aria-label={t('discNav_random')} className={discNavLinkClass}>{t('discNav_random')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-daily" aria-label={t('daily_recs')} className={discNavLinkClass}>{t('daily_recs')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-trending" aria-label={t('trending_now')} className={discNavLinkClass}>{t('trending_now')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-region" aria-label={t('discover_region_title')} className={discNavLinkClass}>{t('discover_region_title')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-donghua" aria-label={t('shelf_title')} className={discNavLinkClass}>{t('shelf_title')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-similar" aria-label={t('discNav_similar')} className={discNavLinkClass}>{t('discNav_similar')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-genres" aria-label={t('genre_watchlist_title')} className={discNavLinkClass}>{t('genre_watchlist_title')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-media" aria-label={t('discNav_media')} className={discNavLinkClass}>{t('discNav_media')}</a>
          </li>
          <li className="shrink-0">
            <a href="#discover-social" aria-label={t('social_feed_title')} className={discNavLinkClass}>{t('social_feed_title')}</a>
          </li>
        </ul>
      </nav>

      {/* Günün Önerileri — keşif motorunun hemen altında, trendlerin üstünde */}
      <section id="discover-daily" className={discSectionClass}>
        <div className="flex items-center justify-between mb-8 pb-4 border-b-4 border-white/20 gap-4 flex-wrap">
          <div>
            <h2 className="text-3xl font-black text-white uppercase tracking-tighter flex items-center gap-4 flex-wrap">
              <Calendar size={28} strokeWidth={2.5} className="text-rose-500" />
              {t('daily_recs')}
              {personalized && picksState === 'ready' && (
                <span className="text-[9px] bg-amber-400 text-black font-black px-2 py-1 border border-black uppercase tracking-widest">
                  {t('picks_personalized')}
                </span>
              )}
            </h2>
            <p className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest mt-1">{t('picks_finished_subtitle')}</p>
          </div>
          <button
            type="button"
            onClick={refreshPicks}
            className="flex items-center gap-2 px-3 py-1.5 min-h-[44px] bg-black border-2 border-white text-white font-black text-xs uppercase hover:bg-white hover:text-black transition-colors"
          >
            <RotateCcw size={14} className={picksState === 'loading' ? 'animate-spin' : ''} aria-hidden="true" />
            {t('refresh')}
          </button>
        </div>

        {picksState === 'loading' ? (
          <>
            <span className="sr-only" role="status">{t('loading')}</span>
            <div aria-hidden="true" className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="aspect-[3/4] border-4 border-white/20 bg-white/5 animate-pulse" />
              ))}
            </div>
          </>
        ) : picksState === 'error' ? (
          <AnimeErrorCard
            code="RATE_LIMIT"
            title={t('data_load_error_title')}
            message={t('data_load_error_desc')}
            onRetry={refreshPicks}
          />
        ) : dailyPicks.length === 0 ? (
          <div className="p-8 flex flex-col items-center gap-3 text-center bg-black border-2 border-white/20 text-neutral-400 font-black uppercase">
            <Sparkles size={28} strokeWidth={2.5} aria-hidden="true" className="text-neutral-500" />
            <p>{t('no_results')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {dailyPicks.map((pick) => {
              const anime = toLegacyAnime(pick, typeof pick.externalIds?.mal === 'number' ? pick.externalIds.mal : 0);
              return (
                <AnimeCard key={pick.id} anime={anime} />
              );
            })}
          </div>
        )}
      </section>

      {/* Trending Section */}
      <section id="discover-trending" className={discSectionClass}>
        <div className="flex items-center justify-between mb-8 pb-4 border-b-4 border-white/20">
          <h2 className="text-3xl font-black text-white uppercase tracking-tighter flex items-center gap-4">
            {t('trending_now')}
            <span aria-hidden="true" className="flex h-3 w-3 rounded-full bg-rose-500 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
            </span>
          </h2>

          <button
            type="button"
            onClick={() => fetchTop()}
            className="flex items-center gap-2 px-3 py-1.5 min-h-[44px] bg-black border-2 border-white text-white font-black text-xs uppercase hover:bg-white hover:text-black transition-colors"
          >
            <RotateCcw size={14} className={loading ? "animate-spin" : ""} aria-hidden="true" />
            {t('refresh')}
          </button>
        </div>

        {loading && (!trending || trending.length === 0) ? (
          <>
            <span className="sr-only" role="status">{t('loading')}</span>
            <div aria-hidden="true" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
              {[...Array(10)].map((_, i) => (
                <div key={i} className="aspect-[3/4] border-4 border-white/20 bg-white/5 animate-pulse"></div>
              ))}
            </div>
          </>
        ) : trending && trending.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6">
            {trending.map((anime) => (
              <AnimeCard key={anime.mal_id} anime={anime} />
            ))}
          </div>
        ) : error ? (
          // Hook'un ham hata dizgisi sabit TR metnidir; kullanıcıya yerelleştirilmiş metni göster.
          <AnimeErrorCard
            code="RATE_LIMIT"
            title={t('trending_error_title')}
            message={t('trending_error_message')}
            onRetry={() => fetchTop()}
          />
        ) : (
          <div className="p-8 flex flex-col items-center gap-3 text-center bg-black border-2 border-white/20 text-neutral-400 font-black uppercase">
            <Sparkles size={28} strokeWidth={2.5} aria-hidden="true" className="text-neutral-500" />
            <p>{t('no_results')}</p>
          </div>
        )}
      </section>

      {/* Bölgesel Keşif — Çin (donghua) dahil menşe ülke filtresi */}
      <section ref={regionSectionRef} id="discover-region" className={discSectionClass}>
        <div className="flex items-start justify-between mb-8 pb-4 border-b-4 border-white/20 gap-4 flex-wrap">
          <div>
            <h2 className="text-3xl font-black text-white uppercase tracking-tighter flex items-center gap-4 flex-wrap">
              <Globe2 size={28} strokeWidth={2.5} className="text-amber-400" />
              {t('discover_region_title')}
              {selectedRegion && (
                <span className="text-[9px] bg-amber-400 text-black font-black px-2 py-1 border border-black uppercase tracking-widest">
                  {t(selectedRegion === 'CN' ? 'discover_region_cn' : 'discover_region_jp')}
                </span>
              )}
            </h2>
            <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest mt-1">{t('discover_region_subtitle')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => selectRegion(null)}
              aria-pressed={selectedRegion === null}
              className={cn(
                "px-3 py-2 min-h-[44px] text-xs font-black uppercase tracking-wider border-2 transition-colors",
                selectedRegion === null
                  ? "bg-white border-white text-black"
                  : "bg-black border-white/30 text-neutral-400 hover:border-white hover:text-white"
              )}
            >
              {t('discover_region_all')}
            </button>
            {REGIONS.map((region) => (
              <button
                key={region.id}
                type="button"
                onClick={() => selectRegion(selectedRegion === region.id ? null : region.id)}
                aria-pressed={selectedRegion === region.id}
                className={cn(
                  "px-3 py-2 min-h-[44px] text-xs font-black uppercase tracking-wider border-2 transition-colors flex items-center gap-2",
                  selectedRegion === region.id
                    ? "bg-white border-white text-black"
                    : "bg-black border-white/30 text-neutral-400 hover:border-white hover:text-white"
                )}
              >
                <span aria-hidden="true">{region.emoji}</span>
                {t(region.labelKey)}
              </button>
            ))}
          </div>
        </div>

        {selectedRegion === null ? (
          <p className="p-6 bg-black border-2 border-white/20 text-neutral-400 font-black uppercase tracking-wider text-xs leading-relaxed">
            {t('discover_region_pick')}
          </p>
        ) : regionState === 'loading' ? (
          <>
            <span className="sr-only" role="status">{t('loading')}</span>
            <div aria-hidden="true" className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
              {[...Array(12)].map((_, i) => (
                <div key={i} className="aspect-[3/4] border-4 border-white/20 bg-white/5 animate-pulse" />
              ))}
            </div>
          </>
        ) : regionState === 'empty' ? (
          <div className="p-8 bg-black border-2 border-white/20 space-y-3">
            <p className="text-neutral-300 font-black uppercase tracking-wider text-xs leading-relaxed">{t('discover_region_empty')}</p>
            <p className="text-neutral-400 font-bold uppercase tracking-wider text-[10px] leading-relaxed">{t('discover_region_missing')}</p>
          </div>
        ) : regionState === 'error' ? (
          <AnimeErrorCard
            code="RATE_LIMIT"
            title={t('data_load_error_title')}
            message={t('data_load_error_desc')}
            onRetry={() => selectedRegion && selectRegion(selectedRegion)}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-6">
              {regionItems.map((anime) => (
                <AnimeCard key={anime.anilist_id ?? anime.mal_id} anime={anime} />
              ))}
            </div>
            {selectedRegion === 'CN' && (
              <p className="mt-4 text-[10px] font-bold text-neutral-400 uppercase tracking-wider leading-relaxed">
                {t('discover_region_missing')}
              </p>
            )}
          </>
        )}
      </section>

      {/* Elle küratörlü Xianxia & Donghua rafı */}
      <section id="discover-donghua" className={discSectionClass}>
        <LazyMount fallback={sectionSkeleton}>
          <DonghuaShelf />
        </LazyMount>
      </section>

      {/* NEW FEATURE: Similar Anime Recommendation Engine */}
      <section id="discover-similar" className={discSectionClass}>
        <LazyMount fallback={sectionSkeleton}>
          <SimilarAnimeFinder />
        </LazyMount>
      </section>

      {/* Recharts Genre Data Visualization Section */}
      <section id="discover-genres" className={discSectionClass}>
        <LazyMount fallback={sectionSkeleton}>
          <Suspense fallback={sectionSkeleton}>
            <GenreTrendingVisualization />
          </Suspense>
        </LazyMount>
      </section>

      {/* Multi-Media (Manga, Novel, Games) & Waifu/Husbando Character Shrine */}
      <section id="discover-media" className={discSectionClass}>
        <LazyMount fallback={sectionSkeleton}>
          <Suspense fallback={sectionSkeleton}>
            <MultiMediaHub />
          </Suspense>
        </LazyMount>
      </section>

      {/* Community Social Feed Section */}
      <section id="discover-social" className={`${discSectionClass} pt-4`}>
        <LazyMount fallback={sectionSkeleton}>
          <Suspense fallback={sectionSkeleton}>
            <SocialFeedSection />
          </Suspense>
        </LazyMount>
      </section>
    </div>
  );
};
