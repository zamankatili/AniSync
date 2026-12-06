import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, LogIn, Mail, Lock } from 'lucide-react';
import { useAppStore } from '../context/AppStore';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { authMethods } from '../lib/authMethods';
import { authErrorMessage, isAuthCancellation } from '../lib/authErrors';
import { useDialogA11y } from '../hooks/useDialogA11y';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 shrink-0">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.02c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.12A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.27 14.26A7.2 7.2 0 0 1 4.89 12c0-.79.14-1.56.38-2.26V6.62H1.26A12 12 0 0 0 0 12c0 1.94.46 3.77 1.26 5.38l4.01-3.12z" />
    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.26 6.62l4.01 3.12C6.22 6.86 8.87 4.75 12 4.75z" />
  </svg>
);

const AppleIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 shrink-0" fill="currentColor">
    <path d="M16.37 1.43c0 1.14-.46 2.23-1.21 3.03-.8.87-2.1 1.54-3.17 1.45-.13-1.1.4-2.25 1.15-3.02.83-.86 2.23-1.5 3.23-1.46zM20.5 17.2c-.55 1.27-.82 1.84-1.53 2.96-.99 1.56-2.39 3.5-4.12 3.52-1.54.02-1.94-1-4.03-.99-2.09.01-2.53 1.01-4.07.99-1.73-.02-3.05-1.77-4.04-3.33C-.08 17.57-.35 12.4 1.4 9.78c1.24-1.86 3.2-2.95 5.04-2.95 1.87 0 3.05 1.02 4.6 1.02 1.5 0 2.42-1.02 4.59-1.02 1.64 0 3.38.89 4.62 2.43-4.06 2.22-3.4 8.02 1.25 9.94z" />
  </svg>
);

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { t } = useAppTranslation();
  const {
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    currentUser,
  } = useAppStore();

  const [isLogin, setIsLogin] = useState(true);
  const [isResetMode, setIsResetMode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingMethod, setPendingMethod] = useState<'google' | 'apple' | 'email' | null>(null);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const isLoading = pendingMethod !== null;
  const emailEnabled = authMethods.emailPassword;
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: isOpen, onClose });

  useEffect(() => {
    if (!isOpen) {
      setError(null);
      setMessage(null);
      setPassword('');
      setPendingMethod(null);
    }
  }, [isOpen]);

  const handleGoogleLogin = async () => {
    if (isLoading) return;
    setError(null);
    setMessage(null);
    setPendingMethod('google');
    try {
      await loginWithGoogle();
      onClose();
    } catch (err) {
      if (!isAuthCancellation(err)) setError(authErrorMessage(err, t));
    } finally {
      setPendingMethod(null);
    }
  };

  const handleAppleLogin = async () => {
    if (isLoading) return;
    setError(null);
    setMessage(null);
    setPendingMethod('apple');
    try {
      await loginWithApple();
      onClose();
    } catch (err) {
      if (!isAuthCancellation(err)) setError(authErrorMessage(err, t));
    } finally {
      setPendingMethod(null);
    }
  };

  const handleEmailAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    setError(null);
    setMessage(null);

    if (isResetMode) {
      setPendingMethod('email');
      try {
        await resetPassword(email);
        setMessage(t('password_reset_sent'));
        window.setTimeout(() => setIsResetMode(false), 3000);
      } catch (err) {
        setError(authErrorMessage(err, t));
      } finally {
        setPendingMethod(null);
      }
      return;
    }

    if (!isLogin && !acceptedTerms) {
      setError(t('auth_consent_required'));
      return;
    }

    if (!isLogin && password.length < 6) {
      setError(t('password_min'));
      return;
    }

    setPendingMethod('email');
    try {
      if (isLogin) {
        await loginWithEmail(email, password);
      } else {
        await registerWithEmail(email, password);
      }
      onClose();
    } catch (err) {
      setError(authErrorMessage(err, t));
    } finally {
      setPendingMethod(null);
    }
  };

  const handleModeChange = (login: boolean) => {
    setIsLogin(login);
    setIsResetMode(false);
    setError(null);
    setMessage(null);
    setAcceptedTerms(false);
  };

  const handleResetModeToggle = () => {
    setIsResetMode((prev) => !prev);
    setError(null);
    setMessage(null);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <React.Fragment>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          >
            <motion.div
              ref={panelRef}
              tabIndex={-1}
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="auth-modal-title"
              className="bg-white border-4 border-black w-full max-w-md neo-shadow relative my-4 sm:my-8 max-h-[calc(100vh-2rem)] overflow-y-auto outline-none"
            >
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close_label')}
                className="absolute top-4 right-4 flex min-h-[44px] min-w-[44px] items-center justify-center text-black hover:text-rose-500 transition-colors z-10"
              >
                <X size={24} strokeWidth={3} />
              </button>

              <div className="p-6 sm:p-8 flex flex-col items-center">
                <div className="w-16 h-16 sm:w-20 sm:h-20 border-4 border-black bg-black flex items-center justify-center mb-5 neo-shadow-white shrink-0">
                  <LogIn size={36} strokeWidth={2.5} className="text-white" />
                </div>

                <h2
                  id="auth-modal-title"
                  className="text-2xl sm:text-3xl font-black text-black mb-2 uppercase tracking-tighter text-center"
                >
                  {currentUser ? t('already_signed_in') : t('join_anisync')}
                </h2>

                {currentUser ? (
                  <div className="w-full mt-4">
                    {(currentUser.displayName || currentUser.email) && (
                      <p className="text-center text-xs font-bold text-black/60 uppercase tracking-wider mb-5 break-all">
                        {currentUser.displayName || currentUser.email}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="w-full bg-black text-white hover:bg-rose-500 hover:text-white font-black py-4 border-4 border-black transition-colors uppercase tracking-widest neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0"
                    >
                      {t('close_label')}
                    </button>
                  </div>
                ) : (
                  <div className="w-full">
                    <p className="text-black/70 font-bold text-sm mb-5 uppercase tracking-wider leading-relaxed text-center">
                      {t('auth_subtitle')}
                    </p>

                    {error && (
                      <div
                        id="auth-modal-error"
                        role="alert"
                        className="w-full bg-rose-500 text-white font-black uppercase tracking-widest text-xs sm:text-sm p-3 mb-5 border-4 border-black neo-shadow-white text-center"
                      >
                        {error}
                      </div>
                    )}

                    {message && (
                      <div
                        id="auth-modal-message"
                        role="status"
                        className="w-full bg-black text-white font-black uppercase tracking-widest text-xs sm:text-sm p-3 mb-5 border-4 border-black neo-shadow-white text-center"
                      >
                        {message}
                      </div>
                    )}

                    <div className="w-full space-y-3">
                      <button
                        type="button"
                        onClick={handleGoogleLogin}
                        disabled={isLoading}
                        className="w-full min-h-[52px] flex items-center justify-center gap-3 bg-white text-black font-black py-3.5 px-4 border-4 border-black uppercase tracking-widest transition-all neo-shadow hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none"
                      >
                        <GoogleIcon />
                        <span>
                          {pendingMethod === 'google' ? t('please_wait') : t('auth_continue_google')}
                        </span>
                      </button>

                      {authMethods.apple && (
                        <button
                          type="button"
                          onClick={handleAppleLogin}
                          disabled={isLoading}
                          className="w-full min-h-[52px] flex items-center justify-center gap-3 bg-black text-white font-black py-3.5 px-4 border-4 border-black uppercase tracking-widest transition-all neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none"
                        >
                          <AppleIcon />
                          <span>
                            {pendingMethod === 'apple' ? t('please_wait') : t('auth_continue_apple')}
                          </span>
                        </button>
                      )}
                    </div>

                    <p className="text-[10px] text-black/55 font-bold uppercase tracking-widest text-center mt-3 leading-relaxed">
                      {t('auth_new_account_note')}
                    </p>

                    <p className="text-[10px] text-black/55 font-bold uppercase tracking-wide text-center mt-2 leading-relaxed">
                      {t('auth_social_consent')}{' '}
                      <a
                        href="/terms"
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-black hover:text-rose-600"
                      >
                        {t('terms')}
                      </a>{' '}
                      {t('and')}{' '}
                      <a
                        href="/privacy"
                        target="_blank"
                        rel="noreferrer"
                        className="underline text-black hover:text-rose-600"
                      >
                        {t('privacy')}
                      </a>
                    </p>

                    {emailEnabled ? (
                      <>
                        <div className="relative flex items-center py-2 my-5 w-full">
                          <div className="flex-grow border-t-4 border-black" />
                          <span className="flex-shrink-0 mx-4 text-black font-black uppercase tracking-widest text-sm">
                            {t('or')}
                          </span>
                          <div className="flex-grow border-t-4 border-black" />
                        </div>

                        <div className="flex w-full mb-4 border-4 border-black bg-black p-1 neo-shadow-white">
                          <button
                            type="button"
                            onClick={() => handleModeChange(true)}
                            aria-pressed={isLogin}
                            className={`flex-1 min-h-[44px] py-2 font-black uppercase tracking-widest text-sm transition-colors ${
                              isLogin ? 'bg-white text-black' : 'text-white hover:bg-white/20'
                            }`}
                          >
                            {t('login')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModeChange(false)}
                            aria-pressed={!isLogin}
                            className={`flex-1 min-h-[44px] py-2 font-black uppercase tracking-widest text-sm transition-colors ${
                              !isLogin ? 'bg-white text-black' : 'text-white hover:bg-white/20'
                            }`}
                          >
                            {t('signup')}
                          </button>
                        </div>

                        <form onSubmit={handleEmailAuth} className="space-y-4">
                          <div>
                            <label htmlFor="auth-email" className="block text-xs font-black text-black mb-2 uppercase tracking-widest">
                              {t('email_label')}
                            </label>
                            <div className="relative">
                              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-black">
                                <Mail size={18} strokeWidth={3} />
                              </div>
                              <input
                                id="auth-email"
                                type="email"
                                required
                                autoComplete="email"
                                inputMode="email"
                                aria-describedby={error ? 'auth-modal-error' : message ? 'auth-modal-message' : undefined}
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                className="w-full min-h-[44px] bg-white border-4 border-black pl-10 pr-3 py-3 text-black font-bold uppercase tracking-wide focus:outline-none focus:border-rose-500 transition-colors placeholder:text-black/30"
                                placeholder={t('auth_email_placeholder')}
                              />
                            </div>
                          </div>

                          {!isResetMode && (
                            <div>
                              <div className="flex justify-between mb-2 gap-2">
                                <label htmlFor="auth-password" className="block text-xs font-black text-black uppercase tracking-widest">
                                  {t('password_label')}
                                </label>
                                {isLogin && (
                                  <button
                                    type="button"
                                    onClick={handleResetModeToggle}
                                    className="text-xs font-black text-black/50 hover:text-black uppercase tracking-widest transition-colors"
                                  >
                                    {t('forgot_password')}
                                  </button>
                                )}
                              </div>
                              <div className="relative">
                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-black">
                                  <Lock size={18} strokeWidth={3} />
                                </div>
                                <input
                                  id="auth-password"
                                  type="password"
                                  required
                                  minLength={6}
                                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                                  aria-describedby={error ? 'auth-modal-error' : undefined}
                                  value={password}
                                  onChange={(event) => setPassword(event.target.value)}
                                  className="w-full min-h-[44px] bg-white border-4 border-black pl-10 pr-3 py-3 text-black font-bold uppercase tracking-wide focus:outline-none focus:border-rose-500 transition-colors placeholder:text-black/30"
                                  placeholder="********"
                                />
                              </div>
                              {!isLogin && password.length > 0 && (
                                <div className="mt-2 flex gap-1 h-2">
                                  <div className={`flex-1 ${password.length >= 6 ? 'bg-amber-400' : 'bg-black/10'}`} />
                                  <div
                                    className={`flex-1 ${
                                      password.length >= 8 && /[A-Z]/.test(password)
                                        ? 'bg-emerald-400'
                                        : 'bg-black/10'
                                    }`}
                                  />
                                  <div
                                    className={`flex-1 ${
                                      password.length >= 10 &&
                                      /[A-Z]/.test(password) &&
                                      /[0-9]/.test(password)
                                        ? 'bg-emerald-600'
                                        : 'bg-black/10'
                                    }`}
                                  />
                                </div>
                              )}
                              {!isLogin && (
                                <p className="text-[10px] text-black/50 mt-1 font-bold uppercase tracking-widest">
                                  {t('password_hint')}
                                </p>
                              )}
                            </div>
                          )}

                          {!isLogin && !isResetMode && (
                            <label htmlFor="auth-terms-consent" className="flex items-start gap-2 cursor-pointer select-none">
                              <input
                                id="auth-terms-consent"
                                type="checkbox"
                                checked={acceptedTerms}
                                onChange={(event) => setAcceptedTerms(event.target.checked)}
                                aria-describedby={error ? 'auth-modal-error' : undefined}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-black"
                              />
                              <span className="text-[10px] text-black/70 font-bold uppercase tracking-wide leading-relaxed">
                                {t('auth_consent_lead')}{' '}
                                <a
                                  href="/terms"
                                  target="_blank"
                                  rel="noreferrer"
                                  className="underline text-black hover:text-rose-600"
                                >
                                  {t('terms')}
                                </a>{' '}
                                {t('and')}{' '}
                                <a
                                  href="/privacy"
                                  target="_blank"
                                  rel="noreferrer"
                                  className="underline text-black hover:text-rose-600"
                                >
                                  {t('privacy')}
                                </a>{' '}
                                {t('auth_consent_age')}
                              </span>
                            </label>
                          )}

                          <button
                            type="submit"
                            disabled={isLoading}
                            className="w-full min-h-[52px] flex items-center justify-center gap-4 bg-black text-white font-black py-4 px-4 border-4 border-black uppercase tracking-widest hover:bg-rose-500 hover:text-white transition-all neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0 disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none"
                          >
                            {pendingMethod === 'email'
                              ? t('please_wait')
                              : isResetMode
                                ? t('reset_password')
                                : isLogin
                                  ? t('login')
                                  : t('signup')}
                          </button>
                        </form>

                        {isResetMode && (
                          <button
                            type="button"
                            onClick={handleResetModeToggle}
                            className="w-full text-center text-xs font-black text-black hover:text-rose-500 uppercase tracking-widest transition-colors mt-4"
                          >
                            {t('back_to_login')}
                          </button>
                        )}
                      </>
                    ) : (
                      <p className="mt-5 text-xs text-black/60 font-bold uppercase tracking-wider leading-relaxed text-center border-4 border-black/10 p-3">
                        {t('auth_email_unavailable')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        </React.Fragment>
      )}
    </AnimatePresence>
  );
};
