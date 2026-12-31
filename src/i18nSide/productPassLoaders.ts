// P-03: per-language dynamic import map for productPass side strings.
export const productPassLoaders: Record<string, () => Promise<Record<string, string>>> = {
  tr: () => import('./productPass/tr').then((m) => m.default),
  en: () => import('./productPass/en').then((m) => m.default),
  ja: () => import('./productPass/ja').then((m) => m.default),
  fr: () => import('./productPass/fr').then((m) => m.default),
};
