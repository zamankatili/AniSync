import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { animeLifeSimTranslations } from './i18nAnimeLifeSim';
import { adminTranslations } from './i18nAdmin';
import { productPassTranslations } from './i18nProductPass';
import { languageForCountry } from './lib/countryLanguage';

/**
 * Locale kaynakları route-level bölme için dinamik yüklenir:
 * `src/i18n/locales/{tr,en,ja,fr}.ts` — yalnızca algılanan dil + `en` (fallback)
 * başlangıçta indirilir; `languageChanged` ile diğer diller de yüklenir.
 */
const loaders: Record<string, () => Promise<{ default: { translation: Record<string, string> } }>> = {
  tr: () => import('./i18n/locales/tr'),
  en: () => import('./i18n/locales/en'),
  ja: () => import('./i18n/locales/ja'),
  fr: () => import('./i18n/locales/fr'),
};

const baseLang = (lng: string | undefined) => (lng || 'en').split('-')[0].toLowerCase();

/** Yüklü locale taban dilleri (react-i18next late-added namespace'leri otomatik yeniden boyamaz; yeniden tetikleriz) */
const loadedBase = new Set<string>();

async function loadLocale(lng: string) {
  const base = baseLang(lng);
  const loader = loaders[base];
  if (!loader) return;
  if (loadedBase.has(base)) return;
  const mod = await loader();
  const translation = {
    ...mod.default.translation,
    ...(animeLifeSimTranslations as any)[base],
    ...(adminTranslations as any)[base],
    ...(productPassTranslations as any)[base],
  };
  i18n.addResourceBundle(base, 'translation', translation, true, true);
  loadedBase.add(base);
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {},
    fallbackLng: 'en',
    supportedLngs: ['tr', 'en', 'ja', 'fr'],
    nonExplicitSupportedLngs: true,
    // `index.html` hreflang ve sitemap alternatifleri `?lang=xx` kullanır.
    // Dedektörün varsayılanı `lng` olduğu için açıkça eşlenir; yalnızca
    // `localStorage`'a yazılır (cookie yok — KVKK/GDPR sadeleştirmesi).
    detection: {
      order: ['querystring', 'localStorage', 'navigator', 'htmlTag'],
      lookupQuerystring: 'lang',
      caches: ['localStorage'],
    },
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
  });

const HTML_LANG: Record<string, string> = { tr: 'tr', en: 'en', ja: 'ja', fr: 'fr' };
const syncHtmlLang = (lng?: string) => {
  if (typeof document === 'undefined') return;
  const base = baseLang(lng);
  document.documentElement.lang = HTML_LANG[base] || 'en';
};

// Başlangıç: algılanan dil + en (fallback). Suspense'e güvenmek yerine
// main.tsx ilk render'dan önce bu promise'i bekler.
// Bölge sorgusu burada BEKLENMEZ (bkz. countryLanguage): /api/geo 1200 ms'ye
// kadar sürebildiği için ilk boyamayı geciktiriyordu.
export const i18nReady = Promise.all([loadLocale(i18n.language), loadLocale('en')]).then(() => {
  syncHtmlLang(i18n.language);
});

/**
 * Bölgeye göre otomatik dil (ilk ziyarette): kayıtlı açık tercih
 * (localStorage dedektör önbelleği veya ?lang=) varsa dokunulmaz;
 * yoksa /api/geo ülke/bölge kodundan dil seçilir ve dedektör
 * önbelleği üzerinden kalıcılaşır. Başarısızlıkta dedektör sonucu kalır.
 */
const COUNTRY_IP_TIMEOUT_MS = 1200;

async function applyCountryLanguage(): Promise<void> {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('i18nextLng')) return;
  } catch {
    // Depolama kapalıysa sorgu dizesi kontrolüne düşülür.
  }
  try {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('lang')) return;
  } catch {
    // URL okunamazsa bölge adımına devam edilir.
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? setTimeout(() => controller.abort(), COUNTRY_IP_TIMEOUT_MS)
    : null;
  try {
    const response = await fetch('/api/geo', {
      credentials: 'omit',
      signal: controller?.signal,
    });
    if (!response.ok) return;
    const data = (await response.json()) as { country?: unknown; region?: unknown };
    const lang = languageForCountry(data?.country, data?.region);
    if (!lang || baseLang(i18n.language) === lang) return;
    await i18n.changeLanguage(lang);
  } catch {
    // Geo alınamazsa dedektör sonucu (tarayıcı dili) korunur.
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Bölgeye göre dil tespiti kritik yolun DIŞINDA çalışır: i18n hazır olur olmaz
 * arka planda `/api/geo` sorulur; sonuç farklıysa `changeLanguage` ile dil
 * değişir (aşağıdaki `languageChanged` yükleyicisi devreye girer). Böylece ilk
 * boyama geo yanıtını beklemez; dil, gelirse bir an sonra güncellenir.
 */
export const countryLanguage = i18nReady.then(() => applyCountryLanguage());

i18n.on('languageChanged', (lng) => {
  const base = baseLang(lng);
  const wasLoaded = loadedBase.has(base);
  void loadLocale(lng).then(() => {
    syncHtmlLang(lng);
    // Yeni bundle anlamsal olarak hazır → değişikliği tekrar yayınla ki
    // react-i18next aboneleri yeni kaynakla yeniden boyansın
    // (aksi halde fallback dilinde kalır — kullanıcı JA seçse de EN görür)
    if (!wasLoaded) {
      void i18n.changeLanguage(lng);
    }
  });
});

export default i18n;
