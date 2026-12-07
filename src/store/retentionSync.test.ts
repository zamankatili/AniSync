// @vitest-environment jsdom
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

/**
 * Retention senkron karar mantığı (AppStore) — firebase modülleri sahteyle,
 * auth geçişleri onAuthStateChanged callback'i üzerinden sürülür.
 * Kapsam: misafir lokal yolu, imzalı hydration + küme birleşimi, 700 ms
 * debounce yazımı, idempotency, hesap değişiminde sıfırlama ve çıkışta
 * hesap verisinin misafir kaydına SIZMAMASI (P0 namedLists deseni).
 * Sanitizer gerçek çekirdek modülden (`src/lib/retentionProgress`) gelir;
 * senkron kararları bu gerçek temizlikle birlikte doğrulanır.
 */
const mocks = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string; displayName?: string | null; email?: string | null; photoURL?: string | null } },
  authListener: null as null | ((user: unknown) => void),
  remoteByUid: {} as Record<string, Record<string, unknown>>,
  setDoc: vi.fn(async (..._args: unknown[]) => undefined),
  getDoc: vi.fn(async (...args: unknown[]) => {
    const ref = args[0] as { __segments?: string[] } | undefined;
    const path = (ref?.__segments ?? []).join('/');
    if (path.endsWith('/customData/retention')) {
      const remote = (mocks.remoteByUid as Record<string, Record<string, unknown>>)[path.split('/')[1]];
      return remote
        ? { exists: () => true, data: () => remote }
        : { exists: () => false, data: () => undefined };
    }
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
  doc: vi.fn((_db: unknown, ...segments: unknown[]) => ({
    __segments: segments.map((segment) => String(segment)),
  })),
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

import {
  AppProvider,
  RETENTION_GUEST_STORAGE_KEY,
  createDefaultRetentionDoc,
  mergeRetentionDocs,
  serializeRetentionDoc,
  toRetentionDoc,
  useAppStore,
  withExpeditionStarted,
  withMasteryUnlocked,
} from '../context/AppStore';

const GUEST_KEY = RETENTION_GUEST_STORAGE_KEY;

const Probe = () => {
  const { retention, markExpeditionStarted, recordMasteryUnlocked, currentUser } = useAppStore();
  return createElement(
    'div',
    null,
    createElement('span', { 'data-testid': 'uid' }, currentUser?.uid ?? 'guest'),
    createElement('span', { 'data-testid': 'started' }, retention.startedExpeditions.join(',')),
    createElement('span', { 'data-testid': 'mastery' }, retention.masteryUnlocked.join(',')),
    createElement('button', {
      'data-testid': 'mark-exp',
      onClick: () => markExpeditionStarted('exp-90s'),
    }),
    createElement('button', {
      'data-testid': 'mark-exp-other',
      onClick: () => markExpeditionStarted('exp-seinen'),
    }),
    createElement('button', {
      'data-testid': 'unlock',
      onClick: () => recordMasteryUnlocked('seinen:tier1'),
    }),
  );
};

const fakeUser = (uid: string) => ({
  uid,
  displayName: 'Ada',
  email: 'ada@example.com',
  photoURL: null,
});

const flush = async () => {
  await act(async () => {
    for (let i = 0; i < 8; i += 1) await Promise.resolve();
  });
};

const advance = async (ms: number) => {
  await act(async () => {
    vi.advanceTimersByTime(ms);
    await Promise.resolve();
  });
};

const fireAuth = (user: unknown) => {
  act(() => {
    mocks.authListener?.(user);
  });
};

const signIn = async (uid: string) => {
  const user = fakeUser(uid);
  mocks.auth.currentUser = user;
  fireAuth(user);
  await flush();
};

const refPath = (ref: unknown): string =>
  ((ref as { __segments?: string[] } | undefined)?.__segments ?? []).join('/');

const retentionWrites = () =>
  mocks.setDoc.mock.calls.filter((call) => refPath(call[0]).endsWith('/customData/retention'));

const lastRetentionPayload = () => {
  const writes = retentionWrites();
  const last = writes[writes.length - 1];
  return last?.[1] as { v: number; startedExpeditions: string[]; masteryUnlocked: string[] } | undefined;
};

const guestRecord = () => {
  const raw = localStorage.getItem(GUEST_KEY);
  return raw ? (JSON.parse(raw) as { startedExpeditions: string[]; masteryUnlocked: string[] }) : null;
};

const renderProvider = () =>
  render(createElement(AppProvider, null, createElement(Probe)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.authListener = null;
  mocks.auth.currentUser = null;
  mocks.remoteByUid = {};
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

describe('retention saf yardımcılar — senkron karar mantığı', () => {
  it('idempotent ekleme: aynı kayıt aynı referans (yazım yok), boş kimlik yoksayılır', () => {
    const empty = createDefaultRetentionDoc();
    const started = withExpeditionStarted(empty, 'exp-a');
    expect(started.startedExpeditions).toEqual(['exp-a']);
    expect(withExpeditionStarted(started, 'exp-a')).toBe(started);
    expect(withExpeditionStarted(started, '   ')).toBe(started);
    expect(withExpeditionStarted(started, '')).toBe(started);

    const unlocked = withMasteryUnlocked(started, 'seinen:tier1');
    expect(unlocked.masteryUnlocked).toEqual(['seinen:tier1']);
    expect(withMasteryUnlocked(unlocked, 'seinen:tier1')).toBe(unlocked);

    // Trim: boşluklu aynı kimlik tekrar sayılmaz.
    expect(withExpeditionStarted(started, ' exp-a ')).toBe(started);
  });

  it('küme birleşimi: sıra base önce; alt küme ise base referansı korunur', () => {
    const base = { v: 1 as const, startedExpeditions: ['a', 'b'], masteryUnlocked: ['m1'] };
    const extra = { v: 1 as const, startedExpeditions: ['b', 'c'], masteryUnlocked: ['m1', 'm2'] };
    expect(mergeRetentionDocs(base, extra)).toEqual({
      v: 1,
      startedExpeditions: ['a', 'b', 'c'],
      masteryUnlocked: ['m1', 'm2'],
    });
    expect(mergeRetentionDocs(base, { v: 1, startedExpeditions: ['a'], masteryUnlocked: [] })).toBe(base);
  });

  it('serileştirme sabit alan sırasında; alan bazlı fail-closed temizlik', () => {
    expect(serializeRetentionDoc({ v: 1, masteryUnlocked: ['m'], startedExpeditions: ['e'] })).toBe(
      '{"v":1,"startedExpeditions":["e"],"masteryUnlocked":["m"]}',
    );
    expect(toRetentionDoc(null)).toEqual(createDefaultRetentionDoc());
    expect(toRetentionDoc('bozuk')).toEqual(createDefaultRetentionDoc());
    expect(toRetentionDoc({ startedExpeditions: 'metin', masteryUnlocked: [42, ' branch-x ', null, 'branch-x', ''] })).toEqual({
      v: 1,
      startedExpeditions: [],
      masteryUnlocked: ['branch-x'],
    });
  });
});

describe('AppStore retention senkronu', () => {
  it('misafir yolu: kayıt yüklenir, değişiklikler yalnız misafir anahtarına yazılır', async () => {
    localStorage.setItem(
      GUEST_KEY,
      JSON.stringify({ v: 1, startedExpeditions: ['exp-guest'], masteryUnlocked: [] }),
    );
    renderProvider();
    fireAuth(null); // ilk açılış misafir null'ı temizlemez
    await flush();

    expect(screen.getByTestId('uid').textContent).toBe('guest');
    expect(screen.getByTestId('started').textContent).toBe('exp-guest');

    fireEvent.click(screen.getByTestId('mark-exp'));
    await flush();
    expect(screen.getByTestId('started').textContent).toBe('exp-guest,exp-90s');
    expect(guestRecord()?.startedExpeditions).toEqual(['exp-guest', 'exp-90s']);

    // İdempotent tekrar: durum ve misafir kaydı bire bir aynı kalır.
    const before = localStorage.getItem(GUEST_KEY);
    fireEvent.click(screen.getByTestId('mark-exp'));
    await flush();
    expect(localStorage.getItem(GUEST_KEY)).toBe(before);

    await advance(1000);
    expect(retentionWrites()).toHaveLength(0);
  });

  it('imzalı yol: uzak doküman sanitize edilir, misafir ilerlemesi birleşir ve debounce ile yazılır', async () => {
    localStorage.setItem(
      GUEST_KEY,
      JSON.stringify({ v: 1, startedExpeditions: ['exp-guest'], masteryUnlocked: [] }),
    );
    mocks.remoteByUid['user-1'] = {
      v: 1,
      startedExpeditions: ['exp-remote'],
      masteryUnlocked: ['m1'],
      junkField: true,
    };
    renderProvider();
    await signIn('user-1');

    expect(screen.getByTestId('started').textContent).toBe('exp-remote,exp-guest');
    expect(screen.getByTestId('mastery').textContent).toBe('m1');

    // Misafir ilerlemesi bir kez yukarı taşınır (debounce sonrası).
    await advance(700);
    const writesAfterLogin = retentionWrites().length;
    expect(writesAfterLogin).toBeGreaterThan(0);
    expect(lastRetentionPayload()).toEqual({
      v: 1,
      startedExpeditions: ['exp-remote', 'exp-guest'],
      masteryUnlocked: ['m1'],
    });

    // Yeni kilit debounce ile yazılır; tekrarı yazım üretmez.
    fireEvent.click(screen.getByTestId('unlock'));
    await advance(700);
    expect(lastRetentionPayload()?.masteryUnlocked).toEqual(['m1', 'seinen:tier1']);
    const writesAfterUnlock = retentionWrites().length;
    fireEvent.click(screen.getByTestId('unlock'));
    await advance(700);
    await flush();
    expect(retentionWrites()).toHaveLength(writesAfterUnlock);
  });

  it('bozuk uzak doküman: alan bazlı varsayılan, echo yazımı yok', async () => {
    mocks.remoteByUid['user-9'] = {
      v: 'bozuk',
      startedExpeditions: 'metin',
      masteryUnlocked: [42, ' branch-x ', null, 'branch-x', ''],
    };
    renderProvider();
    await signIn('user-9');

    expect(screen.getByTestId('started').textContent).toBe('');
    expect(screen.getByTestId('mastery').textContent).toBe('branch-x');

    await advance(1000);
    await flush();
    expect(retentionWrites()).toHaveLength(0);
  });

  it('çıkış sızıntısı yok: bekleyen yazım iptal, state misafir kaydına döner, misafir anahtarı hesap verisi almaz', async () => {
    localStorage.setItem(
      GUEST_KEY,
      JSON.stringify({ v: 1, startedExpeditions: ['exp-guest'], masteryUnlocked: [] }),
    );
    mocks.remoteByUid['user-1'] = {
      v: 1,
      startedExpeditions: ['exp-secret'],
      masteryUnlocked: ['secret-m'],
    };
    renderProvider();
    await signIn('user-1');
    await advance(700); // giriş birleşimi yazımı tamam
    const writesBeforeEdit = retentionWrites().length;
    expect(writesBeforeEdit).toBeGreaterThan(0);

    // Çıkış öncesi yeni değişiklik: debounce henüz ateşlenmedi.
    fireEvent.click(screen.getByTestId('mark-exp-other'));
    expect(screen.getByTestId('started').textContent).toContain('exp-seinen');

    mocks.auth.currentUser = null;
    fireAuth(null);
    await flush();

    expect(screen.getByTestId('uid').textContent).toBe('guest');
    expect(screen.getByTestId('started').textContent).toBe('exp-guest');
    expect(screen.getByTestId('mastery').textContent).toBe('');
    expect(guestRecord()?.startedExpeditions).toEqual(['exp-guest']);
    expect(guestRecord()?.masteryUnlocked).toEqual([]);

    // Bekleyen debounce iptal edildi: süre ilerlese de hesap yoluna yazım yok.
    await advance(1500);
    await flush();
    expect(retentionWrites()).toHaveLength(writesBeforeEdit);
    expect(guestRecord()?.startedExpeditions).toEqual(['exp-guest']);
  });

  it('hesaplar arası geçiş: A ilerlemesi B oturumuna karışmaz', async () => {
    mocks.remoteByUid['user-a'] = { v: 1, startedExpeditions: ['exp-a'], masteryUnlocked: [] };
    mocks.remoteByUid['user-b'] = { v: 1, startedExpeditions: ['exp-b'], masteryUnlocked: ['mb'] };
    renderProvider();
    await signIn('user-a');
    await advance(700);
    const writesToA = retentionWrites().filter((call) => refPath(call[0]).startsWith('users/user-a/')).length;

    await signIn('user-b');
    expect(screen.getByTestId('started').textContent).toBe('exp-b');
    expect(screen.getByTestId('mastery').textContent).toBe('mb');

    await advance(700);
    await flush();
    // B sonrası hiçbir yazım A yoluna gitmez; A sayısı sabit kalır.
    const aWritesAfter = retentionWrites().filter((call) => refPath(call[0]).startsWith('users/user-a/')).length;
    expect(aWritesAfter).toBe(writesToA);
    expect(screen.getByTestId('started').textContent).toBe('exp-b');
  });
});
