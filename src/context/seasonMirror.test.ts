// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

/**
 * Faz 3 (K2) AppStore köprüsü — sezon milestone işleme, retention birleşimi,
 * ayna rozet türetmesi ve civId/seasonBadgeIds alanlarının dokümana
 * taşınması. Firebase modülleri sahteyle (AppStore.test.tsx deseni);
 * burada yalnız saf yardımcılar doğrulanır, senkron akışı retentionSync
 * testlerindeki desenle aynıdır.
 */
const mocks = vi.hoisted(() => ({
  auth: { currentUser: null as null | { uid: string } },
}));

vi.mock('../firebase', () => ({
  auth: mocks.auth,
  db: {},
  googleProvider: {},
  appleProvider: {},
  storage: {},
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(() => () => {}),
  signInWithPopup: vi.fn(async () => ({})),
  signInWithRedirect: vi.fn(async () => ({})),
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
  setDoc: vi.fn(async () => undefined),
  deleteDoc: vi.fn(async () => undefined),
  deleteField: vi.fn(() => ({})),
  onSnapshot: vi.fn(() => () => {}),
  query: vi.fn(() => ({})),
  orderBy: vi.fn(() => ({})),
  getDoc: vi.fn(async () => ({ exists: () => false, data: () => undefined })),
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
  appendSeasonBadgeId,
  completedSeasonIdFromRetention,
  completedSeasonIdsFromRetention,
  createDefaultRetentionDoc,
  mergeRetentionDocs,
  sanitizeSeasonBadgeIds,
  serializeRetentionDoc,
  toRetentionDoc,
  withSeasonMilestone,
  type RetentionProgressDoc,
} from './AppStore';

const docWithSeason = (seasonProgress?: RetentionProgressDoc['seasonProgress']): RetentionProgressDoc => ({
  v: 1,
  startedExpeditions: [],
  masteryUnlocked: [],
  ...(seasonProgress ? { seasonProgress } : {}),
});

describe('withSeasonMilestone — idempotent işleme', () => {
  it('yeni sezon + milestone tek kayda yazılır; tekrar aynı referans (yazım yok)', () => {
    const empty = createDefaultRetentionDoc();
    const started = withSeasonMilestone(empty, '2026-autumn', 'started');
    expect(started.seasonProgress).toEqual({ seasonId: '2026-autumn', milestones: ['started'] });

    expect(withSeasonMilestone(started, '2026-autumn', 'started')).toBe(started);
    expect(withSeasonMilestone(started, ' 2026-autumn ', ' started ')).toBe(started);

    const midway = withSeasonMilestone(started, '2026-autumn', 'midpoint');
    expect(midway.seasonProgress?.milestones).toEqual(['started', 'midpoint']);
    // Kayıt tamamlanma işaretini ve diğer alanları korur.
    const completed = docWithSeason({
      seasonId: '2026-autumn',
      milestones: ['started'],
      completedAt: '2026-11-30T00:00:00.000Z',
    });
    expect(withSeasonMilestone(completed, '2026-autumn', 'final').seasonProgress).toEqual({
      seasonId: '2026-autumn',
      milestones: ['started', 'final'],
      completedAt: '2026-11-30T00:00:00.000Z',
    });
  });

  it('farklı sezon tekil kaydı yeniler (eski milestone taşınmaz)', () => {
    const autumn = withSeasonMilestone(createDefaultRetentionDoc(), '2026-autumn', 'final');
    const winter = withSeasonMilestone(autumn, '2027-winter', 'started');
    expect(winter.seasonProgress).toEqual({ seasonId: '2027-winter', milestones: ['started'] });
  });

  it('biçim dışı sezon kimliği ve bilinmeyen milestone yoksayılır (aynı referans)', () => {
    const empty = createDefaultRetentionDoc();
    expect(withSeasonMilestone(empty, '2026-Q4', 'started')).toBe(empty);
    expect(withSeasonMilestone(empty, 'autumn-2026', 'started')).toBe(empty);
    expect(withSeasonMilestone(empty, '2026-autumn', 'maraton')).toBe(empty);
    expect(withSeasonMilestone(empty, '', 'started')).toBe(empty);
    expect(withSeasonMilestone(empty, '2026-autumn', '  ')).toBe(empty);
  });
});

describe('tamamlanma türetmesi — completedAt ya da tüm milestone’lar', () => {
  it('completedAt işaretli kayıt tamamlanmış sayılır', () => {
    const doc = docWithSeason({
      seasonId: '2026-autumn',
      milestones: ['started'],
      completedAt: '2026-11-30T00:00:00.000Z',
    });
    expect(completedSeasonIdFromRetention(doc)).toBe('2026-autumn');
    expect(completedSeasonIdsFromRetention(doc)).toEqual(['2026-autumn']);
  });

  it('bilinen milestone’ların tamamı kayıtlıysa completedAt olmadan da tamamlanmış sayılır', () => {
    const doc = docWithSeason({
      seasonId: '2026-summer',
      milestones: ['started', 'midpoint', 'final', 'community'],
    });
    expect(completedSeasonIdFromRetention(doc)).toBe('2026-summer');
  });

  it('eksik milestone + işaretsiz kayıt tamamlanmış DEĞİLdir; kayıtsız doküman boştur', () => {
    expect(
      completedSeasonIdFromRetention(
        docWithSeason({ seasonId: '2026-summer', milestones: ['started', 'midpoint', 'final'] }),
      ),
    ).toBeNull();
    expect(completedSeasonIdsFromRetention(createDefaultRetentionDoc())).toEqual([]);
    expect(completedSeasonIdsFromRetention(docWithSeason({ seasonId: 'bozuk', milestones: [] }))).toEqual([]);
  });
});

describe('mergeRetentionDocs — tekil sezon kaydı birleşimi', () => {
  it('aynı sezonda milestone kümeleri birleşir; ilk tamamlanma korunur', () => {
    const base = docWithSeason({
      seasonId: '2026-autumn',
      milestones: ['started'],
      completedAt: '2026-11-30T00:00:00.000Z',
    });
    const extra = docWithSeason({
      seasonId: '2026-autumn',
      milestones: ['midpoint', 'community'],
      completedAt: '2026-11-28T00:00:00.000Z',
    });
    expect(mergeRetentionDocs(base, extra).seasonProgress).toEqual({
      seasonId: '2026-autumn',
      milestones: ['started', 'midpoint', 'community'],
      completedAt: '2026-11-28T00:00:00.000Z',
    });
  });

  it('farklı sezonlarda kronolojik sonraki kayıt kazanır (sıra base/extra’dan bağımsız)', () => {
    const autumn = docWithSeason({ seasonId: '2026-autumn', milestones: ['final'] });
    const winter = docWithSeason({ seasonId: '2027-winter', milestones: ['started'] });
    expect(mergeRetentionDocs(autumn, winter).seasonProgress?.seasonId).toBe('2027-winter');
    expect(mergeRetentionDocs(winter, autumn).seasonProgress?.seasonId).toBe('2027-winter');
  });

  it('sezon kaydı yoksa eski davranış: alt küme base referansı, eşitlik aynen', () => {
    const base = { v: 1 as const, startedExpeditions: ['a'], masteryUnlocked: [] };
    expect(mergeRetentionDocs(base, { v: 1, startedExpeditions: [], masteryUnlocked: [] })).toBe(base);
    const withSeason = docWithSeason({ seasonId: '2026-spring', milestones: ['started'] });
    expect(mergeRetentionDocs(base, withSeason).seasonProgress?.seasonId).toBe('2026-spring');
  });
});

describe('toRetentionDoc / serializeRetentionDoc — alan korunumu', () => {
  it('geçerli sezon kaydı taşınır; alan yoksa eski v1 biçimi bire bir korunur', () => {
    expect(toRetentionDoc({ startedExpeditions: ['e'], masteryUnlocked: [] })).toEqual({
      v: 1,
      startedExpeditions: ['e'],
      masteryUnlocked: [],
    });
    expect(
      serializeRetentionDoc({ v: 1, masteryUnlocked: ['m'], startedExpeditions: ['e'] }),
    ).toBe('{"v":1,"startedExpeditions":["e"],"masteryUnlocked":["m"]}');

    const cleaned = toRetentionDoc({
      v: 1,
      startedExpeditions: [],
      masteryUnlocked: [],
      seasonProgress: {
        seasonId: '2026-winter',
        milestones: ['started', 'bilinmeyen', 'started'],
        completedAt: '2027-02-28T00:00:00.000Z',
      },
    });
    expect(cleaned.seasonProgress).toEqual({
      seasonId: '2026-winter',
      milestones: ['started'],
      completedAt: '2027-02-28T00:00:00.000Z',
    });
    expect(serializeRetentionDoc(cleaned)).toContain('"seasonProgress"');
  });

  it('bozuk sezon kaydı alanı düşürür, diğer alanlar kalır (alan bazlı)', () => {
    const cleaned = toRetentionDoc({
      startedExpeditions: ['e'],
      masteryUnlocked: [],
      seasonProgress: { seasonId: '2026-Q4', milestones: ['started'] },
    });
    expect(cleaned).toEqual({ v: 1, startedExpeditions: ['e'], masteryUnlocked: [] });
  });
});

describe('ayna rozet listesi — sanitize + son üç birikimi', () => {
  it('sanitize: metin dışı/boş/40’tan uzun elenir, yineleme son konumda tekilleşir, son 3 kalır', () => {
    expect(
      sanitizeSeasonBadgeIds([
        '2026-winter',
        42,
        '',
        ' 2026-spring ',
        '2026-winter',
        'x'.repeat(41),
        '2026-summer',
        '2026-autumn',
      ]),
    ).toEqual(['2026-winter', '2026-summer', '2026-autumn']);
    expect(sanitizeSeasonBadgeIds('2026-winter')).toEqual([]);
    expect(sanitizeSeasonBadgeIds(null)).toEqual([]);
  });

  it('appendSeasonBadgeId: ekler, var olanı sona taşır, üst sınırda eskileri düşürür', () => {
    expect(appendSeasonBadgeId([], '2026-winter')).toEqual(['2026-winter']);
    expect(appendSeasonBadgeId(['2026-winter'], '2026-spring')).toEqual(['2026-winter', '2026-spring']);
    expect(appendSeasonBadgeId(['2026-winter', '2026-spring'], '2026-winter')).toEqual([
      '2026-spring',
      '2026-winter',
    ]);
    expect(
      appendSeasonBadgeId(['2025-winter', '2025-spring', '2025-summer'], '2025-autumn'),
    ).toEqual(['2025-spring', '2025-summer', '2025-autumn']);
    expect(appendSeasonBadgeId(['2026-winter'], '  ')).toEqual(['2026-winter']);
    expect(appendSeasonBadgeId(['2026-winter'], 'x'.repeat(41))).toEqual(['2026-winter']);
  });
});
