// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  loginWithGoogle: vi.fn(async () => {}),
  loginWithApple: vi.fn(async () => {}),
  loginWithEmail: vi.fn(async () => {}),
  registerWithEmail: vi.fn(async () => {}),
  resetPassword: vi.fn(async () => {}),
  currentUser: null as null | { displayName?: string | null; email?: string | null },
}));

vi.mock('../context/AppStore', () => ({
  useAppStore: () => mocks,
}));

vi.mock('../hooks/useAppTranslation', () => ({
  useAppTranslation: () => ({
    t: (key: string, opts?: { defaultValue?: string }) => opts?.defaultValue ?? key,
    currentLang: 'en',
  }),
}));

import { AuthModal } from './AuthModal';

describe('AuthModal smoke', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.currentUser = null;
  });

  afterEach(() => {
    cleanup();
    document.body.style.overflow = '';
  });

  it('kapalıyken hiçbir şey render etmez', () => {
    render(<AuthModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('açıkken diyalog, başlık ve Google butonunu gösterir; Apple varsayılan gizlidir', () => {
    render(<AuthModal isOpen onClose={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('join_anisync')).toBeTruthy();
    expect(screen.getByText('auth_continue_google')).toBeTruthy();
    expect(screen.queryByText('auth_continue_apple')).toBeNull();
  });

  it('Google butonu loginWithGoogle çağırır', () => {
    render(<AuthModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('auth_continue_google'));
    expect(mocks.loginWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('Esc kapanışı tetikler (useDialogA11y v2 sözleşmesi)', () => {
    const onClose = vi.fn();
    render(<AuthModal isOpen onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });

  it('oturum açıkken zaten giriş yapılmış durumunu gösterir', () => {
    mocks.currentUser = { displayName: 'Test User', email: 'test@example.com' };
    render(<AuthModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('already_signed_in')).toBeTruthy();
    expect(screen.getByText('Test User')).toBeTruthy();
    expect(screen.queryByText('auth_continue_google')).toBeNull();
  });
});
