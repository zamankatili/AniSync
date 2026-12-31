// Aggregated admin translations (all four languages).
// The app runtime (src/i18n.ts) loads languages lazily via ./i18nSide/adminLoaders;
// this aggregation remains for tests/compatibility only.
import tr from './i18nSide/admin/tr';
import en from './i18nSide/admin/en';
import ja from './i18nSide/admin/ja';
import fr from './i18nSide/admin/fr';

export type AdminLang = 'tr' | 'en' | 'ja' | 'fr';

export const adminTranslations: Record<AdminLang, Record<string, string>> = { tr, en, ja, fr };
