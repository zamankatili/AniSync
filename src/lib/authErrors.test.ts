import { describe, expect, it } from 'vitest';
import { authErrorCode, authErrorKeyForCode, authErrorMessage, isAuthCancellation } from './authErrors';

const translate = (key: string) => `T:${key}`;

describe('authErrors', () => {
  it('reads the Firebase error code safely', () => {
    expect(authErrorCode({ code: 'auth/popup-blocked' })).toBe('auth/popup-blocked');
    expect(authErrorCode(null)).toBe('');
    expect(authErrorCode('nope')).toBe('');
    expect(authErrorCode({ code: 42 })).toBe('');
  });

  it('maps known codes to localized messages', () => {
    expect(authErrorMessage({ code: 'auth/invalid-credential' }, translate)).toBe(
      'T:auth_error_invalid_credentials'
    );
    expect(authErrorMessage({ code: 'auth/invalid-login-credentials' }, translate)).toBe(
      'T:auth_error_invalid_credentials'
    );
    expect(authErrorMessage({ code: 'auth/missing-password' }, translate)).toBe(
      'T:auth_error_invalid_credentials'
    );
    expect(authErrorMessage({ code: 'auth/operation-not-allowed' }, translate)).toBe(
      'T:auth_error_provider_disabled'
    );
  });

  it('falls back to the generic message for unknown codes', () => {
    expect(authErrorKeyForCode('auth/some-new-code')).toBe('auth_error_generic');
    expect(authErrorMessage({ code: 'auth/some-new-code' }, translate)).toBe('T:auth_error_generic');
  });

  it('treats user cancellations as non-errors', () => {
    expect(isAuthCancellation({ code: 'auth/popup-closed-by-user' })).toBe(true);
    expect(isAuthCancellation({ code: 'auth/cancelled-popup-request' })).toBe(true);
    expect(isAuthCancellation({ code: 'auth/network-request-failed' })).toBe(false);
  });
});
