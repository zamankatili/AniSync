/**
 * Hangi giriş yöntemlerinin UI'da gösterileceğini belirler.
 *
 * - Google: Firebase projesinde etkin kabul edilir (mevcut bootstrap yöntem).
 * - E-posta/şifre: varsayılan açık. Firebase Console'da Email/Password
 *   sağlayıcısı kapatılırsa `VITE_AUTH_EMAIL_PASSWORD=false` ile gizlenebilir.
 * - Apple: varsayılan kapalı. Apple Developer Service ID + Firebase Apple
 *   sağlayıcısı kurulduktan sonra `VITE_AUTH_APPLE_ENABLED=true` yapılır.
 *
 * Apple'ı varsayılan açmıyoruz: sağlayıcı yapılandırılmadan buton göstermek
 * kullanıcıyı çalışmayan bir akışa sokar.
 */

export function readBoolFlag(value: unknown, fallback: boolean): boolean {
  if (value === undefined || value === null || value === '') return fallback;
  const normalized = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

export const authMethods = {
  google: true,
  emailPassword: readBoolFlag(import.meta.env.VITE_AUTH_EMAIL_PASSWORD, true),
  apple: readBoolFlag(import.meta.env.VITE_AUTH_APPLE_ENABLED, false),
} as const;

export type AuthMethod = keyof typeof authMethods;
