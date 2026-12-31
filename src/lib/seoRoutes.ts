/**
 * SEO rota haritası — tek kaynak.
 *
 * `SEOManager` bu listeleri kullanır; `seoFiles.test.ts` sitemap/robots ve
 * sayfa meta'larının bu listelerle uyumlu kaldığını doğrular. Yeni bir rota
 * eklerken hem burayı hem `public/sitemap.xml`'i güncelleyin.
 */

/** Kendi `<PageMeta>` bileşenini kullanan dinamik önekler. */
export const SELF_MANAGED_PREFIXES = ['/anime/', '/media/'] as const;

/** Kendi `<PageMeta>` bileşenini kullanan statik rotalar. */
export const SELF_MANAGED_EXACT = [
  '/anime-life-sim',
  '/dle',
  '/arcade',
  '/lore',
  '/text-adventure',
  '/challenge',
  '/scenes',
  '/confessions',
] as const;

export const SITE_BASE_URL = 'https://anisync-tau.vercel.app';

export interface SitemapRoute {
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: string;
}

/** Arama motorlarına açık, gerçek içerikli rotalar. */
export const PUBLIC_SITEMAP_ROUTES: SitemapRoute[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/discover', changefreq: 'daily', priority: '0.9' },
  { path: '/calendar', changefreq: 'daily', priority: '0.8' },
  { path: '/lists', changefreq: 'weekly', priority: '0.8' },
  { path: '/challenge', changefreq: 'daily', priority: '0.8' },
  { path: '/anime-life-sim', changefreq: 'weekly', priority: '0.8' },
  { path: '/arcade', changefreq: 'weekly', priority: '0.7' },
  { path: '/music-quiz', changefreq: 'daily', priority: '0.7' },
  { path: '/voice-duel', changefreq: 'weekly', priority: '0.7' },
  { path: '/dle', changefreq: 'daily', priority: '0.7' },
  { path: '/lore', changefreq: 'weekly', priority: '0.6' },
  { path: '/scenes', changefreq: 'weekly', priority: '0.7' },
  { path: '/text-adventure', changefreq: 'weekly', priority: '0.7' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.3' },
  { path: '/terms', changefreq: 'yearly', priority: '0.3' },
  { path: '/guidelines', changefreq: 'yearly', priority: '0.3' },
];

/** Kişisel/oturum gerektiren sayfalar: sitemap'e girmez, meta'da noindex alır. */
export const NOINDEX_EXACT = [
  '/list',
  '/profile',
  '/online',
  '/watch-party',
  '/grid-maker',
  '/admin',
  '/onboarding',
  // Kişisel türetme içerir (kendi listenizden ilerleme); herkese açık
  // sitemap'e girmez — bkz. docs/product/03 §8.2 (varsayılan: ekle kararı
  // ana ajanın; sitemap senkronu PUBLIC_SITEMAP_ROUTES'a taşımayı gerektirir).
  '/expeditions',
] as const;

export const NOINDEX_PREFIXES = ['/profile/', '/watch-party/'] as const;
