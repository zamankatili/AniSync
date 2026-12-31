// Aggregated productPass translations (all four languages).
// The app runtime (src/i18n.ts) loads languages lazily via ./i18nSide/productPassLoaders;
// this aggregation remains for tests/compatibility only.
import tr from './i18nSide/productPass/tr';
import en from './i18nSide/productPass/en';
import ja from './i18nSide/productPass/ja';
import fr from './i18nSide/productPass/fr';

export type ProductLang = 'tr' | 'en' | 'ja' | 'fr';

export const productPassTranslations: Record<ProductLang, Record<string, string>> = { tr, en, ja, fr };
