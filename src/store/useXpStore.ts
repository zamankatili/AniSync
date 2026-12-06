/**
 * XP defteri — scope'lu (misafir/uid) tek-key localStorage kalıcılığıyla.
 *
 * - `guest` kapsamı kimliksiz kullanımı tutar; giriş yapılınca `uid:{uid}`
 *   kapsamına `mergeGuestInto` ile bir kez taşınır.
 * - `visit(day)` günlük giriş + seri/kilometre bonusunu atomik uygular.
 * - `award(request)` idempotency/kapasiteleri uygular.
 * - `creditXp(request)` önceden kazanılmış/tek seferlik alacakları (haftalık
 *   meydan okuma göçü ve yeni rozet ödülleri) güncel günlük tavanları geri
 *   dönük uygulamadan ana deftere yazar; idempotency anahtarı defterdedir.
 * - Seri dondurma durumu (`freezes`) kapsam başına aynı kalıcı yükte tutulur;
 *   karar mantığı `lib/streakFreeze`, gün anahtarı `lib/dayKey`'dedir.
 * - Firestore senkronu `lib/xpSync`'te; bu store saf istemci defteridir.
 */

import { create } from 'zustand';
import {
  EMPTY_XP_SNAPSHOT,
  LEDGER_LIMIT,
  XP_ACTIONS,
  applyDailyVisit,
  awardXp,
  mergeSnapshots,
  sanitizeSnapshot,
  type AwardRequest,
  type AwardResult,
  type DailyVisitResult,
  type XpAction,
  type XpSnapshot,
} from '../lib/xp';
import { getLocalDayKey, isValidDayKey } from '../lib/dayKey';
import {
  EMPTY_STREAK_FREEZE_STATE,
  bridgeStreakGapWithFreeze,
  ensureMonthlyFreezeGrant,
  mergeStreakFreezeStates,
  sanitizeStreakFreezeState,
  consumeFreezeForDay,
  type FreezeBridgeResult,
  type FreezeConsumeResult,
  type StreakFreezeState,
} from '../lib/streakFreeze';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';

export const XP_STORAGE_KEY = 'anisync_xp_v1';
const GUEST_SCOPE = 'guest';

interface PersistedShape {
  version: number;
  scopes: Record<string, XpSnapshot>;
  /** Seri dondurma durumu (kapsam başına). Eski kayıtlarda yok — geriye dönük uyumlu. */
  freezes?: Record<string, StreakFreezeState>;
}

function readPersisted(): { scopes: Record<string, XpSnapshot>; freezes: Record<string, StreakFreezeState> } {
  if (typeof localStorage === 'undefined') return { scopes: {}, freezes: {} };
  try {
    const raw = localStorage.getItem(XP_STORAGE_KEY);
    if (!raw) return { scopes: {}, freezes: {} };
    const parsed = JSON.parse(raw) as Partial<PersistedShape>;
    if (!parsed || typeof parsed !== 'object' || !parsed.scopes || typeof parsed.scopes !== 'object') {
      return { scopes: {}, freezes: {} };
    }
    const scopes: Record<string, XpSnapshot> = {};
    for (const [scope, snapshot] of Object.entries(parsed.scopes)) {
      if (typeof scope !== 'string' || scope.length === 0 || scope.length > 128) continue;
      scopes[scope] = sanitizeSnapshot(snapshot);
    }
    const freezes: Record<string, StreakFreezeState> = {};
    if (parsed.freezes && typeof parsed.freezes === 'object') {
      for (const [scope, freeze] of Object.entries(parsed.freezes)) {
        if (typeof scope !== 'string' || scope.length === 0 || scope.length > 128) continue;
        freezes[scope] = sanitizeStreakFreezeState(freeze);
      }
    }
    return { scopes, freezes };
  } catch {
    return { scopes: {}, freezes: {} };
  }
}

function writePersisted(
  scopes: Record<string, XpSnapshot>,
  freezes: Record<string, StreakFreezeState>,
): void {
  try {
    const payload: PersistedShape = { version: EMPTY_XP_SNAPSHOT.version, scopes, freezes };
    localStorage.setItem(XP_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* depolama kapalıysa defter oturumluk çalışır */
  }
}

const emptyFreezeState = (): StreakFreezeState => ({
  ...EMPTY_STREAK_FREEZE_STATE,
  usedLog: [],
});

export interface CreditXpRequest {
  /** Idempotency anahtarı — aynı anahtar ikinci kez ödemez. */
  key: string;
  /** Verilecek XP (pozitif tam sayı; bozuk değer geçersiz sayılır). */
  amount: number;
  /** Defter günü (yerel YYYY-MM-DD); verilmezse bugün. */
  day?: string;
  /** Deftere yazılacak aksiyon etiketi; varsayılan `quiz_finish`. */
  action?: XpAction;
  now?: number;
}

export interface CreditXpResult {
  awarded: number;
  status: 'ok' | 'duplicate' | 'invalid';
  snapshot: XpSnapshot;
}

export interface XpStoreState {
  scopes: Record<string, XpSnapshot>;
  freezes: Record<string, StreakFreezeState>;
  activeScope: string;
  setActiveScope: (scope: string) => void;
  visit: (day: string) => DailyVisitResult;
  award: (request: Omit<AwardRequest, 'day'> & { day?: string }) => AwardResult;
  /**
   * Önceden kazanılmış alacakları ana deftere yazar (tavanlar geri dönük
   * uygulanmaz). Aynı `key` ikinci kez ödemez. Haftalık göçü ve rozet
   * ödülleri bunu kullanır.
   */
  creditXp: (request: CreditXpRequest) => CreditXpResult;
  /** Misafir kaydını hesaba taşır (giriş sonrası bir kez). */
  mergeGuestInto: (scope: string) => void;
  /** Uzak (Firestore) toplamı, yerelden büyükse benimser. */
  applyRemote: (scope: string, remote: { totalXp: number; streak: number; bestStreak: number }) => void;
  /** Aktif kapsamın dondurma durumuna ayın hakkını doğurur (idempotent). */
  ensureFreezeGrant: (dayKey?: string) => StreakFreezeState;
  /** Manuel dondurma: tek kaçırılan gün için aktif kapsamdan hak tüketir. */
  useFreeze: (missedDayKey: string, dayKey?: string) => FreezeConsumeResult;
  /** Otomatik köprü: tek kaçırılan gün varsa hakla seriyi korur (quiz/haftalık). */
  bridgeStreakGap: (request: { lastDayKey: string | null; todayKey?: string }) => FreezeBridgeResult;
}

const initialPersisted = readPersisted();

export const useXpStore = create<XpStoreState>()((set, get) => {
  const writeFreeze = (scope: string, nextFreeze: StreakFreezeState): void => {
    const state = get();
    const freezes = { ...state.freezes, [scope]: nextFreeze };
    set({ freezes });
    writePersisted(get().scopes, freezes);
  };

  return {
  scopes: initialPersisted.scopes,
  freezes: initialPersisted.freezes,
  activeScope: GUEST_SCOPE,

  setActiveScope: (scope) => {
    if (typeof scope !== 'string' || scope.length === 0 || scope.length > 128) return;
    if (scope === get().activeScope) return;
    set({ activeScope: scope });
  },

  visit: (day) => {
    const scope = get().activeScope;
    const current = get().scopes[scope] ?? EMPTY_XP_SNAPSHOT;
    const result = applyDailyVisit(current, day);
    if (result.snapshot === current && result.alreadyVisited) return result;

    set((state) => {
      const scopes = { ...state.scopes, [scope]: result.snapshot };
      writePersisted(scopes, state.freezes);
      return { scopes };
    });
    if (!result.alreadyVisited) {
      trackEvent(PROGRESS_EVENTS.STREAK_DAY, { count: result.streak });
      if (result.loginXp > 0) {
        trackEvent(PROGRESS_EVENTS.XP_AWARDED, { source: 'daily_login', count: result.loginXp });
      }
      if (result.streakBonusXp > 0) {
        trackEvent(PROGRESS_EVENTS.XP_AWARDED, { source: 'streak_bonus', count: result.streakBonusXp });
      }
    }
    return result;
  },

  award: (request) => {
    const scope = get().activeScope;
    const current = get().scopes[scope] ?? EMPTY_XP_SNAPSHOT;
    const day = request.day ?? getLocalDayKey();
    const result = awardXp(current, { ...request, day });
    if (result.snapshot === current && result.awarded === 0) return result;

    set((state) => {
      const scopes = { ...state.scopes, [scope]: result.snapshot };
      writePersisted(scopes, state.freezes);
      return { scopes };
    });
    if (result.awarded > 0) {
      trackEvent(PROGRESS_EVENTS.XP_AWARDED, {
        source: request.action,
        count: result.awarded,
        ...(request.difficulty ? { difficulty: request.difficulty } : {}),
      });
    }
    return result;
  },

  creditXp: (request) => {
    const scope = get().activeScope;
    const current = get().scopes[scope] ?? EMPTY_XP_SNAPSHOT;
    const key = String(request.key ?? '').trim();
    const amount = Math.floor(Number(request.amount));
    if (!key || !Number.isFinite(amount) || amount <= 0) {
      return { awarded: 0, status: 'invalid', snapshot: current };
    }
    if (current.entries.some((entry) => entry.key === key)) {
      return { awarded: 0, status: 'duplicate', snapshot: current };
    }
    const day = request.day && isValidDayKey(request.day) ? request.day : getLocalDayKey();
    const action: XpAction = request.action && XP_ACTIONS.includes(request.action)
      ? request.action
      : 'quiz_finish';
    const now = request.now ?? Date.now();
    const next: XpSnapshot = {
      ...current,
      totalXp: current.totalXp + amount,
      entries: [
        ...current.entries,
        { key, action, xp: amount, day, at: now },
      ].slice(-LEDGER_LIMIT),
      updatedAt: now,
    };
    set((state) => {
      const scopes = { ...state.scopes, [scope]: next };
      writePersisted(scopes, state.freezes);
      return { scopes };
    });
    return { awarded: amount, status: 'ok', snapshot: next };
  },

  mergeGuestInto: (scope) => {
    if (scope === GUEST_SCOPE) return;
    const state = get();
    const account = state.scopes[scope] ?? EMPTY_XP_SNAPSHOT;
    const guest = state.scopes[GUEST_SCOPE] ?? EMPTY_XP_SNAPSHOT;
    const guestFreeze = sanitizeStreakFreezeState(state.freezes[GUEST_SCOPE]);
    // Yalnız hak doğumu tek başına taşımayı gerektirmez (hesap kendi ay hakkını
    // doğurur); tüketim kaydı varsa birleştirme defterden bağımsız işler.
    const guestFreezeEmpty = guestFreeze.usedLog.length === 0;
    if (guest.entries.length === 0 && guestFreezeEmpty) return;

    const merged = mergeSnapshots(account, guest);
    const mergedFreeze = mergeStreakFreezeStates(
      state.freezes[scope] ?? emptyFreezeState(),
      guestFreeze,
    );
    set((current) => {
      const scopes = {
        ...current.scopes,
        [scope]: merged,
        // Misafir XP'si hesaba taşındı; iki kez saymasın.
        [GUEST_SCOPE]: { ...EMPTY_XP_SNAPSHOT },
      };
      const freezes = {
        ...current.freezes,
        [scope]: mergedFreeze,
        [GUEST_SCOPE]: emptyFreezeState(),
      };
      writePersisted(scopes, freezes);
      return { scopes, freezes };
    });
  },

  applyRemote: (scope, remote) => {
    const total = Math.max(0, Math.floor(Number(remote.totalXp) || 0));
    if (total <= 0) return;
    const current = get().scopes[scope] ?? EMPTY_XP_SNAPSHOT;
    if (total <= current.totalXp) return;

    const remoteStreak = Math.max(0, Math.floor(Number(remote.streak) || 0));
    const remoteBest = Math.max(remoteStreak, Math.floor(Number(remote.bestStreak) || 0));
    const next: XpSnapshot = {
      ...current,
      totalXp: total,
      streak: Math.max(current.streak, remoteStreak),
      bestStreak: Math.max(current.bestStreak, remoteBest, current.streak),
      updatedAt: Date.now(),
    };
    set((state) => {
      const scopes = { ...state.scopes, [scope]: next };
      writePersisted(scopes, state.freezes);
      return { scopes };
    });
  },

  ensureFreezeGrant: (dayKey) => {
    const scope = get().activeScope;
    const todayKey = dayKey && isValidDayKey(dayKey) ? dayKey : getLocalDayKey();
    const current = get().freezes[scope] ?? emptyFreezeState();
    const next = ensureMonthlyFreezeGrant(current, todayKey);
    if (next === current || (next.stock === current.stock && next.monthKey === current.monthKey)) {
      return next;
    }
    writeFreeze(scope, next);
    return next;
  },

  useFreeze: (missedDayKey, dayKey) => {
    const scope = get().activeScope;
    const todayKey = dayKey && isValidDayKey(dayKey) ? dayKey : getLocalDayKey();
    const current = get().freezes[scope] ?? emptyFreezeState();
    const result = consumeFreezeForDay(current, missedDayKey, todayKey);
    if (
      result.state.stock !== current.stock ||
      result.state.monthKey !== current.monthKey ||
      result.state.usedLog.length !== current.usedLog.length
    ) {
      writeFreeze(scope, result.state);
    }
    return result;
  },

  bridgeStreakGap: (request) => {
    const scope = get().activeScope;
    const todayKey = request.todayKey && isValidDayKey(request.todayKey)
      ? request.todayKey
      : getLocalDayKey();
    const current = get().freezes[scope] ?? emptyFreezeState();
    const result = bridgeStreakGapWithFreeze(current, request.lastDayKey ?? null, todayKey);
    if (
      result.state.stock !== current.stock ||
      result.state.monthKey !== current.monthKey ||
      result.state.usedLog.length !== current.usedLog.length
    ) {
      writeFreeze(scope, result.state);
    }
    return result;
  },
  };
});

/** Aktif kapsamın defterini seçer. */
export const selectActiveSnapshot = (state: XpStoreState): XpSnapshot =>
  state.scopes[state.activeScope] ?? EMPTY_XP_SNAPSHOT;

/** Aktif kapsamın seri dondurma durumunu seçer. */
export const selectActiveFreeze = (state: XpStoreState): StreakFreezeState =>
  sanitizeStreakFreezeState(state.freezes[state.activeScope] ?? EMPTY_STREAK_FREEZE_STATE);

export { GUEST_SCOPE };
