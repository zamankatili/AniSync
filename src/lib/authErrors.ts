/**
 * Firebase Auth hatalarını kullanıcıya gösterilebilir, yerelleştirilmiş
 * mesajlara çevirir. Ham Firebase mesajları İngilizce ve teknik olduğu için
 * doğrudan UI'ya basılmaz.
 */

export type AuthErrorTranslator = (key: string) => string;

/** Firebase `auth/*` kodu → i18n anahtarı. */
const AUTH_ERROR_KEYS: Record<string, string> = {
  'auth/operation-not-allowed': 'auth_error_provider_disabled',
  'auth/popup-blocked': 'auth_error_popup_blocked',
  'auth/popup-closed-by-user': 'auth_error_cancelled',
  'auth/cancelled-popup-request': 'auth_error_cancelled',
  'auth/network-request-failed': 'auth_error_network',
  'auth/too-many-requests': 'auth_error_too_many_requests',
  'auth/invalid-credential': 'auth_error_invalid_credentials',
  'auth/invalid-login-credentials': 'auth_error_invalid_credentials',
  'auth/missing-password': 'auth_error_invalid_credentials',
  'auth/wrong-password': 'auth_error_invalid_credentials',
  'auth/user-not-found': 'auth_error_invalid_credentials',
  'auth/email-already-in-use': 'auth_error_email_in_use',
  'auth/weak-password': 'auth_error_weak_password',
  'auth/invalid-email': 'auth_error_invalid_email',
  'auth/missing-email': 'auth_error_missing_email',
  'auth/user-disabled': 'auth_error_user_disabled',
  'auth/requires-recent-login': 'auth_error_requires_recent_login',
  'auth/unauthorized-domain': 'auth_error_unauthorized_domain',
  'auth/account-exists-with-different-credential': 'auth_error_account_exists',
  'auth/operation-not-supported-in-this-environment': 'auth_error_operation_not_supported',
  'auth/invalid-api-key': 'auth_error_configuration',
  'auth/invalid-app-credential': 'auth_error_configuration',
  'auth/internal-error': 'auth_error_generic',
};

/** Firebase hata kodunu güvenli biçimde okur. */
export function authErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : '';
}

/**
 * Kullanıcı işlemi kendi kapattıysa hata göstermeyiz: bu bir arıza değil,
 * vazgeçmedir. `cancelled-popup-request` ise yeni bir istek eskisini iptal
 * ettiğinde oluşur; ikisi de sessizce yutulur.
 */
export function isAuthCancellation(error: unknown): boolean {
  const code = authErrorCode(error);
  return code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request';
}

/**
 * Bilinen Firebase hata kodunu çeviri anahtarına eşler; bilinmeyen kodlarda
 * genel bir mesaj döner. `t` çağıran bileşenden gelir (dil değişimine duyarlı).
 */
export function authErrorMessage(error: unknown, t: AuthErrorTranslator): string {
  const key = AUTH_ERROR_KEYS[authErrorCode(error)] ?? 'auth_error_generic';
  return t(key);
}

/** Test/telemetri için: bilinen bir kodun hangi anahtara gittiğini gösterir. */
export function authErrorKeyForCode(code: string): string {
  return AUTH_ERROR_KEYS[code] ?? 'auth_error_generic';
}
