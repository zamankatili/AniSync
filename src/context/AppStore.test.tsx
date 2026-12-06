// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

/**
 * AppStore çıkış temizliği (P0 namedLists) — firebase modülleri sahteyle,
 * auth durum geçişleri onAuthStateChanged callback'i üzerinden sürülür.
 * Beklenen sözleşme (AppStore.tsx auth callback'i):
 *  - İlk açılıştaki misafir `null`'ı (undefined → null) listeleri TEMİZLEMEZ.
 *  - Gerçek çıkış (uid vardı → null) namedLists'i state + localStorage'dan siler
 *    ve boş listeyi sizıntı olarak geri yazmaz.
 */
const mocks = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string; displayName?: string | null; email?: string | null; photoURL?: string | null } },
  authListener: null as null | ((user: unknown) => void),
  setDoc: vi.fn(async (...args: unknown[]) => {
    void args;
    return undefined;
  }),
  getDoc: vi.fn(async (...args: unknown[]) => {
    void args;
    return { exists: () => false, data: () => undefined };
  }),
}));

vi.mock('../firebase', () => ({
  auth: mocks.auth,
  db: {},
  googleProvider: {},
  appleProvider: {},
  storage: {},
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth: unknown, callback: (user: unknown) => void) => {
    mocks.authListener = callback;
    return () => {};
  },
  signInWithPopup: vi.fn(async () => ({})),
  signInWithRedirect: vi.fn(async () => undefined),
  signInWithCredential: vi.fn(async () => ({})),
  GoogleAuthProvider: class {
    static credential() {
      return {};
    }
  },
  OAuthProvider: class {
    credential() {
      return {};
    }
  },
  getRedirectResult: vi.fn(async () => null),
  signOut: vi.fn(async () => undefined),
  createUserWithEmailAndPassword: vi.fn(async () => ({})),
  signInWithEmailAndPassword: vi.fn(async () => ({})),
  sendPasswordResetEmail: vi.fn(async () => undefined),
  sendEmailVerification: vi.fn(async () => undefined),
  updateProfile: vi.fn(async () => undefined),
  getAdditionalUserInfo: () => ({ isNewUser: false }),
}));

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(() => ({})),
  doc: vi.fn(() => ({})),
  setDoc: (...args: unknown[]) => mocks.setDoc(...args),
  deleteDoc: vi.fn(async () => undefined),
  onSnapshot: vi.fn(() => () => {}),
  query: vi.fn(() => ({})),
  orderBy: vi.fn(() => ({})),
  getDoc: (...args: unknown[]) => mocks.getDoc(...args),
  writeBatch: vi.fn(() => ({ set: vi.fn(), commit: vi.fn(async () => undefined) })),
  addDoc: vi.fn(async () => ({})),
  serverTimestamp: vi.fn(() => new Date()),
  limit: vi.fn(() => ({})),
  startAfter: vi.fn(() => ({})),
  getDocs: vi.fn(async () => ({ docs: [], size: 0 })),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
}));

vi.mock('../hooks/useDailyPoll', () => ({
  useDailyPoll: () => null,
}));

vi.mock('../i18n', () => ({
  default: {
    t: (key: string) => key,
    language: 'en',
    on: vi.fn(),
    off: vi.fn(),
  },
}));

import { AppProvider, useAppStore } from './AppStore';
import type { UserNamedList } from '../types';

const SEEDED_LIST: UserNamedList = {
  id: 'seeded-list',
  name: 'Seeded List',
  description: '',
  emoji: '📁',
  color: '#f43f5e',
  animeIds: [],
  createdAt: '2026-01-01T00:00:00.000Z',
};

const Probe = () => {
  const { userNamedLists, currentUser } = useAppStore();
  return (
    <div>
      <span data-testid="uid">{currentUser?.uid ?? 'guest'}</span>
      <span data-testid="lists">{userNamedLists.map((list) => list.id).join(',')}</span>
    </div>
  );
};

const fireAuth = (user: unknown) => {
  act(() => {
    mocks.authListener?.(user);
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.authListener = null;
  mocks.auth.currentUser = null;
  localStorage.clear();
  localStorage.setItem('anisync_user_named_lists', JSON.stringify([SEEDED_LIST]));
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('AppStore namedLists çıkış temizliği', () => {
  it('ilk açılıştaki misafir null’ı (undefined → null) listeleri temizlemez', () => {
    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    expect(screen.getByTestId('lists').textContent).toContain('seeded-list');

    fireAuth(null);

    expect(screen.getByTestId('uid').textContent).toBe('guest');
    expect(screen.getByTestId('lists').textContent).toContain('seeded-list');
    expect(localStorage.getItem('anisync_user_named_lists')).toContain('seeded-list');
  });

  it('gerçek çıkışta (uid → null) namedLists state + localStorage’dan silinir ve geri yazılmaz', async () => {
    render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );

    const fakeUser = {
      uid: 'user-1',
      displayName: 'Ada',
      email: 'ada@example.com',
      photoURL: null,
    };
    mocks.auth.currentUser = fakeUser;
    fireAuth(fakeUser);
    expect(screen.getByTestId('uid').textContent).toBe('user-1');
    expect(screen.getByTestId('lists').textContent).toContain('seeded-list');

    mocks.auth.currentUser = null;
    fireAuth(null);

    expect(screen.getByTestId('uid').textContent).toBe('guest');
    expect(screen.getByTestId('lists').textContent).toBe('');
    expect(localStorage.getItem('anisync_user_named_lists')).toBeNull();

    // Hidratasyon/senkron mikro görevleri sonrası da dirilme olmamalı:
    // boş liste persist etkisiyle '[]' olarak geri yazılmaz.
    await act(async () => {
      await Promise.resolve();
    });
    expect(localStorage.getItem('anisync_user_named_lists')).toBeNull();
    expect(screen.getByTestId('lists').textContent).toBe('');
  });
});
