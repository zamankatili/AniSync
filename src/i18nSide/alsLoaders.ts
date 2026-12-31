// P-03: per-language dynamic import map for als side strings.
export const alsLoaders: Record<string, () => Promise<Record<string, string>>> = {
  tr: () => import('./als/tr').then((m) => m.default),
  en: () => import('./als/en').then((m) => m.default),
  ja: () => import('./als/ja').then((m) => m.default),
  fr: () => import('./als/fr').then((m) => m.default),
};
