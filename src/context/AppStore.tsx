import React, { createContext, useContext, useState, useEffect, useRef, useCallback, useMemo, ReactNode } from 'react';
import { Capacitor } from '@capacitor/core';
import { WatchlistItem, WatchStatus, Anime, ForumPost, UserProfile, UserNamedList } from '../types';
import { auth, googleProvider, appleProvider, db } from '../firebase';
import { useDailyPoll } from '../hooks/useDailyPoll';
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, signInWithCredential, GoogleAuthProvider, OAuthProvider, getRedirectResult, signOut, User, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, updateProfile, getAdditionalUserInfo, type AuthProvider } from 'firebase/auth';
import { collection, doc, setDoc, deleteDoc, deleteField, onSnapshot, query, orderBy, getDoc, writeBatch, addDoc, serverTimestamp, limit, startAfter, getDocs, type QueryDocumentSnapshot } from 'firebase/firestore';
import { resolveAvatar } from '../lib/avatar';
import { trackConversionOnce } from '../lib/analytics';
import { useXpStore } from '../store/useXpStore';
import { useQuizStore } from '../store/useQuizStore';
import { BADGES, awardUnlockedBadgeRewards, badgeUnlockLedgerKey, evaluateBadges } from '../data/badgeData';
import { getLocalDayKey } from '../lib/dayKey';
import { sanitizeRetentionProgress, emptyRetentionProgress, type RetentionProgressDoc, type SeasonProgress } from '../lib/retentionProgress';
import { deriveMastery } from '../lib/mastery';
import { deriveCivilization } from '../lib/civilization';
import { SEASON_MILESTONE_KEYS } from '../data/seasons';

export type { RetentionProgressDoc };
import { useToastStore } from '../store/useToastStore';
import { authErrorMessage, isAuthCancellation } from '../lib/authErrors';
import { getDailyDateKey } from '../lib/dailyDate';
import i18n from '../i18n';

/**
 * Feed sayfa boyutu. Önceden `forumPosts` limitsiz dinleniyordu: her istemci
 * tüm koleksiyonu ilk yüklemede okuyor ve her değişimde yeniden okuyordu.
 * Artık yalnız son 25 canlı; daha eskisi "daha fazla" ile sayfalanır.
 */
const FORUM_PAGE_SIZE = 25;


interface AppState {
  watchlist: WatchlistItem[];
  addToWatchlist: (anime: Anime, status: WatchStatus) => void;
  updateWatchlistItem: (mal_id: number, updates: Partial<WatchlistItem>) => void;
  incrementEpisode: (mal_id: number) => Promise<{ completed: boolean; newEp: number; title: string }>;
  decrementEpisode: (mal_id: number) => Promise<void>;
  setEpisodeCount: (mal_id: number, count: number) => Promise<void>;
  importWatchlistItems: (items: WatchlistItem[]) => Promise<number>;
  removeFromWatchlist: (mal_id: number) => void;
  userNamedLists: UserNamedList[];
  createUserNamedList: (data: { name: string; description?: string; emoji?: string; color?: string; animeIds?: number[] }) => string;
  updateUserNamedList: (listId: string, updates: Partial<UserNamedList>) => void;
  deleteUserNamedList: (listId: string) => void;
  toggleAnimeInNamedList: (listId: string, mal_id: number) => void;
  /** Kalıcılık ilerlemesi: başlatılan seferler + açılan ustalık kademeleri. İmzalıda `customData/retention`, misafirde yalnız bu cihaz. */
  retention: RetentionProgressDoc;
  /** Seferi başlatılmış işaretler (idempotent; aynı kayıt tekrar yazılmaz). */
  markExpeditionStarted: (campaignId: string) => void;
  /** Ustalık kilidini kaydeder (idempotent; aynı kayıt tekrar yazılmaz). */
  recordMasteryUnlocked: (branchKey: string) => void;
  /** Sezon milestone'unu kaydeder (idempotent; aynı kayıt tekrar yazılmaz). */
  recordSeasonMilestone: (seasonId: string, milestoneId: string) => void;
  forumPosts: ForumPost[];
  /** Canlı pencere son `FORUM_PAGE_SIZE` gönderiyi tutar; daha eskisi istek üzerine gelir. */
  forumHasMore: boolean;
  forumMoreLoading: boolean;
  loadMoreForumPosts: () => Promise<void>;
  addForumPost: (post: Omit<ForumPost, 'id' | 'createdAt' | 'author'>) => void;
  deletePost: (postId: string) => void;
  toggleLike: (postId: string) => void;
  addComment: (postId: string, content: string) => void;
  userProfile: UserProfile;
  updateUserProfile: (updates: Partial<UserProfile>) => void;
  /** Öne çıkan rozet kimliği (yoksa null); seçim `usersPublic.featuredBadgeId` aynasına yazılır. */
  featuredBadgeId: string | null;
  /** Öne çıkan rozeti seçer/kaldırır; yerel kayda ve public aynaya (deleteField ile) işler. */
  setFeaturedBadgeId: (badgeId: string | null) => void;
  currentUser: User | null;
  authLoading: boolean;
  loginWithGoogle: () => Promise<'popup' | 'redirect'>;
  loginWithApple: () => Promise<'popup' | 'redirect'>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  activePoll: any;
}


const DEFAULT_USER_NAMED_LISTS: UserNamedList[] = [
  {
    id: 'favorites',
    name: 'Favorites',
    nameKey: 'default_list_favorites_name',
    description: 'En çok sevdiğim, tekrar tekrar izleyebileceğim başyapıtlar.',
    descriptionKey: 'default_list_favorites_desc',
    emoji: '⭐',
    color: '#eab308',
    animeIds: [],
    createdAt: new Date().toISOString(),
    isDefault: true
  },
  {
    id: 'want_to_watch',
    name: 'Want to Watch',
    nameKey: 'default_list_want_name',
    description: 'Önümüzdeki günlerde mutlaka başlamak istediğim seriler.',
    descriptionKey: 'default_list_want_desc',
    emoji: '🎯',
    color: '#06b6d4',
    animeIds: [],
    createdAt: new Date().toISOString(),
    isDefault: true
  },
  {
    id: 'seasonal',
    name: 'Seasonal',
    nameKey: 'default_list_seasonal_name',
    description: 'Bu sezon haftalık takip ettiğim güncel seriler.',
    descriptionKey: 'default_list_seasonal_desc',
    emoji: '🍂',
    color: '#f43f5e',
    animeIds: [],
    createdAt: new Date().toISOString(),
    isDefault: true
  }
];

const DEFAULT_GUEST_PROFILE: UserProfile = {
  name: 'Hikikomori',
  handle: 'otaku_master',
  avatarSeed: 'Me',
  joinYear: new Date().getFullYear(),
};

// ── Kalıcılık (retention) senkron çekirdeği ─────────────────────────────
// Şema çekirdek katmandadır: `src/lib/retentionProgress.ts`
// `{ v: 1, startedExpeditions: string[], masteryUnlocked: string[] }` +
// `sanitizeRetentionProgress` (+ `emptyRetentionProgress`). Bu bölüm yalnız
// AppStore senkron karar mantığını taşır: idempotent ekleme, misafir↔uzak
// küme birleşimi, alan bazlı fail-closed temizlik (bozuk uzak alan
// varsayılana düşer, diğerleri kalır).
/** Misafir ilerlemesinin yalnız-bu-cihaz anahtarı (aynı şema). */
export const RETENTION_GUEST_STORAGE_KEY = 'anisync_retention_guest_v1';

/** Çekirdeğin boş v1 dokümanı (taze dizi kopyalarıyla). */
export const createDefaultRetentionDoc = emptyRetentionProgress;

/** Çekirdek sanitizer'dan geçirir; yok/bozuksa alan bazlı varsayılana düşer. */
export const toRetentionDoc = (raw: unknown): RetentionProgressDoc => {
  const cleaned = sanitizeRetentionProgress(raw);
  return {
    v: 1,
    startedExpeditions: [...cleaned.startedExpeditions],
    masteryUnlocked: [...cleaned.masteryUnlocked],
    // Faz 3: tekil sezon kaydı çekirdek sanitizer'dan geçmiş hâliyle korunur
    // (dizi kopyası — çağıranın nesnesiyle referans paylaşılmaz).
    ...(cleaned.seasonProgress
      ? {
          seasonProgress: {
            seasonId: cleaned.seasonProgress.seasonId,
            milestones: [...cleaned.seasonProgress.milestones],
            ...(cleaned.seasonProgress.completedAt
              ? { completedAt: cleaned.seasonProgress.completedAt }
              : {}),
          },
        }
      : {}),
  };
};

/** Sabit alan sırasıyla serileştirir (son-senkron karşılaştırması için). */
export const serializeRetentionDoc = (doc: RetentionProgressDoc): string => {
  const season = doc.seasonProgress;
  return JSON.stringify({
    v: 1,
    startedExpeditions: doc.startedExpeditions,
    masteryUnlocked: doc.masteryUnlocked,
    ...(season
      ? {
          seasonProgress: {
            seasonId: season.seasonId,
            milestones: season.milestones,
            ...(season.completedAt ? { completedAt: season.completedAt } : {}),
          },
        }
      : {}),
  });
};

/** Kimliği ekler; boş/tekrar ise null (değişiklik yok → yazım yok). */
const addRetentionId = (ids: string[], rawId: string): string[] | null => {
  const id = typeof rawId === 'string' ? rawId.trim() : '';
  if (!id || ids.includes(id)) return null;
  return [...ids, id];
};

/** Sefer başlangıcını ekler; kayıt zaten varsa aynı referansı döner (idempotent). */
export const withExpeditionStarted = (doc: RetentionProgressDoc, campaignId: string): RetentionProgressDoc => {
  const next = addRetentionId(doc.startedExpeditions, campaignId);
  // Yayılım (spread) sezon kaydını ve ilerideki alanları korur.
  return next ? { ...doc, startedExpeditions: next } : doc;
};

/** Ustalık kilidini ekler; kayıt zaten varsa aynı referansı döner (idempotent). */
export const withMasteryUnlocked = (doc: RetentionProgressDoc, branchKey: string): RetentionProgressDoc => {
  const next = addRetentionId(doc.masteryUnlocked, branchKey);
  return next ? { ...doc, masteryUnlocked: next } : doc;
};

// ── Sezon ilerlemesi (Faz 3 köprüsü) ─────────────────────────────────────
// Çekirdek şema tekil kayıttır: `seasonProgress: { seasonId, milestones,
// completedAt? }` (src/lib/retentionProgress.ts). Bu bölüm yalnız AppStore
// kararlarını taşır: milestone işleme, iki cihaz kaydının tekilde birleşimi
// ve herkese açık aynanın sezon rozetleri türetmesi (Kapı K2).

/** Çekirdek sanitizer ile aynı sezon kimliği biçimi (`YYYY-<season>`). */
const SEASON_ID_PATTERN = /^\d{4}-(winter|spring|summer|autumn)$/;
const SEASON_MILESTONE_KEY_SET: ReadonlySet<string> = new Set(SEASON_MILESTONE_KEYS);

/** Milestone anahtarlarının tamamı (tamamlanma türetmesi için). */
const ALL_SEASON_MILESTONE_KEYS: readonly string[] = SEASON_MILESTONE_KEYS;

/** Bozuk olabilecek sezon kaydını güvenli biçime indirir; geçersizse null. */
const normalizeSeasonProgressEntry = (value: unknown): SeasonProgress | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const entry = value as { seasonId?: unknown; milestones?: unknown; completedAt?: unknown };
  if (typeof entry.seasonId !== 'string') return null;
  const seasonId = entry.seasonId.trim();
  if (!SEASON_ID_PATTERN.test(seasonId)) return null;
  const milestones: string[] = [];
  if (Array.isArray(entry.milestones)) {
    for (const milestone of entry.milestones) {
      if (typeof milestone !== 'string') continue;
      const clean = milestone.trim();
      if (!SEASON_MILESTONE_KEY_SET.has(clean) || milestones.includes(clean)) continue;
      milestones.push(clean);
    }
  }
  const completedAt =
    typeof entry.completedAt === 'string' && entry.completedAt.trim()
      ? entry.completedAt.trim()
      : undefined;
  return {
    seasonId,
    milestones,
    ...(completedAt ? { completedAt } : {}),
  };
};

/**
 * Sezon milestone'unu işler (idempotent). Aynı sezon + kayıtlı milestone'da
 * aynı referans döner (yazım yok). Farklı sezon kimliği tekil kaydı yeniler:
 * önceki sezonun rozeti retention'da değil, ayna birikiminde yaşar — kayıt
 * anında tamamlanmış önceki sezon `completedSeasonIdFromRetention` ile
 * aynaya çoktan işlenmiştir (tamamlanma etkisi kayıt değişiminde koşar).
 * Biçim dışı sezon kimliği / bilinmeyen milestone anahtarı yoksayılır.
 */
export const withSeasonMilestone = (
  doc: RetentionProgressDoc,
  seasonId: string,
  milestoneId: string,
): RetentionProgressDoc => {
  const cleanSeasonId = typeof seasonId === 'string' ? seasonId.trim() : '';
  const cleanMilestone = typeof milestoneId === 'string' ? milestoneId.trim() : '';
  if (!SEASON_ID_PATTERN.test(cleanSeasonId) || !SEASON_MILESTONE_KEY_SET.has(cleanMilestone)) {
    return doc;
  }
  const current = normalizeSeasonProgressEntry(doc.seasonProgress);
  if (current && current.seasonId === cleanSeasonId) {
    if (current.milestones.includes(cleanMilestone)) return doc;
    return {
      ...doc,
      seasonProgress: {
        ...current,
        milestones: [...current.milestones, cleanMilestone],
      },
    };
  }
  return {
    ...doc,
    seasonProgress: { seasonId: cleanSeasonId, milestones: [cleanMilestone] },
  };
};

/** Sezon kimliğini kronolojik sıraya çevirir (yıl × 4 + mevsim indeksi). */
const seasonOrderValue = (seasonId: string): number | null => {
  const match = /^(\d{4})-(winter|spring|summer|autumn)$/.exec(seasonId);
  if (!match) return null;
  const seasonIndex = { winter: 0, spring: 1, summer: 2, autumn: 3 }[match[2] as 'winter' | 'spring' | 'summer' | 'autumn'];
  return Number(match[1]) * 4 + seasonIndex;
};

/**
 * İki tekil sezon kaydını birleştirir: aynı sezonda milestone kümeleri
 * birleşir ve tamamlanma zamanı korunur (iki tarafta da varsa ilk kayıt);
 * farklı sezonlarda kronolojik olarak sonraki kayıt kazanır (eskinin
 * milestone'ları yeni sezona taşınmaz — rozeti ayna birikiminde durur).
 */
const mergeSeasonProgressEntries = (
  base: SeasonProgress | undefined,
  extra: SeasonProgress | undefined,
): SeasonProgress | undefined => {
  const a = normalizeSeasonProgressEntry(base);
  const b = normalizeSeasonProgressEntry(extra);
  if (!a) return b ?? undefined;
  if (!b) return a;
  if (a.seasonId === b.seasonId) {
    const milestones = [...a.milestones];
    for (const milestone of b.milestones) {
      if (!milestones.includes(milestone)) milestones.push(milestone);
    }
    const completedAt =
      a.completedAt && b.completedAt
        ? a.completedAt < b.completedAt
          ? a.completedAt
          : b.completedAt
        : a.completedAt ?? b.completedAt;
    return {
      seasonId: a.seasonId,
      milestones,
      ...(completedAt ? { completedAt } : {}),
    };
  }
  const orderA = seasonOrderValue(a.seasonId) ?? -1;
  const orderB = seasonOrderValue(b.seasonId) ?? -1;
  return orderB > orderA ? b : a;
};

/**
 * Retention'daki sezon tamamlanmış mı? Tamamlanma kanıtı: `completedAt`
 * işaretliyse o, değilse bilinen milestone anahtarlarının TAMAMI kayıtlıysa
 * türetilmiş tamamlama. İkisi de yoksa null (sezon sürüyor / kayıt yok).
 */
export const completedSeasonIdFromRetention = (doc: RetentionProgressDoc): string | null => {
  const entry = normalizeSeasonProgressEntry(doc.seasonProgress);
  if (!entry) return null;
  if (entry.completedAt) return entry.seasonId;
  const done = new Set(entry.milestones);
  return ALL_SEASON_MILESTONE_KEYS.every((key) => done.has(key)) ? entry.seasonId : null;
};

/** Tamamlanmış sezon kimlikleri (tekil kayıt nedeniyle en fazla bir). */
export const completedSeasonIdsFromRetention = (doc: RetentionProgressDoc): string[] => {
  const completedId = completedSeasonIdFromRetention(doc);
  return completedId ? [completedId] : [];
};

/** Ayna sezon rozeti üst sınırı (firestore.rules `seasonBadgeIds` ≤3). */
export const MAX_SEASON_BADGE_IDS = 3;

/**
 * Ayna değerini temizler: yalnız kısa metin kimlikler, yinelemeler son
 * konumda tekilleşir, sonuç son üçle sınırlanır (kural sınırı ≤40/kimlik
 * ve ≤3 eleman istemci tarafında da böyle zorlanır).
 */
export const sanitizeSeasonBadgeIds = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const clean = raw.trim();
    if (!clean || clean.length > 40) continue;
    const existing = out.indexOf(clean);
    if (existing >= 0) out.splice(existing, 1);
    out.push(clean);
  }
  return out.slice(-MAX_SEASON_BADGE_IDS);
};

/** Birikimli listeye sezon ekler (son konuma taşır, son üçle sınırlar). */
export const appendSeasonBadgeId = (current: readonly string[], seasonId: string): string[] => {
  const clean = typeof seasonId === 'string' ? seasonId.trim() : '';
  if (!clean || clean.length > 40) return sanitizeSeasonBadgeIds(current);
  return sanitizeSeasonBadgeIds([...current, clean]);
};

/** İki dokümanın küme birleşimi (sıra: base önce, sonra extra'nın yenileri). */
export const mergeRetentionDocs = (
  base: RetentionProgressDoc,
  extra: RetentionProgressDoc,
): RetentionProgressDoc => {
  const union = (a: string[], b: string[]) => {
    const merged = [...a];
    b.forEach((id) => {
      if (!merged.includes(id)) merged.push(id);
    });
    return merged;
  };
  const startedExpeditions = union(base.startedExpeditions, extra.startedExpeditions);
  const masteryUnlocked = union(base.masteryUnlocked, extra.masteryUnlocked);
  const seasonProgress = mergeSeasonProgressEntries(base.seasonProgress, extra.seasonProgress);
  const seasonBase = normalizeSeasonProgressEntry(base.seasonProgress);
  const seasonUnchanged =
    JSON.stringify(seasonProgress ?? null) === JSON.stringify(seasonBase);
  if (
    startedExpeditions.length === base.startedExpeditions.length
    && masteryUnlocked.length === base.masteryUnlocked.length
    && seasonUnchanged
  ) {
    return base;
  }
  const merged: RetentionProgressDoc = { v: 1, startedExpeditions, masteryUnlocked };
  if (seasonProgress) merged.seasonProgress = seasonProgress;
  return merged;
};

/** Misafir kaydını okur (sanitizer'lı); yok/bozuksa varsayılanla başlar. */
const loadGuestRetentionDoc = (): RetentionProgressDoc => {
  try {
    const raw = localStorage.getItem(RETENTION_GUEST_STORAGE_KEY);
    if (!raw) return createDefaultRetentionDoc();
    return toRetentionDoc(JSON.parse(raw));
  } catch {
    return createDefaultRetentionDoc();
  }
};

type AuthContextValue = Pick<AppState, 'currentUser' | 'authLoading' | 'loginWithGoogle' | 'loginWithApple' | 'loginWithEmail' | 'registerWithEmail' | 'resetPassword' | 'logout'>;
type WatchlistContextValue = Pick<AppState, 'watchlist' | 'addToWatchlist' | 'updateWatchlistItem' | 'incrementEpisode' | 'decrementEpisode' | 'setEpisodeCount' | 'importWatchlistItems' | 'removeFromWatchlist'>;
type NamedListsContextValue = Pick<AppState, 'userNamedLists' | 'createUserNamedList' | 'updateUserNamedList' | 'deleteUserNamedList' | 'toggleAnimeInNamedList'>;
type RetentionContextValue = Pick<AppState, 'retention' | 'markExpeditionStarted' | 'recordMasteryUnlocked' | 'recordSeasonMilestone'>;
type ForumContextValue = Pick<AppState, 'forumPosts' | 'forumHasMore' | 'forumMoreLoading' | 'loadMoreForumPosts' | 'addForumPost' | 'deletePost' | 'toggleLike' | 'addComment'>;
type ProfileContextValue = Pick<AppState, 'userProfile' | 'updateUserProfile' | 'featuredBadgeId' | 'setFeaturedBadgeId'>;
type PollContextValue = Pick<AppState, 'activePoll'>;

/**
 * Domain-split contexts (P1-1 / P-04). React Context has no selector: with a
 * single 32-field value, any state change re-renders every consumer. Each
 * domain now publishes its own memoized value, so consumers only re-render
 * when a domain they actually read changes. `useAppStore()` below remains as
 * a compatibility shim subscribing to all domains (old behavior preserved).
 */
const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const WatchlistContext = createContext<WatchlistContextValue | undefined>(undefined);
const NamedListsContext = createContext<NamedListsContextValue | undefined>(undefined);
const RetentionContext = createContext<RetentionContextValue | undefined>(undefined);
const ForumContext = createContext<ForumContextValue | undefined>(undefined);
const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);
const PollContext = createContext<PollContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const award = useXpStore((state) => state.award);
  const addToast = useToastStore((state) => state.addToast);

  // Kullanıcıya XP kazandığını göster (sayaç yok — her aksiyon günlük tavanlı).
  const toastXp = useCallback((amount: number) => {
    if (amount > 0) addToast(i18n.t('xp_award_toast', { xp: amount }), 'success');
  }, [addToast]);

  const [watchlist, setWatchlist] = useState<WatchlistItem[]>(() => {
    const saved = localStorage.getItem('anisync_watchlist');
    return saved ? JSON.parse(saved) : [];
  });

  const [userNamedLists, setUserNamedLists] = useState<UserNamedList[]>(() => {
    try {
      const saved = localStorage.getItem('anisync_user_named_lists');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return DEFAULT_USER_NAMED_LISTS;
  });
  
  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    try {
      const saved = localStorage.getItem('anisync_profile');
      if (saved) return JSON.parse(saved) as UserProfile;
    } catch {
      // bozuk kayıt → misafir profili
    }
    return { ...DEFAULT_GUEST_PROFILE };
  });

  // Öne çıkan rozet: yerel kayıt anahtarı mevcut profil UI'sıyla aynıdır
  // (`user_featured_badge`); bilinmeyen kimlik yok sayılır.
  const [featuredBadgeId, setFeaturedBadgeIdState] = useState<string | null>(() => {
    try {
      const stored = localStorage.getItem('user_featured_badge');
      return stored && BADGES.some((b) => b.id === stored) ? stored : null;
    } catch {
      return null;
    }
  });

  const [forumPosts, setForumPosts] = useState<ForumPost[]>([]);
  const [forumHasMore, setForumHasMore] = useState(false);
  const [forumMoreLoading, setForumMoreLoading] = useState(false);
  /** Son canlı snapshot sayfasının son belgesi — `startAfter` imleci. */
  const forumLastDocRef = useRef<QueryDocumentSnapshot | null>(null);
  /** Canlı penceredeki kimlikler; eski sayfaları merge ederken ayırt etmek için. */
  const forumLiveIdsRef = useRef<Set<string>>(new Set());
  /** Hesap değişiminde cihazdaki zevk profilini bir önceki kişiden taşımamak için. */
  const previousUidRef = useRef<string | null | undefined>(undefined);
  /** Named-list senkron ref'leri; auth callback'indeki çıkış temizliği de kullanır. */
  const namedListsRef = useRef<UserNamedList[]>(userNamedLists);
  const namedListsLastSyncedRef = useRef<string>('');
  const namedListsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Retention senkronu: namedLists deseni (700 ms debounce, kullanıcı
  // değişiminde timer iptal + state sıfırla, hata warn-only). Açılışta
  // durum misafir kaydından başlar; imzalı oturum hydration'da uzak
  // dokümanla birleşir. Misafir anahtarına yalnız misafir oturumunda yazılır.
  const [retention, setRetentionState] = useState<RetentionProgressDoc>(() => loadGuestRetentionDoc());
  const retentionRef = useRef<RetentionProgressDoc>(retention);
  const retentionLastSyncedRef = useRef<string>('');
  const retentionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Halka açık profil aynası (`usersPublic/{uid}`) senkronu: namedLists deseni
  // (700 ms debounce + değişmeyeni tekrar yazma). Yalnız açık olması
  // amaçlanan alanlar aynalanır; e-posta önekinden türetilen handle ASLA
  // aynaya (veya özel `users` dokümanına) yazılmaz (G-01).
  const publicProfileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const publicProfilePendingRef = useRef<Record<string, unknown> | null>(null);
  const publicProfileLastSyncedRef = useRef<string>('');
  // Faz 3 (K2) ayna izleri: bu oturumda aynaya son yazılan civId ve birikimli
  // sezon rozetleri (hesap değişiminde aşağıda sıfırlanır).
  const civMirrorLastRef = useRef<string | null>(null);
  const seasonBadgeMirrorRef = useRef<string[]>([]);

  /**
   * Sahibin kendi public aynasına alanları debounce ile yazar. Yazım
   * hatası ana akışı kırmaz (konsola düşer); asıl profil yazımı ayrıca
   * doğrulanır. Eski/yazılamayan hesapta ayna bayat kalır — okuyucular
   * eksik aynada alanı uydurmaz.
   */
  const schedulePublicProfileSync = useCallback((fields: Record<string, unknown>) => {
    const user = auth.currentUser;
    if (!user || Object.keys(fields).length === 0) return;
    const uid = user.uid;
    publicProfilePendingRef.current = { ...(publicProfilePendingRef.current ?? {}), ...fields };
    if (publicProfileTimerRef.current) clearTimeout(publicProfileTimerRef.current);
    publicProfileTimerRef.current = setTimeout(() => {
      publicProfileTimerRef.current = null;
      const payload = publicProfilePendingRef.current;
      publicProfilePendingRef.current = null;
      if (!payload) return;
      const serialized = JSON.stringify(payload);
      if (serialized === publicProfileLastSyncedRef.current) return;
      setDoc(doc(db, `usersPublic/${uid}`), payload, { merge: true })
        .then(() => {
          publicProfileLastSyncedRef.current = serialized;
        })
        .catch((err) => console.warn('Public profile mirror sync failed:', err));
    }, 700);
  }, []);

  /**
   * Öne çıkan rozet seçimi: yerel kayda yazar ve (oturum varsa) public
   * aynaya `featuredBadgeId` olarak işler; kaldırma alanı siler.
   */
  const setFeaturedBadgeId = useCallback((badgeId: string | null) => {
    const validId = badgeId && BADGES.some((b) => b.id === badgeId) ? badgeId : null;
    setFeaturedBadgeIdState(validId);
    try {
      if (validId) localStorage.setItem('user_featured_badge', validId);
      else localStorage.removeItem('user_featured_badge');
    } catch {
      /* depolama yoksa seçim oturumluk kalır */
    }
    if (!auth.currentUser) return;
    schedulePublicProfileSync(
      validId ? { featuredBadgeId: validId } : { featuredBadgeId: deleteField() },
    );
  }, [schedulePublicProfileSync]);

  // Rozet ödülü (Kalıcılık Faz 1): açık rozetlerin tanımlı XP'si ana deftere
  // bir kez yazılır (idempotent defter anahtarı). Sessizdir (liste ekleme gibi).
  const quizArcadeHighScore = useQuizStore((state) => state.arcadeHighScore);
  const quizDailyStreak = useQuizStore((state) => state.dailyStreak);
  const creditXp = useXpStore((state) => state.creditXp);
  useEffect(() => {
    const progress = evaluateBadges(watchlist, {
      played: quizArcadeHighScore > 0 || quizDailyStreak > 0,
      highScore: quizArcadeHighScore,
    });
    awardUnlockedBadgeRewards(progress, (badge) => creditXp({
      key: badgeUnlockLedgerKey(badge.id),
      amount: badge.karmaReward,
      day: getLocalDayKey(),
      action: 'quiz_finish',
    }).awarded);
  }, [watchlist, quizArcadeHighScore, quizDailyStreak, creditXp]);

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  
  // Daily Poll (src/hooks/useDailyPoll.ts — koleksiyonu dinler, rotasyona göre seçer)
  const activePoll = useDailyPoll();

  // Öne çıkan rozet aynası köprüsü: mevcut profil UI'ı seçimi yalnız
  // localStorage'a yazıyor; oturum açılınca/güncellenince değer public
  // aynaya taşınır. API üzerinden seçimler zaten anında aynalanır
  // (aynı yük debounce ile tek yazıma iner).
  useEffect(() => {
    if (!currentUser) return;
    if (featuredBadgeId) {
      schedulePublicProfileSync({ featuredBadgeId });
    }
  }, [currentUser?.uid, featuredBadgeId, schedulePublicProfileSync]);

  // Sekmeler arası seçim değişimini de aynaya taşı.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'user_featured_badge') return;
      const validId = event.newValue && BADGES.some((b) => b.id === event.newValue)
        ? event.newValue
        : null;
      setFeaturedBadgeIdState(validId);
      if (!auth.currentUser) return;
      schedulePublicProfileSync(
        validId ? { featuredBadgeId: validId } : { featuredBadgeId: deleteField() },
      );
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [schedulePublicProfileSync]);

  // ── Faz 3 (K2) aynası: uygarlık kimliği + sezon rozetleri ─────────────
  // civId saf türetmeden gelir (`src/lib/civilization.ts`): arketip DNA
  // kaydından, baskın kol watchlist'ten (ustalık türetmesiyle aynı seçim),
  // tempo DNA kaydından. Kanıt yoksa civId null'dur ve aynaya HİÇBİR ŞEY
  // yazılmaz (eski aynası olmayan hesapta kendi başına alan uydurulmaz;
  // kimlik ancak DNA kaydı olan oturumda, bu etkiyle aynaya taşınır).
  // DNA kaydı anket bitiminde localStorage'a yazılır ve aynı akış
  // `userProfile`'ı da değiştirir; bu yüzden memo bağımlılıkları arasında
  // userProfile vardır (anket sonrası yeniden türetilir).
  const derivedCivId = useMemo(() => {
    if (!uid) return null;
    let archetype: unknown;
    let pacing: unknown;
    try {
      const raw = localStorage.getItem('anisync_user_taste_dna');
      if (raw) {
        const parsed = JSON.parse(raw) as { archetype?: unknown; preferredPacing?: unknown } | null;
        archetype = parsed?.archetype;
        pacing = parsed?.preferredPacing;
      }
    } catch {
      // Bozuk DNA kaydı kimliksizdir (uydurma yok).
    }
    let dominantBranchKey: string | null = null;
    try {
      let best: { branchKey: string; tier: number; completedCount: number; ratedCount: number } | null = null;
      for (const branch of deriveMastery(watchlist)) {
        if (branch.tier <= 0 && branch.completedCount <= 0) continue;
        if (
          !best ||
          branch.tier > best.tier ||
          (branch.tier === best.tier && branch.completedCount > best.completedCount) ||
          (branch.tier === best.tier &&
            branch.completedCount === best.completedCount &&
            branch.ratedCount > best.ratedCount)
        ) {
          best = branch;
        }
      }
      dominantBranchKey = best?.branchKey ?? null;
    } catch {
      dominantBranchKey = null;
    }
    return deriveCivilization({ archetype, dominantBranchKey, pacing })?.civId ?? null;
    // userProfile burada değişken olarak okunmaz: bilinçli bağımlılık —
    // DNA anketi bitişi profili de günceller ve localStorage'daki yeni
    // kaydı bu yeniden hesaplamayla okunur (yukarıdaki açıklama).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, watchlist, userProfile]);

  // Hesap değişiminde ayna izleri sıfırlanır: önceki hesabın civId/rozetleri
  // yeni hesaba taşınmaz (yeni hesap kanıtı kendinde türetilirse yazılır).
  useEffect(() => {
    civMirrorLastRef.current = null;
    seasonBadgeMirrorRef.current = [];
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser || !derivedCivId) return;
    if (civMirrorLastRef.current === derivedCivId) return;
    civMirrorLastRef.current = derivedCivId;
    schedulePublicProfileSync({ civId: derivedCivId });
  }, [currentUser, derivedCivId, schedulePublicProfileSync]);

  // Sezon rozetleri birikimi aynanın kendisinden tohumlanır (cihazlar arası
  // son-üç korunur); retention'daki tamamlanmış sezon listede yoksa eklenir.
  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) return;
    let alive = true;
    getDoc(doc(db, `usersPublic/${uid}`))
      .then((snap) => {
        if (!alive || !snap.exists()) return;
        const seeded = sanitizeSeasonBadgeIds(
          (snap.data() as { seasonBadgeIds?: unknown }).seasonBadgeIds,
        );
        const completedId = completedSeasonIdFromRetention(retentionRef.current);
        const merged = completedId ? appendSeasonBadgeId(seeded, completedId) : seeded;
        seasonBadgeMirrorRef.current = merged;
        if (
          completedId &&
          JSON.stringify(merged) !== JSON.stringify(seeded) &&
          auth.currentUser?.uid === uid
        ) {
          schedulePublicProfileSync({ seasonBadgeIds: merged });
        }
      })
      .catch(() => {
        // Ayna okunamazsa birikim oturumluk başlar; alan uydurulmaz.
      });
    return () => {
      alive = false;
    };
  }, [currentUser?.uid, schedulePublicProfileSync]);

  // Sezon tamamlanınca (completedAt işareti ya da tüm milestone'lar) kimlik
  // birikimli listeye eklenir ve ayna güncellenir; değişmediyse yazım yok.
  useEffect(() => {
    if (!currentUser) return;
    const completedId = completedSeasonIdFromRetention(retention);
    if (!completedId) return;
    const next = appendSeasonBadgeId(seasonBadgeMirrorRef.current, completedId);
    if (JSON.stringify(next) === JSON.stringify(seasonBadgeMirrorRef.current)) return;
    seasonBadgeMirrorRef.current = next;
    schedulePublicProfileSync({ seasonBadgeIds: next });
  }, [currentUser, retention, schedulePublicProfileSync]);

  // Firestore Sync Effect for Forum Posts — yalnız son FORUM_PAGE_SIZE canlı.
  useEffect(() => {
    const q = query(
      collection(db, 'forumPosts'),
      orderBy('createdAt', 'desc'),
      limit(FORUM_PAGE_SIZE),
    );
    let alive = true;
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!alive) return;
      const live = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as ForumPost;
        return {
          ...data,
          isLikedByMe: auth.currentUser ? (data.likedBy || []).includes(auth.currentUser.uid) : false,
        };
      });
      const liveIds = new Set(live.map((post) => post.id));
      const previousLiveIds = forumLiveIdsRef.current;
      setForumPosts((prev) => {
        // Daha önce "daha fazla" ile yüklenmiş eski sayfalar korunur. Canlı
        // pencereden düşen/silinen kayıtlar (önceki pencerede olup yeni
        // snapshot'ta olmayanlar) listeden çıkar.
        const older = prev.filter(
          (post) => !previousLiveIds.has(post.id) && !liveIds.has(post.id),
        );
        return [...live, ...older];
      });
      forumLiveIdsRef.current = liveIds;
      forumLastDocRef.current = snapshot.docs[snapshot.docs.length - 1] ?? null;
      setForumHasMore(snapshot.size === FORUM_PAGE_SIZE);
    }, (error) => {
      console.warn("Forum posts listener permission or network error (using cached posts):", error);
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [auth.currentUser]);

  /**
   * Bir sonraki eski sayfayı getirir. Canlı dinleyici kapanmaz; sonuçlar
   * mevcut listenin sonuna eklenir. Silinen eski gönderi bir sonraki tam
   * yenilemeye kadar görünmeye devam edebilir (kabul edilen sınır).
   */
  const loadMoreForumPosts = useCallback(async (): Promise<void> => {
    const cursor = forumLastDocRef.current;
    if (!cursor || forumMoreLoading || !forumHasMore) return;
    setForumMoreLoading(true);
    try {
      const pageQuery = query(
        collection(db, 'forumPosts'),
        orderBy('createdAt', 'desc'),
        startAfter(cursor),
        limit(FORUM_PAGE_SIZE),
      );
      const snapshot = await getDocs(pageQuery);
      const older = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() as ForumPost;
        return {
          ...data,
          isLikedByMe: auth.currentUser ? (data.likedBy || []).includes(auth.currentUser.uid) : false,
        };
      });
      setForumPosts((prev) => {
        const seen = new Set(prev.map((post) => post.id));
        return [...prev, ...older.filter((post) => !seen.has(post.id))];
      });
      forumLastDocRef.current = snapshot.docs[snapshot.docs.length - 1] ?? cursor;
      setForumHasMore(snapshot.size === FORUM_PAGE_SIZE);
    } catch (error) {
      console.warn('Forum posts pagination failed:', error);
    } finally {
      setForumMoreLoading(false);
    }
  }, [forumHasMore, forumMoreLoading]);

  // Firestore Sync Effect for Watchlist & Auth
  // Not: watchlist listener'ı auth callback'inin İÇİNDE kurulmaz; aksi halde
  // dönen unsubscribe Firebase tarafından yok sayılır ve her token yenilemesinde
  // listener sızar. Listener ayrı effect'te uid'e bağlıdır.
  useEffect(() => {
    let settled = false;
    // IndexedDB kilidi / yarım redirect sekmesi callback'i geciktirebilir;
    // sonsuz skeleton yerine zaman aşımında girişsiz duruma düş.
    const loadingTimeout = window.setTimeout(() => {
      if (!settled) {
        console.warn('[auth] auth durumu zaman aşımına uğradı; girişsiz devam ediliyor.');
        setAuthLoading(false);
      }
    }, 8000);
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      settled = true;
      window.clearTimeout(loadingTimeout);
      const nextUid = user?.uid ?? null;
      // `undefined` yalnızca ilk callback'i gösterir; ilk açılışta yerel profil
      // korunur, gerçek hesap geçişlerinde ise önceki kişinin verisi silinir.
      const accountChanged = previousUidRef.current !== undefined && previousUidRef.current !== nextUid;
      // Gerçek çıkış: önceki uid vardı, şimdi null. İlk açılıştaki misafir
      // null'ı (undefined → null) buna girmez; misafir listeleri korunur.
      const signedOut = previousUidRef.current != null && nextUid === null;

      if (accountChanged) {
        try {
          localStorage.removeItem('anisync_user_taste_dna');
          // Önceki hesabın öne çıkan rozeti yeni hesaba aynalanmasın.
          localStorage.removeItem('user_featured_badge');
        } catch {
          // localStorage kapalıysa yoksay
        }
        setFeaturedBadgeIdState(null);
        // Retention: önceki imzalı hesabın durumu yeni oturuma sızmaz;
        // bekleyen debounce iptal edilir, senkron izi sıfırlanır. Gerçek
        // çıkışta durum bu cihazdaki misafir kaydına döner (hesap verisi
        // misafir anahtarına asla yazılmaz); hesaplar arası geçişte sıfırdan
        // başlar. Misafir→giriş geçişinde dokunulmaz (hydration birleştirir).
        if (previousUidRef.current != null) {
          if (retentionTimerRef.current) {
            clearTimeout(retentionTimerRef.current);
            retentionTimerRef.current = null;
          }
          retentionLastSyncedRef.current = '';
          const freshRetention = signedOut ? loadGuestRetentionDoc() : createDefaultRetentionDoc();
          retentionRef.current = freshRetention;
          setRetentionState(freshRetention);
        }
      }
      previousUidRef.current = nextUid;

      setCurrentUser(user);
      setUid(nextUid);
      setAuthLoading(false);
      if (user) {
        setUserProfile(prev => {
          const base = accountChanged
            ? { ...DEFAULT_GUEST_PROFILE, joinYear: new Date().getFullYear() }
            : prev;
          return {
            ...base,
            name: user.displayName || base.name,
            handle: user.email?.split('@')[0] || base.handle,
          };
        });
      } else {
        // Çıkış: kişisel veriyi state'ten ve cihazdan temizle (paylaşılan cihaz).
        setWatchlist([]);
        setUserProfile({ ...DEFAULT_GUEST_PROFILE, joinYear: new Date().getFullYear() });
        setForumPosts([]);
        forumLiveIdsRef.current = new Set();
        forumLastDocRef.current = null;
        setForumHasMore(false);
        try {
          localStorage.removeItem('anisync_profile');
        } catch {
          // localStorage kapalıysa yoksay
        }
        if (signedOut) {
          // Named lists: önceki hesabın listeleri paylaşılan cihazda kalmasın.
          // Bekleyen senkronu iptal et, izi sıfırla; sonraki giriş listeleri
          // Firestore hydration'ından geri yükler (aşağıdaki etki).
          if (namedListsTimerRef.current) {
            clearTimeout(namedListsTimerRef.current);
            namedListsTimerRef.current = null;
          }
          namedListsLastSyncedRef.current = '';
          namedListsRef.current = [];
          setUserNamedLists([]);
          try {
            localStorage.removeItem('anisync_user_named_lists');
          } catch {
            // localStorage kapalıysa yoksay
          }
        }
      }
    }, (err) => {
      settled = true;
      window.clearTimeout(loadingTimeout);
      console.warn('[auth] auth durumu dinlenemedi:', err);
      setAuthLoading(false);
    });
    return () => {
      window.clearTimeout(loadingTimeout);
      unsubscribeAuth();
    };
  }, []);

  useEffect(() => {
    if (!uid) return;
    const user = auth.currentUser;
    if (!user) return;
    let alive = true;

    // Profil dokümanını bir kez senkronla (rol/ban alanlarına dokunmaz).
    // G-01: handle e-posta önekinden türetilip Firestore'a YAZILMAZ —
    // önceden her girişte özel dokümana (ve herkese açık okumayla dünyaya)
    // yazılıyordu ve kullanıcının seçtiği handle'ı eziyordu. Handle artık
    // yalnız profil formunda kullanıcının kaydettiği değerle yazılır.
    const publicName = user.displayName || 'Hikikomori';
    const publicPhotoURL = user.photoURL || null;
    setDoc(doc(db, `users/${uid}`), {
      name: publicName,
      photoURL: publicPhotoURL,
    }, { merge: true }).catch((err) => console.warn('Profile sync failed:', err));
    // Halka açık aynaya da yalnız ad + fotoğraf gider (handle/bio/türler
    // profilde kaydedildiğinde ayrıca aynalanır — updateUserProfile).
    schedulePublicProfileSync({ name: publicName, photoURL: publicPhotoURL });

    // Rol/ban (istemci yazamaz) ve zevk profili alanlarını canlı dinle.
    // Zevk alanları eksikse yerel değeri koru; kullanıcı yeni girişte
    // onboarding'de seçtiği türleri yeniden kaybetmesin.
    const unsubUserDoc = onSnapshot(doc(db, `users/${uid}`), (snap) => {
      if (!alive || !snap.exists()) return;
      const data = snap.data() as {
        role?: unknown;
        banUntil?: unknown;
        banReason?: unknown;
        favoriteGenres?: unknown;
        bio?: unknown;
      };
      const role =
        data.role === 'admin' || data.role === 'moderator' || data.role === 'user'
          ? data.role
          : undefined;
      const favoriteGenres = Array.isArray(data.favoriteGenres)
        ? data.favoriteGenres.filter((genre): genre is string => typeof genre === 'string')
        : undefined;
      const bio = typeof data.bio === 'string' ? data.bio : undefined;

      setUserProfile(prev => ({
        ...prev,
        role,
        banUntil: typeof data.banUntil === 'number' ? data.banUntil : 0,
        banReason: typeof data.banReason === 'string' ? data.banReason : '',
        ...(favoriteGenres !== undefined ? { favoriteGenres } : {}),
        ...(bio !== undefined ? { bio } : {}),
      }));
    }, (err) => {
      console.warn('User doc listener error:', err);
    });

    // Yerel (misafir) watchlist'i hesaba taşı — yalnızca bir kez.
    (async () => {
      try {
        const localWatchlistString = localStorage.getItem('anisync_watchlist');
        if (!localWatchlistString) return;
        const localWatchlist = JSON.parse(localWatchlistString) as WatchlistItem[];
        if (!Array.isArray(localWatchlist) || localWatchlist.length === 0) return;
        const batch = writeBatch(db);
        localWatchlist.forEach(item => {
          const docRef = doc(db, `users/${uid}/watchlist`, item.anime.mal_id.toString());
          batch.set(docRef, item, { merge: true });
        });
        await batch.commit();
        if (!alive) return;
        localStorage.removeItem('anisync_watchlist');
      } catch (e) {
        console.warn('Local watchlist sync failed:', e);
      }
    })();

    // Hesabın watchlist'ini dinle (P-13): ilk snapshot'ta tam liste kurulur,
    // sonraki snapshot'larda yalnız `docChanges()` uygulanır; ekleme tarihi
    // parse'ı her değişimde değil, değişen doküman için yapılır.
    const wq = collection(db, `users/${uid}/watchlist`);
    const watchlistEntries = new Map<string, { item: WatchlistItem; ts: number }>();
    let watchlistPrimed = false;
    const emitWatchlist = () => {
      const wlist = Array.from(watchlistEntries.values())
        .sort((a, b) => b.ts - a.ts)
        .map((entry) => entry.item);
      setWatchlist(wlist);
    };
    const toEntry = (docSnap: { id: string; data: () => unknown }): { item: WatchlistItem; ts: number } => {
      const item = docSnap.data() as WatchlistItem;
      const ts = new Date(item.addedAt).getTime();
      return { item, ts: Number.isNaN(ts) ? 0 : ts };
    };
    const unsubWatchlist = onSnapshot(wq, (snapshot) => {
      if (!watchlistPrimed) {
        watchlistEntries.clear();
        snapshot.forEach((docSnap) => {
          watchlistEntries.set(docSnap.id, toEntry(docSnap));
        });
        watchlistPrimed = true;
      } else {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'removed') {
            watchlistEntries.delete(change.doc.id);
          } else {
            watchlistEntries.set(change.doc.id, toEntry(change.doc));
          }
        });
      }
      emitWatchlist();
    }, (err) => {
      console.warn('Watchlist listener permission or network error:', err);
    });

    return () => {
      alive = false;
      unsubUserDoc();
      unsubWatchlist();
    };
  }, [uid]);

  const markOnboardingPending = useCallback(() => {
    try {
      localStorage.setItem('anisync_onboarding_pending', '1');
    } catch {
      // localStorage kapalıysa onboarding atlanır, akış bozulmaz
    }
  }, []);

  /**
   * Native (Capacitor) akışı: WebView popup/redirect çalışmaz; native Google/
   * Apple arayüzünden token alıp JS SDK ile oturumu açarız
   * (`skipNativeAuth: true`, bkz. capacitor.config.ts).
   */
  const signInNative = useCallback(async (surface: 'google' | 'apple'): Promise<'popup'> => {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
    let pluginResult: Awaited<ReturnType<typeof FirebaseAuthentication.signInWithGoogle>>;
    try {
      pluginResult =
        surface === 'google'
          ? await FirebaseAuthentication.signInWithGoogle()
          : await FirebaseAuthentication.signInWithApple();
    } catch (err) {
      const text = `${(err as { code?: string })?.code ?? ''} ${(err as { message?: string })?.message ?? String(err)}`;
      if (/cancel/i.test(text)) {
        throw { code: 'auth/popup-closed-by-user', message: 'Native sign-in cancelled' };
      }
      throw err;
    }
    const idToken = pluginResult.credential?.idToken;
    if (!idToken) {
      throw { code: 'auth/internal-error', message: 'Native sign-in returned no credential' };
    }
    const credential =
      surface === 'google'
        ? GoogleAuthProvider.credential(idToken, pluginResult.credential?.accessToken ?? null)
        : new OAuthProvider('apple.com').credential({
            idToken,
            rawNonce: pluginResult.credential?.nonce,
          });
    const userCredential = await signInWithCredential(auth, credential);
    if (getAdditionalUserInfo(userCredential)?.isNewUser) {
      markOnboardingPending();
      trackConversionOnce('signup', 'signup', { surface });
    }
    return 'popup';
  }, [markOnboardingPending]);

  /**
   * Google ve Apple aynı popup → yönlendirme yedekleme akışını kullanır.
   * Popup engellenirse (mobil tarayıcı, katı gizlilik ayarı, gömülü WebView)
   * tam sayfa yönlendirmesine düşeriz. Kullanıcı popup'ı kendisi kapattıysa
   * yönlendirme başlatmayız — bu bir hata değil, vazgeçmedir.
   */
  const signInWithOAuth = useCallback(async (provider: AuthProvider, surface: 'google' | 'apple'): Promise<'popup' | 'redirect'> => {
    if (Capacitor.isNativePlatform()) {
      return signInNative(surface);
    }
    try {
      const credential = await signInWithPopup(auth, provider);
      if (getAdditionalUserInfo(credential)?.isNewUser) {
        markOnboardingPending();
        trackConversionOnce('signup', 'signup', { surface });
      }
      return 'popup';
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      const redirectable = new Set([
        'auth/popup-blocked',
        'auth/operation-not-supported-in-this-environment',
        'auth/web-storage-unsupported',
        'auth/internal-error',
      ]);
      if (redirectable.has(code)) {
        try {
          await signInWithRedirect(auth, provider);
          return 'redirect';
        } catch (redirectError) {
          console.error(`${surface} redirect login failed:`, redirectError);
          throw redirectError;
        }
      }
      console.error(`${surface} login failed:`, error);
      throw error;
    }
  }, [markOnboardingPending, signInNative]);

  const loginWithGoogle = useCallback(() => signInWithOAuth(googleProvider, 'google'), [signInWithOAuth]);
  const loginWithApple = useCallback(() => signInWithOAuth(appleProvider, 'apple'), [signInWithOAuth]);

  // Yönlendirme akışından dönüşte Firebase sonucu burada tamamlanır.
  // Popup kullanılabilen tarayıcılarda credential null olur; sessiz geçilir.
  useEffect(() => {
    let alive = true;
    getRedirectResult(auth)
      .then((credential) => {
        if (!alive || !credential) return;
        if (getAdditionalUserInfo(credential)?.isNewUser) {
          markOnboardingPending();
          const surface = credential.providerId === 'apple.com' ? 'apple_redirect' : 'google_redirect';
          trackConversionOnce('signup', 'signup', { surface });
        }
      })
      .catch((error) => {
        console.warn('OAuth redirect result could not be completed:', error);
        if (alive && !isAuthCancellation(error)) {
          addToast(authErrorMessage(error, (key) => i18n.t(key)), 'error');
        }
      });
    return () => {
      alive = false;
    };
    // addToast/markOnboardingPending kimlikleri sabittir; etki yalnız açılışta koşar.
  }, [addToast, markOnboardingPending]);

  const loginWithEmail = useCallback(async (email: string, pass: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, pass);
    } catch (error) {
      console.error("Email login failed:", error);
      throw error;
    }
  }, []);

  const registerWithEmail = useCallback(async (email: string, pass: string) => {
    try {
      const credential = await createUserWithEmailAndPassword(auth, email, pass);
      // Kayıt sonrası doğrulama maili gönderilir; mail gönderilemezse kayıt
      // geri alınmaz, sadece uyarılır (kurallar şimdilik email_verified zorlamıyor).
      try {
        await sendEmailVerification(credential.user);
      } catch (mailErr) {
        console.warn('Doğrulama e-postası gönderilemedi:', mailErr);
      }
      if (getAdditionalUserInfo(credential)?.isNewUser) {
        markOnboardingPending();
        trackConversionOnce('signup', 'signup', { surface: 'email' });
      }
    } catch (error) {
      console.error("Email register failed:", error);
      throw error;
    }
  }, [markOnboardingPending]);

  const resetPassword = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (error) {
      console.error("Password reset failed:", error);
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }, []);

  // P-13: girişli kullanıcıda kalıcı kaynak Firestore'dur; tam listeyi her
  // değişimde localStorage'a serialize etmeyi bırak. Misafirde yazım 300 ms
  // debounce edilir (hızlı bölüm +/− tıklamaları tek yazıma iner).
  useEffect(() => {
    if (currentUser) return;
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem('anisync_watchlist', JSON.stringify(watchlist));
      } catch {
        // localStorage kapalıysa yoksay
      }
    }, 300);
    return () => window.clearTimeout(id);
  }, [watchlist, currentUser]);

  useEffect(() => {
    if (currentUser) return;
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem('anisync_profile', JSON.stringify(userProfile));
      } catch {
        // localStorage kapalıysa yoksay
      }
    }, 300);
    return () => window.clearTimeout(id);
  }, [userProfile, currentUser]);

  // ── Named lists: çoklu cihaz senkronu ────────────────────────────────
  // Eski davranış: her state değişiminde dokümanın tamamı yazılıyordu
  // (yarışta veri kaybı) ve girişte uzak veri hiç okunmuyordu (push-only).
  // Yeni davranış: girişte uzak listeler bir kez okunur + id bazında birleşir;
  // yazımlar 700 ms debounce edilir ve değişmeyen içerik tekrar yazılmaz.
  // namedListsRef / namedListsLastSyncedRef / namedListsTimerRef yukarıda
  // (auth callback'indeki çıkış temizliği de eriştiği için) tanımlı.
  useEffect(() => {
    namedListsRef.current = userNamedLists;
  }, [userNamedLists]);

  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) {
      namedListsLastSyncedRef.current = '';
      return;
    }
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, `users/${uid}/customData`, 'namedLists'));
        if (!alive || !snap.exists()) return;
        const remoteRaw = (snap.data() as { lists?: unknown }).lists;
        const remote = Array.isArray(remoteRaw) ? (remoteRaw as UserNamedList[]) : [];
        if (remote.length === 0) return;

        // Yerel (misafirken oluşturulmuş) listeler kaybolmasın: id bazında birleştir,
        // aynı id'de yerel kazanır (çevrimdışı düzenlemeler korunur).
        const merged = [...remote];
        namedListsRef.current.forEach((localList) => {
          const idx = merged.findIndex((entry) => entry.id === localList.id);
          if (idx >= 0) merged[idx] = localList;
          else merged.push(localList);
        });

        const serialized = JSON.stringify(merged);
        namedListsLastSyncedRef.current = serialized;
        if (serialized !== JSON.stringify(namedListsRef.current)) {
          setUserNamedLists(merged);
        }
      } catch (err) {
        console.warn('Could not hydrate namedLists from Firestore:', err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    // Çıkış sonrası boşaltılmış ([]) liste geri yazılmaz; aksi halde
    // removeItem ile silinen kayıt '[]' olarak dirilirdi. Sonraki giriş
    // listeleri Firestore hydration'ından alır.
    if (!currentUser && userNamedLists.length === 0) return;
    localStorage.setItem('anisync_user_named_lists', JSON.stringify(userNamedLists));

    if (!currentUser || !currentUser.uid) return;
    const serialized = JSON.stringify(userNamedLists);
    if (serialized === namedListsLastSyncedRef.current) return;

    if (namedListsTimerRef.current) clearTimeout(namedListsTimerRef.current);
    const uid = currentUser.uid;
    namedListsTimerRef.current = setTimeout(() => {
      namedListsTimerRef.current = null;
      const payload = namedListsRef.current;
      setDoc(doc(db, `users/${uid}/customData`, 'namedLists'), {
        lists: payload,
        updatedAt: serverTimestamp()
      }, { merge: true })
        .then(() => {
          namedListsLastSyncedRef.current = JSON.stringify(payload);
        })
        .catch(err => {
          useToastStore.getState().addToast(i18n.t('named_lists_sync_failed'), 'error');
          console.warn('Could not sync namedLists to Firestore:', err);
        });
    }, 700);

    return () => {
      if (namedListsTimerRef.current) {
        clearTimeout(namedListsTimerRef.current);
        namedListsTimerRef.current = null;
      }
    };
  }, [userNamedLists, currentUser]);

  // ── Retention: `users/{uid}/customData/retention` senkronu ────────────
  // namedLists deseninin aynısı: girişte uzak doküman bir kez okunur +
  // sanitizer'dan geçer; yerel ilerlemeyle küme birleşimi yapılır (misafir
  // ilerlemesi hesaba taşınır, hesaplar arası geçişte auth callback state'i
  // sıfırladığı için karışma olmaz). Yazımlar 700 ms debounce'lı, değişmeyen
  // içerik tekrar yazılmaz; hatalar warn-only'dir ve ana akışı kırmaz.
  useEffect(() => {
    retentionRef.current = retention;
  }, [retention]);

  useEffect(() => {
    const uid = currentUser?.uid;
    if (!uid) {
      retentionLastSyncedRef.current = '';
      return;
    }
    let alive = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, `users/${uid}/customData`, 'retention'));
        if (!alive) return;
        const remote = snap.exists() ? toRetentionDoc(snap.data()) : null;
        // Son-senkron izi uzak dokümanın sanitize edilmiş hâli; doküman
        // yoksa '' ki yerel ilerleme bir kez yukarı yazılsın.
        retentionLastSyncedRef.current = remote ? serializeRetentionDoc(remote) : '';
        const merged = mergeRetentionDocs(remote ?? createDefaultRetentionDoc(), retentionRef.current);
        if (serializeRetentionDoc(merged) !== serializeRetentionDoc(retentionRef.current)) {
          retentionRef.current = merged;
          setRetentionState(merged);
        }
      } catch (err) {
        console.warn('Could not hydrate retention from Firestore:', err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [currentUser?.uid]);

  useEffect(() => {
    if (!currentUser?.uid) {
      // Misafir oturumu: ilerleme yalnız bu cihazda yaşar (sayfa "yalnız bu
      // cihazda" etiketini gösterir). Hesap değişiminde auth callback
      // state'i misafir kaydıyla değiştirdiğinden hesap verisi bu anahtara
      // sızmaz.
      try {
        localStorage.setItem(RETENTION_GUEST_STORAGE_KEY, JSON.stringify(toRetentionDoc(retention)));
      } catch {
        // depolama yoksa ilerleme oturumluk kalır
      }
      return;
    }
    const serialized = serializeRetentionDoc(retention);
    if (serialized === retentionLastSyncedRef.current) return;

    if (retentionTimerRef.current) clearTimeout(retentionTimerRef.current);
    const uid = currentUser.uid;
    retentionTimerRef.current = setTimeout(() => {
      retentionTimerRef.current = null;
      const payload = toRetentionDoc(retentionRef.current);
      const payloadSerialized = serializeRetentionDoc(payload);
      if (payloadSerialized === retentionLastSyncedRef.current) return;
      setDoc(doc(db, `users/${uid}/customData`, 'retention'), payload, { merge: true })
        .then(() => {
          retentionLastSyncedRef.current = payloadSerialized;
        })
        .catch((err) => {
          useToastStore.getState().addToast(i18n.t('retention_sync_failed'), 'error');
          console.warn('Could not sync retention to Firestore:', err);
        });
    }, 700);

    return () => {
      if (retentionTimerRef.current) {
        clearTimeout(retentionTimerRef.current);
        retentionTimerRef.current = null;
      }
    };
  }, [retention, currentUser]);

  const applyRetentionDoc = useCallback((next: RetentionProgressDoc) => {
    if (next === retentionRef.current) return;
    retentionRef.current = next;
    setRetentionState(next);
  }, []);

  const markExpeditionStarted = useCallback((campaignId: string) => {
    applyRetentionDoc(withExpeditionStarted(retentionRef.current, campaignId));
  }, [applyRetentionDoc]);

  const recordMasteryUnlocked = useCallback((branchKey: string) => {
    applyRetentionDoc(withMasteryUnlocked(retentionRef.current, branchKey));
  }, [applyRetentionDoc]);

  const recordSeasonMilestone = useCallback((seasonId: string, milestoneId: string) => {
    applyRetentionDoc(withSeasonMilestone(retentionRef.current, seasonId, milestoneId));
  }, [applyRetentionDoc]);

  const createUserNamedList = useCallback((data: { name: string; description?: string; emoji?: string; color?: string; animeIds?: number[] }) => {
    const id = 'list_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 6);
    const newList: UserNamedList = {
      id,
      name: data.name.trim(),
      description: data.description?.trim() || '',
      emoji: data.emoji || '📁',
      color: data.color || '#f43f5e',
      animeIds: data.animeIds || [],
      createdAt: new Date().toISOString()
    };
    setUserNamedLists(prev => [...prev, newList]);
    return id;
  }, []);

  const updateUserNamedList = useCallback((listId: string, updates: Partial<UserNamedList>) => {
    setUserNamedLists(prev => prev.map(l => l.id === listId ? { ...l, ...updates } : l));
  }, []);

  const deleteUserNamedList = useCallback((listId: string) => {
    setUserNamedLists(prev => prev.filter(l => l.id !== listId));
  }, []);

  const toggleAnimeInNamedList = useCallback((listId: string, mal_id: number) => {
    setUserNamedLists(prev => prev.map(l => {
      if (l.id === listId) {
        const exists = l.animeIds.includes(mal_id);
        const updatedIds = exists 
          ? l.animeIds.filter(id => id !== mal_id)
          : [...l.animeIds, mal_id];
        return { ...l, animeIds: updatedIds };
      }
      return l;
    }));
  }, []);

  const updateUserProfile = useCallback(async (updates: Partial<UserProfile>) => {
    setUserProfile(prev => ({ ...prev, ...updates }));
    if (auth.currentUser) {
      if (updates.name) {
        try {
          await updateProfile(auth.currentUser, { displayName: updates.name });
        } catch (err) {
          console.error("Firebase updateProfile failed:", err);
        }
      }
      try {
        await setDoc(doc(db, `users/${auth.currentUser.uid}`), updates, { merge: true });
        // Halka açık ayna: yalnız açık olması amaçlanan alanların alt kümesi
        // (debounce'lu, mevcut namedLists deseni). Ayna yazımı asıl yazımı
        // geri almaz; başarısızsa konsola düşer, profil sayfası eski aynayı
        // göstermeye devam eder — uydurma alan üretilmez.
        const publicFields: Record<string, unknown> = {};
        if (updates.name !== undefined) publicFields.name = updates.name;
        if (updates.handle !== undefined) publicFields.handle = updates.handle;
        if (updates.avatarSeed !== undefined) publicFields.avatarSeed = updates.avatarSeed;
        if (updates.bio !== undefined) publicFields.bio = updates.bio;
        if (updates.favoriteGenres !== undefined) publicFields.favoriteGenres = updates.favoriteGenres;
        schedulePublicProfileSync(publicFields);
      } catch (e) {
        console.error("Firestore user sync error", e);
        // Çağıran taraf (ör. onboarding) başarısızlığı bilsin; sessizce
        // "kaydedildi" demesin.
        throw e;
      }
    }
  }, [schedulePublicProfileSync]);

  const addToWatchlist = useCallback(async (anime: Anime, status: WatchStatus) => {
    // Aktivasyon: bu tarayıcıdaki ilk liste kaydı (rıza varsa) bir kez ölçülür.
    const isFirstListEntry = watchlist.length === 0;
    const day = getDailyDateKey();
    // XP: listeye anime ekleme (günlük tavanlı, günde 5)
    const xpResult = award({ action: 'list_add', key: `list_add:${anime.mal_id}:${day}`, day });
    void xpResult;
    if (!currentUser) {
      // Misafirler için yalnızca yerel kayıt (topluluk akışına sahte kayıt yazılmaz)
      setWatchlist(prev => {
        if (prev.some(item => item.anime.mal_id === anime.mal_id)) return prev;
        return [...prev, { anime, status, userScore: 0, episodesWatched: 0, addedAt: new Date().toISOString() }];
      });
      if (isFirstListEntry) {
        trackConversionOnce('first_list_add', 'first_list_add', { surface: 'guest' });
      }
      return;
    }
    const item: WatchlistItem = { anime, status, userScore: 0, episodesWatched: 0, addedAt: new Date().toISOString() };
    await setDoc(doc(db, `users/${currentUser.uid}/watchlist`, anime.mal_id.toString()), item);

    if (isFirstListEntry) {
      trackConversionOnce('first_list_add', 'first_list_add', { surface: 'account' });
    }

    try {
      const statusLabelKey = ({
        watching: 'recent_activity_watching',
        completed: 'recent_activity_completed',
        on_hold: 'recent_activity_on_hold',
        dropped: 'recent_activity_dropped',
        plan_to_watch: 'recent_activity_plan_to_watch',
      } as const)[status];
      await addDoc(collection(db, 'recentActivities'), {
        userId: currentUser.uid,
        userName: currentUser.displayName || userProfile.name || userProfile.handle || 'Otaku',
        userAvatarSeed: userProfile.avatarSeed || 'Me',
        userAvatar: currentUser.photoURL || null,
        animeId: anime.mal_id,
        animeTitle: anime.title_english || anime.title,
        animeImage: anime.images?.webp?.large_image_url || anime.images?.webp?.image_url || anime.images?.jpg?.image_url || '',
        actionType: 'added_to_watchlist',
        status,
        listName: i18n.t(statusLabelKey),
        score: anime.score ?? null,
        genres: anime.genres?.map(g => g.name) || [],
        episodes: anime.episodes ?? null,
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.warn("Could not log user activity:", e);
    }
  }, [award, currentUser, userProfile, watchlist]);

  const updateWatchlistItem = useCallback(async (mal_id: number, updates: Partial<WatchlistItem>) => {
    if (!currentUser) {
      setWatchlist(prev => prev.map(item => item.anime.mal_id === mal_id ? { ...item, ...updates } : item));
      return;
    }
    const itemRef = doc(db, `users/${currentUser.uid}/watchlist`, mal_id.toString());
    const itemDoc = await getDoc(itemRef);
    if (itemDoc.exists()) {
      await setDoc(itemRef, { ...itemDoc.data(), ...updates });
    }
  }, [currentUser]);

  const incrementEpisode = useCallback(async (mal_id: number): Promise<{ completed: boolean; newEp: number; title: string }> => {
    const item = watchlist.find(i => i.anime.mal_id === mal_id);
    if (!item) return { completed: false, newEp: 0, title: '' };

    const title = item.anime.title_english || item.anime.title;
    const currentEp = item.episodesWatched || 0;
    const totalEp = item.anime.episodes;
    const newEp = currentEp + 1;
    const isCompleted = totalEp !== null && totalEp !== undefined && newEp >= totalEp;

    const updates: Partial<WatchlistItem> = {
      episodesWatched: isCompleted && totalEp ? totalEp : newEp,
      status: isCompleted ? 'completed' : item.status
    };

    if (!currentUser) {
      setWatchlist(prev => prev.map(i => i.anime.mal_id === mal_id ? { ...i, ...updates } : i));
    } else {
      const itemRef = doc(db, `users/${currentUser.uid}/watchlist`, mal_id.toString());
      const itemDoc = await getDoc(itemRef);
      if (itemDoc.exists()) {
        await setDoc(itemRef, { ...itemDoc.data(), ...updates });
      }
    }

    // Log live activity if completed (yalnızca giriş yapmış kullanıcılar)
    if (isCompleted && currentUser) {
      try {
        await addDoc(collection(db, 'recentActivities'), {
          userId: currentUser.uid,
          userName: currentUser?.displayName || userProfile.name || userProfile.handle || 'Otaku',
          userAvatarSeed: userProfile.avatarSeed || 'Me',
          userAvatar: currentUser?.photoURL || null,
          animeId: item.anime.mal_id,
          animeTitle: title,
          animeImage: item.anime.images?.webp?.large_image_url || item.anime.images?.webp?.image_url || '',
          actionType: 'status_changed',
          status: 'completed',
          listName: i18n.t('recent_activity_completed'),
          score: item.userScore || item.anime.score || null,
          genres: item.anime.genres?.map(g => g.name) || [],
          episodes: totalEp,
          createdAt: serverTimestamp()
        });
      } catch (e) {
        console.warn("Could not log completed activity:", e);
      }
    }

    return { completed: isCompleted, newEp: updates.episodesWatched || newEp, title };
  }, [currentUser, userProfile, watchlist]);

  const decrementEpisode = useCallback(async (mal_id: number) => {
    const item = watchlist.find(i => i.anime.mal_id === mal_id);
    if (!item || (item.episodesWatched || 0) <= 0) return;

    const newEp = Math.max(0, (item.episodesWatched || 0) - 1);
    await updateWatchlistItem(mal_id, { episodesWatched: newEp });
  }, [updateWatchlistItem, watchlist]);

  const setEpisodeCount = useCallback(async (mal_id: number, count: number) => {
    const item = watchlist.find(i => i.anime.mal_id === mal_id);
    if (!item) return;

    const totalEp = item.anime.episodes;
    const safeCount = Math.max(0, count);
    const isCompleted = totalEp !== null && totalEp !== undefined && safeCount >= totalEp;

    await updateWatchlistItem(mal_id, {
      episodesWatched: safeCount,
      status: isCompleted ? 'completed' : item.status
    });
  }, [updateWatchlistItem, watchlist]);

  const importWatchlistItems = useCallback(async (items: WatchlistItem[]): Promise<number> => {
    if (!items || items.length === 0) return 0;

    if (!currentUser) {
      // Merge with existing local watchlist without duplicating IDs
      setWatchlist(prev => {
        const map = new Map<number, WatchlistItem>();
        prev.forEach(item => map.set(item.anime.mal_id, item));
        items.forEach(item => map.set(item.anime.mal_id, item));
        const merged = Array.from(map.values());
        localStorage.setItem('anisync_watchlist', JSON.stringify(merged));
        return merged;
      });
      return items.length;
    }

    // Write batch for authenticated user in chunks of 450 (Firestore limit is 500)
    const chunkSize = 450;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      chunk.forEach(item => {
        const docRef = doc(db, `users/${currentUser.uid}/watchlist`, item.anime.mal_id.toString());
        batch.set(docRef, item, { merge: true });
      });
      await batch.commit();
    }

    // Log single batch activity
    try {
      await addDoc(collection(db, 'recentActivities'), {
        userId: currentUser.uid,
        userName: currentUser.displayName || userProfile.name || userProfile.handle || 'Otaku',
        userAvatarSeed: userProfile.avatarSeed || 'Me',
        userAvatar: currentUser.photoURL || null,
        animeId: items[0].anime.mal_id,
        animeTitle: i18n.t('recent_activity_imported_title', { count: items.length }),
        animeImage: items[0].anime.images?.webp?.image_url || '',
        actionType: 'added_to_watchlist',
        status: 'watching',
        listName: i18n.t('recent_activity_imported_list'),
        score: null,
        genres: ['Import', 'MAL/AniList'],
        episodes: items.length,
        createdAt: serverTimestamp()
      });
    } catch (e) {
      console.warn("Could not log import activity:", e);
    }

    return items.length;
  }, [currentUser, userProfile]);

  const removeFromWatchlist = useCallback(async (mal_id: number) => {
    if (!currentUser) {
      setWatchlist(prev => prev.filter(item => item.anime.mal_id !== mal_id));
      return;
    }
    await deleteDoc(doc(db, `users/${currentUser.uid}/watchlist`, mal_id.toString()));
  }, [currentUser]);

  const addForumPost = useCallback(async (post: Omit<ForumPost, 'id' | 'createdAt' | 'author'>) => {
    const newPost: ForumPost = {
      ...post,
      author: {
        name: currentUser?.displayName || userProfile.name,
        avatar: resolveAvatar(currentUser?.photoURL, userProfile.avatarSeed),
        uid: currentUser?.uid
      },
      id: Math.random().toString(36).substr(2, 9),
      createdAt: new Date().toISOString(),
      likedBy: [],
      comments: []
    };
    // Misafir gönderisi yalnız bu cihazda yaşar; arayüz bunu açıkça etiketler.
    if (!currentUser) newPost.isLocal = true;
    if (!currentUser) {
      setForumPosts([newPost, ...forumPosts]);
    } else {
      await setDoc(doc(db, 'forumPosts', newPost.id), newPost);
    }
    toastXp(award({ action: 'forum_post', key: `forum_post:${newPost.id}` }).awarded);
  }, [award, currentUser, forumPosts, toastXp, userProfile]);

  const toggleLike = useCallback(async (postId: string) => {
    const post = forumPosts.find(p => p.id === postId);
    if (!post) return;
    
    if (!currentUser) {
      // Misafir beğenisi gerçek bir topluluk sinyali değil; sayaç şişirmeyelim.
      addToast(i18n.t('login_required'), 'info');
      return;
    }
    
    // Remote logic
    const likedBy = post.likedBy || [];
    const idx = likedBy.indexOf(currentUser.uid);
    const updatedLikedBy = [...likedBy];
    
    let isLikedByMe = false;
    if (idx > -1) {
      updatedLikedBy.splice(idx, 1);
    } else {
      updatedLikedBy.push(currentUser.uid);
      isLikedByMe = true;
    }
    
    const { isLikedByMe: _localIsLiked, ...postData } = post;
    const updatedPost = {
      ...postData,
      likes: updatedLikedBy.length,
      likedBy: updatedLikedBy
    };
    
    // locally modify to show immediately
    setForumPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        likes: updatedLikedBy.length,
        likedBy: updatedLikedBy,
        isLikedByMe: isLikedByMe
    } : p));
    
    await setDoc(doc(db, 'forumPosts', postId), updatedPost);
  }, [addToast, currentUser, forumPosts]);

  const deletePost = useCallback(async (postId: string) => {
    if (!currentUser) {
      setForumPosts(prev => prev.filter(p => p.id !== postId));
      return;
    }
    await deleteDoc(doc(db, 'forumPosts', postId));
  }, [currentUser]);

  const addComment = useCallback(async (postId: string, content: string) => {
    const post = forumPosts.find(p => p.id === postId);
    if (!post) return;
    
    const newComment = {
      id: Math.random().toString(36).substring(2, 9),
      author: {
        name: currentUser?.displayName || userProfile.name,
        avatar: resolveAvatar(currentUser?.photoURL, userProfile.avatarSeed)
      },
      content,
      createdAt: new Date().toISOString(),
      likes: 0,
      ...(!currentUser ? { isLocal: true } : {})
    };
    
    if (!currentUser) {
      setForumPosts(prev => prev.map(p => p.id === postId ? {
        ...p,
        replies: p.replies + 1,
        comments: [...(p.comments || []), newComment]
      } : p));
      toastXp(award({ action: 'forum_comment', key: `forum_comment:${newComment.id}` }).awarded);
      return;
    }

    const { isLikedByMe: _localIsLiked2, ...postData } = post;
    const updatedPost = {
      ...postData,
      replies: post.replies + 1,
      comments: [...(post.comments || []), newComment]
    };
    await setDoc(doc(db, 'forumPosts', postId), updatedPost);
    toastXp(award({ action: 'forum_comment', key: `forum_comment:${newComment.id}` }).awarded);
  }, [award, currentUser, forumPosts, toastXp, userProfile]);

  const authValue = useMemo<AuthContextValue>(() => ({
    currentUser, authLoading, loginWithGoogle, loginWithApple, loginWithEmail, registerWithEmail, resetPassword, logout,
  }), [currentUser, authLoading, loginWithGoogle, loginWithApple, loginWithEmail, registerWithEmail, resetPassword, logout]);

  const watchlistValue = useMemo<WatchlistContextValue>(() => ({
    watchlist, addToWatchlist, updateWatchlistItem, incrementEpisode, decrementEpisode, setEpisodeCount, importWatchlistItems, removeFromWatchlist,
  }), [watchlist, addToWatchlist, updateWatchlistItem, incrementEpisode, decrementEpisode, setEpisodeCount, importWatchlistItems, removeFromWatchlist]);

  const namedListsValue = useMemo<NamedListsContextValue>(() => ({
    userNamedLists, createUserNamedList, updateUserNamedList, deleteUserNamedList, toggleAnimeInNamedList,
  }), [userNamedLists, createUserNamedList, updateUserNamedList, deleteUserNamedList, toggleAnimeInNamedList]);

  const retentionValue = useMemo<RetentionContextValue>(() => ({
    retention, markExpeditionStarted, recordMasteryUnlocked, recordSeasonMilestone,
  }), [retention, markExpeditionStarted, recordMasteryUnlocked, recordSeasonMilestone]);

  const forumValue = useMemo<ForumContextValue>(() => ({
    forumPosts, forumHasMore, forumMoreLoading, loadMoreForumPosts, addForumPost, deletePost, toggleLike, addComment,
  }), [forumPosts, forumHasMore, forumMoreLoading, loadMoreForumPosts, addForumPost, deletePost, toggleLike, addComment]);

  const profileValue = useMemo<ProfileContextValue>(() => ({
    userProfile, updateUserProfile, featuredBadgeId, setFeaturedBadgeId,
  }), [userProfile, updateUserProfile, featuredBadgeId, setFeaturedBadgeId]);

  const pollValue = useMemo<PollContextValue>(() => ({ activePoll }), [activePoll]);

  return (
    <AuthContext.Provider value={authValue}>
      <WatchlistContext.Provider value={watchlistValue}>
        <NamedListsContext.Provider value={namedListsValue}>
          <RetentionContext.Provider value={retentionValue}>
          <ForumContext.Provider value={forumValue}>
            <ProfileContext.Provider value={profileValue}>
              <PollContext.Provider value={pollValue}>
                {children}
              </PollContext.Provider>
            </ProfileContext.Provider>
          </ForumContext.Provider>
          </RetentionContext.Provider>
        </NamedListsContext.Provider>
      </WatchlistContext.Provider>
    </AuthContext.Provider>
  );
};

/**
 * Legacy combined hook — backward compatible. Subscribes to every domain,
 * so it re-renders when any AppStore state changes (previous behavior).
 * Prefer the granular hooks below in new/migrated code.
 */
export const useAppStore = (): AppState => {
  const auth = useContext(AuthContext);
  const watchlist = useContext(WatchlistContext);
  const namedLists = useContext(NamedListsContext);
  const retention = useContext(RetentionContext);
  const forum = useContext(ForumContext);
  const profile = useContext(ProfileContext);
  const poll = useContext(PollContext);
  const value = useMemo<AppState | null>(() => {
    if (!auth || !watchlist || !namedLists || !retention || !forum || !profile || !poll) return null;
    return { ...auth, ...watchlist, ...namedLists, ...retention, ...forum, ...profile, ...poll };
  }, [auth, watchlist, namedLists, retention, forum, profile, poll]);
  if (!value) {
    throw new Error('useAppStore must be used within an AppProvider');
  }
  return value;
};

const useAuthContextValue = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const useWatchlistContextValue = (): WatchlistContextValue => {
  const context = useContext(WatchlistContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const useNamedListsContextValue = (): NamedListsContextValue => {
  const context = useContext(NamedListsContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const useRetentionContextValue = (): RetentionContextValue => {
  const context = useContext(RetentionContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const useForumContextValue = (): ForumContextValue => {
  const context = useContext(ForumContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const useProfileContextValue = (): ProfileContextValue => {
  const context = useContext(ProfileContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

const usePollContextValue = (): PollContextValue => {
  const context = useContext(PollContext);
  if (!context) throw new Error('useAppStore must be used within an AppProvider');
  return context;
};

// ── Granular selector hooks (P1-1) ─────────────────────────────────────
// Each hook subscribes only to its own domain context, so e.g. a forum
// snapshot no longer re-renders components that only read `currentUser`.

/** Auth state: `{ currentUser, authLoading }`. */
export const useAuthState = () => {
  const { currentUser, authLoading } = useAuthContextValue();
  return useMemo(() => ({ currentUser, authLoading }), [currentUser, authLoading]);
};

/** Current Firebase user (or null). */
export const useCurrentUser = () => useAuthContextValue().currentUser;

/** True until the first auth-state callback settles. */
export const useAuthLoading = () => useAuthContextValue().authLoading;

/** Stable auth actions: login/register/reset/logout. */
export const useAuthActions = () => {
  const { loginWithGoogle, loginWithApple, loginWithEmail, registerWithEmail, resetPassword, logout } = useAuthContextValue();
  return useMemo(
    () => ({ loginWithGoogle, loginWithApple, loginWithEmail, registerWithEmail, resetPassword, logout }),
    [loginWithGoogle, loginWithApple, loginWithEmail, registerWithEmail, resetPassword, logout],
  );
};

/** Local + synced user profile. */
export const useUserProfile = () => useProfileContextValue().userProfile;

/** Profile updater (state + Firebase sync). */
export const useUpdateUserProfile = () => useProfileContextValue().updateUserProfile;

/** The user's watchlist entries. */
export const useWatchlist = () => useWatchlistContextValue().watchlist;

/** Watchlist mutators (add/update/episodes/import/remove). */
export const useWatchlistActions = () => {
  const { addToWatchlist, updateWatchlistItem, incrementEpisode, decrementEpisode, setEpisodeCount, importWatchlistItems, removeFromWatchlist } = useWatchlistContextValue();
  return useMemo(
    () => ({ addToWatchlist, updateWatchlistItem, incrementEpisode, decrementEpisode, setEpisodeCount, importWatchlistItems, removeFromWatchlist }),
    [addToWatchlist, updateWatchlistItem, incrementEpisode, decrementEpisode, setEpisodeCount, importWatchlistItems, removeFromWatchlist],
  );
};

/** User-created named lists. */
export const useUserNamedLists = () => useNamedListsContextValue().userNamedLists;

/** Named-list mutators (create/update/delete/toggle). */
export const useNamedListActions = () => {
  const { createUserNamedList, updateUserNamedList, deleteUserNamedList, toggleAnimeInNamedList } = useNamedListsContextValue();
  return useMemo(
    () => ({ createUserNamedList, updateUserNamedList, deleteUserNamedList, toggleAnimeInNamedList }),
    [createUserNamedList, updateUserNamedList, deleteUserNamedList, toggleAnimeInNamedList],
  );
};

/** Retention ilerlemesi: başlatılan seferler + açılan ustalık kademeleri. */
export const useRetention = () => useRetentionContextValue().retention;

/** Retention mutator'ları (idempotent; tekrarı yazım üretmez). */
export const useRetentionActions = () => {
  const { markExpeditionStarted, recordMasteryUnlocked, recordSeasonMilestone } = useRetentionContextValue();
  return useMemo(
    () => ({ markExpeditionStarted, recordMasteryUnlocked, recordSeasonMilestone }),
    [markExpeditionStarted, recordMasteryUnlocked, recordSeasonMilestone],
  );
};

/** Forum feed state: `{ forumPosts, forumHasMore, forumMoreLoading }`. */
export const useForumState = () => {
  const { forumPosts, forumHasMore, forumMoreLoading } = useForumContextValue();
  return useMemo(() => ({ forumPosts, forumHasMore, forumMoreLoading }), [forumPosts, forumHasMore, forumMoreLoading]);
};

/** Forum feed posts (live window + loaded older pages). */
export const useForumPosts = () => useForumContextValue().forumPosts;

/** Forum mutators (load more/post/delete/like/comment). */
export const useForumActions = () => {
  const { loadMoreForumPosts, addForumPost, deletePost, toggleLike, addComment } = useForumContextValue();
  return useMemo(
    () => ({ loadMoreForumPosts, addForumPost, deletePost, toggleLike, addComment }),
    [loadMoreForumPosts, addForumPost, deletePost, toggleLike, addComment],
  );
};

/** Today's daily poll (or null before the first snapshot). */
export const useActivePoll = () => usePollContextValue().activePoll;
