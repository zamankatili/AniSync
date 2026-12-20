import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import {
  CheckCircle2, ChevronDown, ChevronRight, ChevronUp, Circle, Flame, Gamepad2, Music, Sparkles, Swords,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../firebase';
import { useActivePoll, useCurrentUser } from '../hooks/useAppStoreSelectors';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { useQuizStore } from '../store/useQuizStore';
import { useXpStore, selectActiveSnapshot } from '../store/useXpStore';
import { XP_RULES, DIFFICULTY_XP_MULTIPLIER, dayXp } from '../lib/xp';
import { getDailyDateKey } from '../lib/dailyDate';
import { getDailyCharacter } from '../data/charactersPool';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { readGuestPollVote } from '../lib/gameDevC';

/**
 * Günün Görevleri paneli (kalıcılık Faz 1, 03 §5.5).
 *
 * Panel yeni durum tutmaz; yalnızca mevcut kayıtları okur:
 * - Anket oyu: Firestore `polls/{id}/votes/{uid}` (kayıtlı) veya misafirde
 *   `anisync_daily_poll_{id}` yerel kaydı (DailyModalManager deseni).
 * - Panel küçültülebilir (yer kaplamasın diye): başlık + ilerleme çubuğu her
 *   durumda görünür, görev listesi tercihe bağlı gizlenir (cihazda kalıcı).
 * - Meydan okuma: `useWeeklyChallengeStore.getDayProgress(bugünün günü)`.
 * - Günün Şarkısı: `useQuizStore.dailyCompleted` (müzik quiz günlük modu).
 * - ANISYNCDLE: `anisyncdle_today_v3_{TR gün}` yerel günlük oyun kaydı.
 * Ödül metinleri yalnızca gerçek kaynaklardan türetilir; XP tablosunda
 * olmayan bir ödül panelde gösterilmez (uydurma bonus yok).
 */

export type DailyQuestId = 'poll' | 'challenge' | 'music' | 'dle';

export interface DailyQuestVM {
  id: DailyQuestId;
  done: boolean;
  /** Meydan okuma için gün ilerlemesi. */
  progress?: { done: number; total: number };
  /** Müzik/DLE için oynandı ama bitmedi bilgisi. */
  played?: boolean;
  /** Anket görevi ödülü (XP tablosunda varsa). */
  rewardXp?: number | null;
  /** DLE ödülleri (XP tablosundan türetilirse). */
  winXp?: number | null;
  finishXp?: number | null;
}

export interface DailyQuestsInput {
  poll: { available: boolean; voted: boolean; rewardXp: number | null };
  challenge: { completed: number; total: number; isFullyDone: boolean };
  music: { completed: boolean; played: boolean };
  dle: { finished: boolean; played: boolean; winXp: number | null; finishXp: number | null };
  panelRewardXp: number | null;
}

export interface DailyQuestsDerived {
  quests: DailyQuestVM[];
  doneCount: number;
  totalCount: number;
  allDone: boolean;
  panelRewardXp: number | null;
}

/**
 * Saf görev türetme: girdi nesneleri bileşen tarafından mevcut store/
 * kayıtlardan toplanır; bu fonksiyon DOM/store bilmez ve birim testle
 * kilitlenir. Anket yoksa görev listeye hiç girmez (tamamlanamaz görev
 * gösterilmez). Meydan okuma görevi GÜNÜN TAMAMINI ister (6/6).
 */
export function deriveDailyQuests(input: DailyQuestsInput): DailyQuestsDerived {
  const quests: DailyQuestVM[] = [];

  if (input.poll.available) {
    quests.push({
      id: 'poll',
      done: input.poll.voted,
      rewardXp: input.poll.rewardXp,
    });
  }

  quests.push({
    id: 'challenge',
    done: input.challenge.isFullyDone,
    progress: { done: input.challenge.completed, total: input.challenge.total },
  });

  quests.push({
    id: 'music',
    done: input.music.completed,
    played: input.music.played,
  });

  quests.push({
    id: 'dle',
    done: input.dle.finished,
    played: input.dle.played,
    winXp: input.dle.winXp,
    finishXp: input.dle.finishXp,
  });

  const doneCount = quests.filter((q) => q.done).length;
  return {
    quests,
    doneCount,
    totalCount: quests.length,
    allDone: quests.length > 0 && doneCount === quests.length,
    panelRewardXp: input.panelRewardXp,
  };
}

/**
 * XP tablosundan aksiyon tabanını okur. Tabloda olmayan aksiyon için null
 * döner — panel bu durumda ödül göstermez. `Record` üzerinden okunur ki
 * tabloya sonradan eklenecek aksiyonlar (ör. poll_vote) tipleri beklemeden
 * panele yansısın.
 */
const XP_RULES_BY_ACTION = XP_RULES as Record<string, { baseXp: number }>;

export function xpRuleBaseXp(action: string): number | null {
  const rule = XP_RULES_BY_ACTION[action];
  return rule && Number.isFinite(rule.baseXp) && rule.baseXp > 0 ? rule.baseXp : null;
}

/**
 * ANISYNCDLE günlük kaydı (`anisyncdle_today_v3_{gün}`) ayrıştırması.
 * Karakter uyuşmazlığında kayıt yok sayılır (sayfa ile aynı kural).
 */
export function parseDleDailyState(
  raw: string | null,
  expectedCharacterId?: string,
): { played: boolean; finished: boolean; won: boolean } {
  const empty = { played: false, finished: false, won: false };
  if (!raw) return empty;
  try {
    const parsed = JSON.parse(raw) as {
      characterId?: unknown;
      guesses?: unknown;
      isCorrect?: unknown;
      isGameOver?: unknown;
    };
    if (!Array.isArray(parsed.guesses)) return empty;
    if (
      expectedCharacterId &&
      typeof parsed.characterId === 'string' &&
      parsed.characterId !== expectedCharacterId
    ) {
      return empty;
    }
    const won = parsed.isCorrect === true;
    const finished = won || parsed.isGameOver === true;
    return { played: parsed.guesses.length > 0, finished, won };
  } catch {
    return empty;
  }
}

/**
 * Misafir anket oyu kaydı (`anisync_daily_poll_{id}`): yalnızca bugünün
 * geçerli kaydı oy sayılır. Okuma/doğrulama kuralı tek kaynaktan gelir
 * (`readGuestPollVote`); tarih ve `optionId` birlikte doğrulanır.
 */
export function parseGuestPollVote(raw: string | null, todayLocalDate: string): boolean {
  return readGuestPollVote(raw, todayLocalDate) !== null;
}

/** Pazartesi=0 … Pazar=6 (weekly store / DailyModalManager ile aynı). */
function getTodayIndex(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

/** Panel küçültme tercihi (bu cihazda kalıcı; varsayılan açık). */
export const DAILY_QUESTS_COLLAPSED_KEY = 'anisync_daily_quests_collapsed';

export function readDailyQuestsCollapsed(
  storage: Pick<Storage, 'getItem'> = localStorage,
): boolean {
  try {
    return storage.getItem(DAILY_QUESTS_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeDailyQuestsCollapsed(
  collapsed: boolean,
  storage: Pick<Storage, 'setItem'> = localStorage,
): void {
  try {
    storage.setItem(DAILY_QUESTS_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Depolama kapalıysa tercih oturumluk kalır.
  }
}

const QUEST_META: Record<DailyQuestId, { titleKey: string; descKey: string; icon: LucideIcon }> = {
  poll: { titleKey: 'ret_poll_title', descKey: 'ret_poll_desc', icon: Flame },
  challenge: { titleKey: 'ret_challenge_title', descKey: 'ret_challenge_desc', icon: Swords },
  music: { titleKey: 'ret_music_title', descKey: 'ret_music_desc', icon: Music },
  dle: { titleKey: 'ret_dle_title', descKey: 'ret_dle_desc', icon: Gamepad2 },
};

export interface DailyQuestsPanelProps {
  /** Home'un mevcut anket modalını açar (DailyModalManager akışına dokunmaz). */
  onOpenPoll: () => void;
  /** Home'un mevcut meydan okuma modalını bugünün günüyle açar. */
  onOpenChallenge: () => void;
  /** Anket modalı kapanınca artırılır; oy durumu yeniden kontrol edilir. */
  refreshKey?: number;
}

export const DailyQuestsPanel = ({ onOpenPoll, onOpenChallenge, refreshKey = 0 }: DailyQuestsPanelProps) => {
  const { t } = useAppTranslation();
  const navigate = useNavigate();
  const headingId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const bodyId = `${headingId}-body`;
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem(DAILY_QUESTS_COLLAPSED_KEY);
      if (stored !== null) return stored === '1';
    } catch {
      // Depolama kapalıysa aşağıdaki görünürlük varsayılanına düşülür.
    }
    // Tercih yoksa: mobilde özet şerit (daraltılmış), masaüstünde açık.
    return typeof window !== 'undefined' && window.innerWidth < 1024;
  });
  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      writeDailyQuestsCollapsed(next);
      return next;
    });
  };
  const currentUser = useCurrentUser();
  const activePoll = useActivePoll();
  const uid = currentUser?.uid ?? null;
  const pollId = (activePoll as { id?: string } | null)?.id ?? null;

  // --- Anket oy durumu (kayıtlı: Firestore, misafir: yerel kayıt) ---
  const [pollVoted, setPollVoted] = useState(false);
  const checkPollVote = useCallback(async () => {
    void refreshKey; // bağımlılık: modal kapanışında yeniden kontrol
    if (!pollId) {
      setPollVoted(false);
      return;
    }
    try {
      if (uid) {
        const snap = await getDoc(doc(db, `polls/${pollId}/votes/${uid}`));
        setPollVoted(snap.exists());
      } else {
        setPollVoted(
          parseGuestPollVote(
            localStorage.getItem(`anisync_daily_poll_${pollId}`),
            new Date().toLocaleDateString(),
          ),
        );
      }
    } catch {
      setPollVoted(false);
    }
  }, [pollId, uid, refreshKey]);

  useEffect(() => {
    void checkPollVote();
  }, [checkPollVote]);

  // DailyModalManager kendi anket örneğini açmışsa kapanışta focus değişir;
  // panel dönüşte durumu tazeler.
  useEffect(() => {
    const onFocus = () => void checkPollVote();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [checkPollVote]);

  // --- Meydan okuma (bugünün günü) + ayrı meydan okuma XP toplamı ---
  const { getDayProgress, totalChallengeXp } = useWeeklyChallengeStore();
  const challengeProgress = getDayProgress(getTodayIndex());

  // --- Günün Şarkısı (müzik quiz günlük modu) ---
  const musicCompleted = useQuizStore((s) => s.dailyCompleted);
  const musicPlayed = useQuizStore((s) => s.dailyGuesses.length > 0);

  // --- XP defteri toplamları (görüntüleme amaçlı; panel XP yazmaz) ---
  const snapshot = useXpStore(selectActiveSnapshot);
  const todayKey = getDailyDateKey();
  const todayXp = dayXp(snapshot, todayKey);

  // --- ANISYNCDLE günlük durumu + gerçek ödül türetmesi ---
  // Zorluk çarpanı ve kayıp XP'si xp.ts baseAmount kurallarıyla aynıdır.
  const dleCharacter = useMemo(() => {
    try {
      return getDailyCharacter();
    } catch {
      return null;
    }
  }, [todayKey]);

  const dleState = useMemo(
    () =>
      parseDleDailyState(
        (() => {
          try {
            return localStorage.getItem(`anisyncdle_today_v3_${todayKey}`);
          } catch {
            return null;
          }
        })(),
        dleCharacter?.id,
      ),
    [todayKey, dleCharacter?.id, refreshKey],
  );

  const dleWinXp = useMemo(() => {
    const base = xpRuleBaseXp('game_finish');
    if (!base || !dleCharacter) return null;
    const multiplier = DIFFICULTY_XP_MULTIPLIER[dleCharacter.difficulty];
    return multiplier ? Math.round(base * multiplier) : null;
  }, [dleCharacter]);

  const dleFinishXp = useMemo(() => {
    const base = xpRuleBaseXp('game_finish');
    return base ? Math.max(5, Math.round(base * 0.25)) : null;
  }, []);

  const { quests, doneCount, totalCount, allDone, panelRewardXp } = deriveDailyQuests({
    poll: {
      available: !!pollId,
      voted: pollVoted,
      rewardXp: xpRuleBaseXp('poll_vote'),
    },
    challenge: {
      completed: challengeProgress.completed,
      total: challengeProgress.total,
      isFullyDone: challengeProgress.isFullyDone,
    },
    music: { completed: musicCompleted, played: musicPlayed },
    dle: {
      finished: dleState.finished,
      played: dleState.played,
      winXp: dleWinXp,
      finishXp: dleFinishXp,
    },
    panelRewardXp: xpRuleBaseXp('daily_panel'),
  });

  const openQuest = (id: DailyQuestId) => {
    if (id === 'poll') onOpenPoll();
    else if (id === 'challenge') onOpenChallenge();
    else if (id === 'music') navigate('/music-quiz');
    else navigate('/dle');
  };

  const progressText = t('ret_panel_progress', { done: doneCount, total: totalCount });
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <section
      aria-labelledby={headingId}
      className="bg-black p-4 md:p-5 border-2 border-white neo-shadow-white"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2
          id={headingId}
          className="font-black text-white text-sm uppercase tracking-widest flex items-center gap-2"
        >
          <Sparkles size={18} className="text-amber-400 shrink-0" strokeWidth={2.5} aria-hidden="true" />
          {t('ret_panel_title')}
        </h2>
        <span className="text-[11px] font-black uppercase tracking-widest text-amber-400 shrink-0">
          {progressText}
        </span>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          aria-label={collapsed ? t('ret_expand') : t('ret_collapse')}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center border-2 border-white/40 text-white transition-colors hover:border-amber-400 cursor-pointer"
        >
          {collapsed ? (
            <ChevronDown size={18} strokeWidth={3} aria-hidden="true" />
          ) : (
            <ChevronUp size={18} strokeWidth={3} aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={totalCount}
        aria-valuenow={doneCount}
        aria-label={progressText}
        className="h-2 w-full bg-neutral-900 border border-white/20 mb-4 overflow-hidden"
      >
        <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${percent}%` }} />
      </div>

      <div id={bodyId} hidden={collapsed}>
      <ul className="space-y-2">
        {quests.map((quest) => {
          const meta = QUEST_META[quest.id];
          const Icon = meta.icon;
          const title = t(meta.titleKey);
          const status = quest.done ? t('ret_status_done') : t('ret_status_pending');
          const desc =
            quest.id === 'challenge'
              ? t(meta.descKey, { total: quest.progress?.total ?? 0 })
              : t(meta.descKey);
          return (
            <li key={quest.id}>
              <button
                type="button"
                onClick={() => openQuest(quest.id)}
                aria-label={t('ret_quest_aria', { title, status })}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 border-2 text-left transition-colors cursor-pointer ${
                  quest.done
                    ? 'border-emerald-400 bg-emerald-950/40 hover:bg-emerald-950/70'
                    : 'border-white/30 bg-neutral-950 hover:border-white hover:bg-neutral-900'
                }`}
              >
                <span
                  className={`w-9 h-9 shrink-0 border flex items-center justify-center ${
                    quest.done ? 'border-emerald-400 text-emerald-400' : 'border-white/40 text-white'
                  }`}
                  aria-hidden="true"
                >
                  <Icon size={17} strokeWidth={2.5} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-black text-white text-sm uppercase tracking-wide">{title}</span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest ${
                        quest.done ? 'text-emerald-400' : 'text-neutral-400'
                      }`}
                    >
                      {quest.done ? (
                        <CheckCircle2 size={13} strokeWidth={3} aria-hidden="true" />
                      ) : (
                        <Circle size={13} strokeWidth={3} aria-hidden="true" />
                      )}
                      {status}
                    </span>
                  </span>
                  <span className="block text-xs font-bold text-neutral-400 mt-0.5">{desc}</span>
                  {quest.id === 'challenge' && quest.progress && (
                    <span className="block text-[11px] font-black uppercase tracking-widest text-rose-300 mt-0.5">
                      {t('ret_progress_count', { done: quest.progress.done, total: quest.progress.total })}
                    </span>
                  )}
                  {quest.played && !quest.done && (
                    <span className="block text-[11px] font-black uppercase tracking-widest text-amber-300 mt-0.5">
                      {t('ret_status_played')}
                    </span>
                  )}
                  {quest.id === 'poll' && quest.rewardXp != null && (
                    <span className="block text-[11px] font-black uppercase tracking-widest text-amber-300 mt-0.5">
                      {t('ret_reward_xp', { xp: quest.rewardXp })}
                    </span>
                  )}
                  {quest.id === 'challenge' && (
                    <span className="block text-[11px] font-bold text-neutral-300 mt-0.5">
                      {t('ret_reward_challenge')}
                    </span>
                  )}
                  {quest.id === 'dle' && quest.winXp != null && quest.finishXp != null && (
                    <span className="block text-[11px] font-black uppercase tracking-widest text-amber-300 mt-0.5">
                      {t('ret_reward_dle', { win: quest.winXp, lose: quest.finishXp })}
                    </span>
                  )}
                </span>
                {!quest.done && (
                  <span className="shrink-0 flex items-center gap-1 text-[11px] font-black uppercase tracking-widest text-white">
                    {quest.id === 'poll' || quest.id === 'challenge' ? t('ret_action_open') : t('ret_action_play')}
                    <ChevronRight size={16} strokeWidth={3} aria-hidden="true" />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {allDone && (
        <div aria-live="polite" className="mt-4 border-2 border-emerald-400 bg-emerald-950/40 p-3">
          <p className="flex items-center gap-2 font-black text-emerald-300 text-sm uppercase tracking-widest">
            <CheckCircle2 size={18} strokeWidth={2.5} aria-hidden="true" />
            {t('ret_all_done_title')}
          </p>
          {panelRewardXp != null && (
            <p className="text-xs font-black uppercase tracking-widest text-amber-300 mt-1.5">
              {t('ret_all_done_panel_xp', { xp: panelRewardXp })}
            </p>
          )}
          <p className="text-xs font-bold text-neutral-200 mt-1.5">
            {t('ret_summary_total_xp', { xp: snapshot.totalXp })}
            {' · '}
            {t('ret_summary_today_xp', { xp: todayXp })}
          </p>
          <p className="text-[11px] font-bold text-neutral-400 mt-0.5">
            {t('ret_summary_challenge_xp', { xp: totalChallengeXp })}
          </p>
        </div>
      )}

      {!currentUser && (
        <p className="mt-3 text-[11px] font-bold text-neutral-400 leading-relaxed">
          {t('ret_guest_note')}
        </p>
      )}
      </div>
    </section>
  );
};
