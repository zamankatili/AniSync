// Aggregated als translations (all four languages).
// The app runtime (src/i18n.ts) loads languages lazily via ./i18nSide/alsLoaders;
// this aggregation remains for tests/compatibility only.
import tr from './i18nSide/als/tr';
import en from './i18nSide/als/en';
import ja from './i18nSide/als/ja';
import fr from './i18nSide/als/fr';

export type AnimeLifeSimLang = 'tr' | 'en' | 'ja' | 'fr';

export const animeLifeSimTranslations: Record<AnimeLifeSimLang, Record<string, string>> = { tr, en, ja, fr };
