// P-03: per-language dynamic import map for admin side strings.
export const adminLoaders: Record<string, () => Promise<Record<string, string>>> = {
  tr: () => import('./admin/tr').then((m) => m.default),
  en: () => import('./admin/en').then((m) => m.default),
  ja: () => import('./admin/ja').then((m) => m.default),
  fr: () => import('./admin/fr').then((m) => m.default),
};
