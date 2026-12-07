/**
 * GA4 (gtag) ölçüm katmanı — rıza kapılı, env kapılı, kişisel veri taşımaz.
 *
 * Kurallar:
 *  - `VITE_GA4_ID` tanımlı değilse hiçbir script yüklenmez (no-op).
 *  - KVKK: kullanıcı açıkça "Kabul et" demeden gtag çalışmaz. Seçim
 *    `localStorage`'da saklanır; "Reddet" kalıcıdır ve tekrar sorulmaz.
 *  - URL'ler analiz öncesi sadeleştirilir: query/hash atılır, kimlik
 *    segmentleri `:id` ile değiştirilir. E-posta/uid gibi veriler gönderilmez.
 *  - Özel olay adları ve parametreleri allowlist ile sınırlıdır; serbest metin
 *    parametresi gönderilmez (yanlışlıkla PII sızmasın).
 */

export type AnalyticsConsent = 'granted' | 'denied' | 'unset';

export const ANALYTICS_CONSENT_KEY = 'anisync_analytics_consent';

/** GA4 ölçüm kimliği (G-XXXXXXX). Tanımsızsa analiz tamamen kapalıdır. */
export const GA4_MEASUREMENT_ID = String(import.meta.env.VITE_GA4_ID ?? '').trim();

const GA4_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/i;

/** Kimlik taşıyan yol segmentlerinin ebeveynleri. */
const ID_PARENTS = new Set(['anime', 'media', 'watch-party', 'profile', 'u']);

/** Özel olaylarda kabul edilen parametre adları. */
export const ALLOWED_EVENT_PARAMS = [
  'route',
  'surface',
  'mode',
  'difficulty',
  'lang',
  'result',
  'source',
  'count',
] as const;

const EVENT_NAME_PATTERN = /^[a-z][a-z0-9_]{2,39}$/;

/**
 * Zevk → öneri → ortak zevk → geri bildirim döngüsünün olay şeması.
 * Parametreler allowlist ile sınırlıdır; başlık, UID veya serbest metin yok.
 */
export const TASTE_LOOP_EVENTS = {
  TASTE_SAVED: 'taste_saved',
  RECOMMENDATION_OPENED: 'recommendation_opened',
  RECOMMENDATION_ADDED: 'recommendation_added',
  TASTE_MATCH_OPENED: 'taste_match_opened',
  TASTE_FEEDBACK: 'taste_feedback',
} as const;

/**
 * İlerleme ekonomisi olay şeması (docs/product/02 §12 önerisi; parametre
 * disiplini docs/product/03 §5/Ek A ile aynı: yalnız allowlist parametreleri,
 * kişisel veri yok). Olaylar `trackEvent` üzerinden gider — rıza yoksa veya
 * GA4 kimliği tanımsızsa hiçbir şey gönderilmez.
 *
 * Parametre kullanımı:
 *  - `xp_awarded`: `source`=XP aksiyonu (`daily_login`, `game_finish`, …),
 *    `count`=verilen XP, `difficulty` varsa oyun zorluğu.
 *  - `level_up`: `count`=ulaşılan seviye.
 *  - `streak_day`: `count`=güncel seri günü.
 *  - `badge_unlocked`: `result`=rozet kimliği, `mode`=rozet kategorisi.
 *  - `weekly_answered`: `result`=`correct|incorrect|opinion`, `count`=XP.
 *  - `weekly_day_complete`: `mode`=gün indeksi (0-7), `count`=toplam cevap.
 *  - Faz 2 (docs/product/03 §8.4): `expedition_started` / `expedition_completed`:
 *    `result`=sefer kimliği (≤40 kr), `surface`=yüzey;
 *    `expedition_step_done`: `result`=sefer kimliği, `mode`=adım fiili,
 *    `count`=tamamlanan adım sayısı;
 *    `mastery_tier_unlocked`: `result`=kol anahtarı (`genre:action` /
 *    `era:1990s` biçimi, ≤40 kr), `mode`=kademe (1-3);
 *    `exploration_map_opened` / `exploration_region_opened`:
 *    `result`=bölge anahtarı, `source`=`map`.
 *  - Faz 3 (docs/product/03 §5.6/§5.7.2, §8.4): `season_viewed` /
 *    `season_milestone_done` / `season_completed`:
 *    `result`=`seasonId` (örn. `2026-winter`, ≤40 kr), `mode`=milestone
 *    anahtarı (`started`/`midpoint`/`final`/`community`, yalnız
 *    `season_milestone_done`'da) veya yolculuk türü;
 *    `welcome_back_shown`: `count`=boşluk günü (≥7);
 *    `welcome_back_quest_done`: `result`=dönüş görevi anahtarı, `mode`=görev türü.
 *    Çağrı noktaları Faz 2/3 UI katmanındadır; burada yalnız olay adları yaşar.
 */
export const PROGRESS_EVENTS = {
  XP_AWARDED: 'xp_awarded',
  LEVEL_UP: 'level_up',
  STREAK_DAY: 'streak_day',
  BADGE_UNLOCKED: 'badge_unlocked',
  WEEKLY_ANSWERED: 'weekly_answered',
  WEEKLY_DAY_COMPLETE: 'weekly_day_complete',
  EXPEDITION_STARTED: 'expedition_started',
  EXPEDITION_STEP_DONE: 'expedition_step_done',
  EXPEDITION_COMPLETED: 'expedition_completed',
  MASTERY_TIER_UNLOCKED: 'mastery_tier_unlocked',
  EXPLORATION_MAP_OPENED: 'exploration_map_opened',
  EXPLORATION_REGION_OPENED: 'exploration_region_opened',
  SEASON_VIEWED: 'season_viewed',
  SEASON_MILESTONE_DONE: 'season_milestone_done',
  SEASON_COMPLETED: 'season_completed',
  WELCOME_BACK_SHOWN: 'welcome_back_shown',
  WELCOME_BACK_QUEST_DONE: 'welcome_back_quest_done',
} as const;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const isAnalyticsConfigured = (): boolean =>
  GA4_ID_PATTERN.test(GA4_MEASUREMENT_ID);

const safeStorage = (): Storage | null => {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
};

export function getAnalyticsConsent(): AnalyticsConsent {
  const storage = safeStorage();
  const raw = storage?.getItem(ANALYTICS_CONSENT_KEY);
  if (raw === 'granted' || raw === 'denied') return raw;
  return 'unset';
}

/**
 * Rıza kararını kaydeder. `granted` ise gtag hemen yüklenir; `denied` ise
 * yüklenmiş bir script varsa etkisizleştirilir (yeni sayfa görüntülemesi
 * gönderilmez — script kaldırma tarayıcı tarafında garanti değildir).
 */
export function setAnalyticsConsent(decision: 'granted' | 'denied'): void {
  const storage = safeStorage();
  try {
    storage?.setItem(ANALYTICS_CONSENT_KEY, decision);
  } catch {
    // Depolama engelliyse oturum boyunca bellekte tutulur.
  }
  consentOverride = decision;
  if (decision === 'granted') initAnalytics();
}

let consentOverride: AnalyticsConsent | null = null;
let scriptRequested = false;
let lastTrackedPath = '';

const currentConsent = (): AnalyticsConsent => consentOverride ?? getAnalyticsConsent();

/**
 * Sadece rıza verildiyse gtag script'ini bir kez enjekte eder.
 * Birden çok çağrı güvenlidir.
 */
export function initAnalytics(): void {
  if (!isAnalyticsConfigured() || typeof document === 'undefined') return;
  if (currentConsent() !== 'granted') return;
  if (scriptRequested) return;
  scriptRequested = true;

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA4_MEASUREMENT_ID)}`;
  script.dataset.anisyncAnalytics = 'ga4';
  document.head.appendChild(script);

  window.dataLayer = window.dataLayer || [];
  window.gtag = (...args: unknown[]) => {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted',
  });
  window.gtag('config', GA4_MEASUREMENT_ID, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
}

/**
 * Rızayı geri çeker (footer'daki "Gizlilik tercihleri" düğmesi bunu çağırır).
 *
 * Saklanan rıza anahtarı silinir; oturum boyunca bellek içi geçersiz kılma
 * `denied` olur (bu oturumda hiçbir olay gönderilmez) ve gtag yüklüyse
 * consent `update` ile `denied`'a çekilir. Anahtar silindiği için bir
 * sonraki yüklemede rıza bandı yeniden sorar — kullanıcı orada tekrar
 * reddedebilir. Yüklü script'in kaldırılması tarayıcı tarafında garanti
 * değildir; güvence, gönderim kapıları + consent update'idir.
 */
export function withdrawAnalyticsConsent(): void {
  consentOverride = 'denied';
  const storage = safeStorage();
  try {
    storage?.removeItem(ANALYTICS_CONSENT_KEY);
  } catch {
    // Depolama engelliyse bellek içi denied bu oturumu korur.
  }
  if (typeof window !== 'undefined' && window.gtag) {
    window.gtag('consent', 'update', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
    });
  }
}

/**
 * Analiz için yolu sadeleştirir: query/hash atılır, kimlik segmentleri
 * `:id` olur. Örn. `/anime/16498?x=1` → `/anime/:id`.
 */
export function sanitizeAnalyticsPath(rawPath: string): string {
  const clean = String(rawPath ?? '').split(/[?#]/)[0] || '/';
  const segments = clean.split('/');
  const result = segments.map((segment, index) => {
    if (!segment) return segment;
    const parent = segments[index - 1];
    if (parent && ID_PARENTS.has(parent)) return ':id';
    return segment;
  });
  const path = result.join('/');
  return path.startsWith('/') ? path : `/${path}`;
}

/** Sayfa görüntülemesi — aynı yol için tekrar göndermez (StrictMode/rerender koruması). */
export function trackPageView(rawPath: string, title?: string): void {
  if (!isAnalyticsConfigured() || currentConsent() !== 'granted') return;
  const path = sanitizeAnalyticsPath(rawPath);
  if (path === lastTrackedPath) return;
  lastTrackedPath = path;
  window.gtag?.('event', 'page_view', {
    page_path: path,
    page_location: `${window.location.origin}${path}`,
    ...(title ? { page_title: title } : {}),
  });
}

/**
 * Allowlist dışındaki olay adları ve parametreler sessizce düşürülür.
 * Dönüş değeri testlerde ve hata ayıklamada kullanılır.
 */
export function trackEvent(
  name: string,
  params: Record<string, unknown> = {},
): boolean {
  if (!isAnalyticsConfigured() || currentConsent() !== 'granted') return false;
  const cleanName = sanitizeEventName(name);
  if (!cleanName) return false;
  window.gtag?.('event', cleanName, sanitizeEventParams(params));
  return true;
}

/**
 * Dönüşüm olayını tarayıcı başına bir kez gönderir.
 *
 * Aktivasyon hunisi için kullanılır (kayıt, ilk liste, ilk oyun bitirme).
 * Ölçüm rızası yoksa hiçbir şey işaretlenmez; rıza sonradan verilirse
 * dönüşüm bir sonraki tetiklemede kaydedilir. Bu, `localStorage` temizlenirse
 * yeniden sayılabileceği anlamına gelir — dürüst sınır: tarayıcı bazlı.
 */
export function trackConversionOnce(
  key: string,
  name: string,
  params: Record<string, unknown> = {},
): boolean {
  if (!/^[a-z0-9_]{2,32}$/.test(key)) return false;
  const storage = safeStorage();
  const storageKey = `anisync_conv_${key}`;
  try {
    if (storage?.getItem(storageKey) === '1') return false;
  } catch {
    // Depolama okunamıyorsa gönderimi engelleme; en fazla bir kez fazla sayılır.
  }

  const sent = trackEvent(name, params);
  if (sent) {
    try {
      storage?.setItem(storageKey, '1');
    } catch {
      // Depolama kapalıysa dönüşüm yine de gönderildi.
    }
  }
  return sent;
}

/** Olay adı allowlist'i — geçersizse `null`. */
export function sanitizeEventName(name: string): string | null {
  const value = String(name ?? '').trim();
  return EVENT_NAME_PATTERN.test(value) ? value : null;
}

/**
 * Parametre allowlist'i. Serbest metin yerine kısa etiket kabul edilir;
 * 40 karakterden uzun değerler PII riski taşıdığı için atılır.
 */
export function sanitizeEventParams(
  params: Record<string, unknown>,
): Record<string, string | number | boolean> {
  const clean: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(params ?? {})) {
    if (!(ALLOWED_EVENT_PARAMS as readonly string[]).includes(key)) continue;
    if (typeof value === 'string') {
      if (value.length > 0 && value.length <= 40) clean[key] = value;
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      clean[key] = value;
    } else if (typeof value === 'boolean') {
      clean[key] = value;
    }
  }
  return clean;
}
