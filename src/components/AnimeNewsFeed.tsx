import React, { useState, useEffect } from 'react';
import { 
  Newspaper, RefreshCw, ExternalLink, Sparkles, Search, 
  Flame, Clock, ChevronRight, Share2, Bookmark, Check, Loader2, Globe
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useToastStore } from '../store/useToastStore';
import { cn, getSafeImageUrl } from '../lib/utils';
import { fetchLiveNews, AnimeNewsItem, type NewsSourceKind } from '../lib/newsService';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { formatRelativeTime } from '../lib/relativeTime';

const NEWS_SOURCE_LABEL_KEY: Record<NewsSourceKind, string> = {
  live_rss: 'news_source_live_rss',
  cache_stale: 'news_source_cache_stale',
  local_cache: 'news_source_local_cache',
  local_cache_stale: 'news_source_local_cache_stale',
  jikan_schedule: 'news_source_jikan_live_schedule',
  unavailable: 'news_source_unavailable',
};

export const AnimeNewsFeed: React.FC = () => {
  const { t, currentLang } = useAppTranslation();
  const [news, setNews] = useState<AnimeNewsItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [sourceKind, setSourceKind] = useState<NewsSourceKind | null>(null);
  const [isStale, setIsStale] = useState<boolean>(false);
  const sourceLabel = sourceKind ? t(NEWS_SOURCE_LABEL_KEY[sourceKind]) : '';
  const [savedNewsIds, setSavedNewsIds] = useState<Set<string | number>>(new Set());
  const { addToast } = useToastStore();

  const fetchLatestAnimeNews = async (isManualRefresh = false) => {
    setLoading(true);
    try {
      const result = await fetchLiveNews(isManualRefresh);
      setNews(result.news);
      setIsStale(result.stale);
      setSourceKind(result.sourceKind);
      setLastUpdated(new Intl.DateTimeFormat(currentLang.slice(0, 2) || 'tr', {
        hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short',
      }).format(new Date(result.fetchedAt)));
      if (isManualRefresh) {
        addToast(t('news_updated_toast', { source: t(NEWS_SOURCE_LABEL_KEY[result.sourceKind]) }), 'success');
      }
    } catch (err) {
      console.warn('Anime news fetch failed:', err);
      setNews([]);
      setIsStale(true);
    } finally {
      setLoading(false);
    }
  };

  // Auto-refresh every 12 hours
  useEffect(() => {
    fetchLatestAnimeNews(false);
    
    const twelveHours = 12 * 60 * 60 * 1000;
    const interval = setInterval(() => {
      fetchLatestAnimeNews(true);
    }, twelveHours);
    
    return () => clearInterval(interval);
  }, []);

  const toggleSaveNews = (id: string | number) => {
    setSavedNewsIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        addToast(t('removed_saved'), 'info');
      } else {
        next.add(id);
        addToast(t('saved_added'), 'success');
      }
      return next;
    });
  };

  const filteredNews = news.filter((item) => {
    const matchesCat = activeCategory === 'ALL' || item.category === activeCategory;
    const matchesSearch = 
      item.title.toLowerCase().includes(searchFilter.toLowerCase()) ||
      item.summary.toLowerCase().includes(searchFilter.toLowerCase()) ||
      item.source.toLowerCase().includes(searchFilter.toLowerCase());
    return matchesCat && matchesSearch;
  });

  return (
    <div className="neo-surface-dark p-5 md:p-6 mb-8 relative overflow-hidden">
      {/* Decorative background glow */}
      <div className="absolute top-0 right-0 w-64 h-64 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b-2 border-white/20 mb-5 relative z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-cyan-500 text-black flex items-center justify-center font-black border-2 border-white neo-shadow">
            <Newspaper size={22} strokeWidth={2.5} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl md:text-2xl font-black uppercase text-white tracking-tight">
                {sourceKind === 'jikan_schedule' || isStale ? t('news_header_cached') : t('live_news_header')}
              </h2>
              {sourceLabel && (
                <span className="bg-cyan-500 text-black font-black text-[10px] px-2 py-0.5 border border-white uppercase flex items-center gap-1 neo-shadow-2-white">
                  <Globe size={11} /> {sourceLabel}
                </span>
              )}
              {isStale && (
                <span className="bg-neutral-800 text-neutral-300 font-black text-[10px] px-2 py-0.5 border border-white/30 uppercase">
                  {t('data_stale_badge')}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 font-bold uppercase tracking-wider">
              {t('live_news_desc')}{lastUpdated ? ` • ${t('updated_at_label')} ${lastUpdated}` : ''}
            </p>
          </div>
        </div>

        <button
          onClick={() => fetchLatestAnimeNews(true)}
          disabled={loading}
          className="min-h-[44px] px-4 py-2 bg-white hover:bg-cyan-400 text-black font-black text-xs uppercase border-2 border-white flex items-center justify-center gap-2 transition-all active:translate-y-0.5 cursor-pointer disabled:opacity-50 neo-shadow-white shrink-0"
        >
          <RefreshCw size={14} className={cn(loading && "animate-spin")} strokeWidth={3} />
          <span>{loading ? t('updating') : t('news_refresh')}</span>
        </button>
      </div>

      {/* Filters & Search Row */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-6 relative z-10">
        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
          {[
            { id: 'ALL', labelKey: 'all_news' },
            { id: 'DUYURU', labelKey: 'announcements' },
            { id: 'FRAGMAN', labelKey: 'trailers' },
            { id: 'FİLM', labelKey: 'movies_news' },
            { id: 'SEZON', labelKey: 'season_news' }
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                "inline-flex min-h-[44px] items-center justify-center px-3 py-1.5 border-2 border-white font-black text-[11px] uppercase whitespace-nowrap cursor-pointer transition-colors",
                activeCategory === cat.id
                  ? "bg-cyan-500 text-black neo-shadow-white"
                  : "bg-neutral-900 hover:bg-neutral-800 text-white"
              )}
            >
              {t(cat.labelKey as string)}
            </button>
          ))}
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-60 shrink-0">
          <input
            type="text"
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            placeholder={t('news_search_placeholder')}
            className="w-full px-3 py-1.5 pl-8 border-2 border-white font-bold text-xs bg-black text-white placeholder-neutral-500 focus:outline-none focus:border-cyan-400 uppercase"
          />
          <Search size={14} className="absolute left-2.5 top-2.5 text-neutral-400" />
        </div>
      </div>

      {/* News Grid */}
      <div className="space-y-4 relative z-10">
        {filteredNews.length > 0 ? (
          filteredNews.map((item, index) => {
            const isSaved = savedNewsIds.has(item.id);
            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: index * 0.05 }}
                className="bg-neutral-950 border-2 border-white/30 hover:border-white p-4 transition-all duration-200 group flex flex-col md:flex-row gap-4 relative overflow-hidden"
              >
                {/* Hot Tag Banner */}
                {item.isHot && (
                  <div className="absolute top-0 right-0 bg-rose-600 text-white text-[9px] font-black uppercase px-2 py-0.5 border-b-2 border-l-2 border-white flex items-center gap-1 z-10">
                    <Flame size={10} strokeWidth={3} /> {t('breaking_news')}
                  </div>
                )}

                {/* News Image */}
                <div className="w-full md:w-44 h-36 bg-black border-2 border-white shrink-0 overflow-hidden relative">
                  <img
                    src={getSafeImageUrl(item.imageUrl)}
                    alt={item.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    referrerPolicy="no-referrer" loading="lazy" decoding="async" />
                  <div className="absolute bottom-1 left-1 bg-black/90 text-white px-1.5 py-0.5 border border-white/50 font-black text-[9px] uppercase">
                    {item.category}
                  </div>
                </div>

                {/* News Details */}
                <div className="flex-1 flex flex-col justify-between min-w-0">
                  <div>
                    <div className="flex items-center gap-2 mb-1.5 text-[10px] font-black uppercase">
                      <span className="text-cyan-400 bg-cyan-950 border border-cyan-500 px-1.5 py-0.2">
                        {item.source}
                      </span>
                      <span className="text-neutral-500">•</span>
                      <span className="text-neutral-400 flex items-center gap-1 font-mono">
                        <Clock size={10} /> {formatRelativeTime(item.publishedAt ?? item.date, currentLang)}
                      </span>
                    </div>

                    <h3 lang="en" className="text-base md:text-lg font-black text-white uppercase tracking-tight leading-snug group-hover:text-cyan-400 transition-colors mb-2 line-clamp-2">
                      {item.title}
                    </h3>

                    <p lang="en" className="text-xs text-neutral-300 font-bold leading-relaxed line-clamp-2 mb-3">
                      {item.summary}
                    </p>
                  </div>

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/10 gap-2">
                    <a
                      href={item.linkUrl || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-xs font-black uppercase text-black bg-white hover:bg-cyan-400 px-3 py-1.5 border border-black transition-colors cursor-pointer neo-shadow-2-black"
                    >
                      <span>{t('continue_reading')}</span>
                      <ChevronRight size={14} strokeWidth={3} />
                    </a>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleSaveNews(item.id)}
                        aria-label={isSaved ? t('unsave_news') : t('save_news')}
                        aria-pressed={isSaved}
                        className={cn(
                          "inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 border border-white/40 text-xs font-black uppercase transition-colors cursor-pointer",
                          isSaved ? "bg-amber-400 text-black border-amber-400" : "text-neutral-300 hover:text-white hover:border-white"
                        )}
                        title={isSaved ? t('unsave_news') : t('save_news')}
                      >
                        <Bookmark size={13} className={isSaved ? "fill-black" : ""} aria-hidden="true" />
                      </button>

                      <button
                        onClick={() => {
                          if (navigator.share) {
                            navigator.share({ title: item.title, text: item.summary, url: item.linkUrl || window.location.href }).catch(() => {});
                          } else {
                            navigator.clipboard.writeText(`${item.title} - ${item.linkUrl || window.location.href}`);
                            addToast(t('link_copied'), 'success');
                          }
                        }}
                        aria-label={t('share_news')}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-1.5 border border-white/40 text-neutral-300 hover:text-white hover:border-white transition-colors cursor-pointer"
                        title={t('share_news')}
                      >
                        <Share2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })
        ) : (
          <div className="bg-black border-2 border-white/30 p-8 text-center">
            <Search size={32} className="mx-auto mb-2 text-neutral-500" />
            <p className="font-black text-sm uppercase text-white mb-1">{t('no_news_found')}</p>
            <p className="text-xs text-neutral-400 font-bold">{t('no_news_hint')}</p>
          </div>
        )}
      </div>
    </div>
  );
};
