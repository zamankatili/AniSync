import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { 
  WEEKLY_50_CHALLENGE_BANK, 
  WEEK_DAYS_CONFIG, 
  ChallengeQuestion, 
  DayMetadata 
} from '../data/weeklyChallengeBank';
import { diffDayKeys, getLocalDayKey } from '../lib/dayKey';
import { useXpStore } from './useXpStore';
import { PROGRESS_EVENTS, trackEvent } from '../lib/analytics';

export interface UserAnswerRecord {
  questionId: string;
  selectedOptionId: string;
  isCorrect?: boolean;
  answeredAt: string;
}

export interface ChallengeBadge {
  id: string;
  title: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
  category: string;
}

/** Geçmiş `totalChallengeXp` havuzunun ana deftere tek seferlik taşındığını işaretler. */
export const WEEKLY_XP_MIGRATION_FLAG_KEY = 'anisync_weekly_challenge_xp_migrated_v1';
export const WEEKLY_XP_MIGRATION_LEDGER_KEY = 'weekly_challenge_migration:v1';

export interface WeeklyXpMigrationResult {
  /** Ana deftere bu çağrıda gerçekten yazılan XP. */
  amount: number;
  /** Göç daha önce yapılmış mıydı (localStorage bayrağı). */
  alreadyMigrated: boolean;
}

/**
 * Geçmiş meydan okuma XP'sini ana XP defterine tek seferlik taşır.
 *
 * İki katmanlı koruma: localStorage bayrağı çağrıyı bir kez işletir; ana
 * defterdeki tek anahtar (`weekly_challenge_migration:v1`) bayrak silinse
 * bile ikinci ödemeyi engeller. Taşıma sonrası `totalChallengeXp` sıfırlanır
 * (persist şeması aynen korunur); yeni kazançlar hem görüntüleme toplamını
 * hem ana defteri besler.
 */
export function migrateLegacyWeeklyXpOnce(): WeeklyXpMigrationResult {
  let alreadyMigrated = false;
  try {
    alreadyMigrated = !!localStorage.getItem(WEEKLY_XP_MIGRATION_FLAG_KEY);
  } catch {
    /* depolama yoksa defter anahtarı koruması yeterli */
  }
  if (alreadyMigrated) return { amount: 0, alreadyMigrated: true };

  const state = useWeeklyChallengeStore.getState();
  const legacyRaw = Math.floor(Number(state.totalChallengeXp));
  const legacy = Number.isFinite(legacyRaw) && legacyRaw > 0 ? legacyRaw : 0;

  let awarded = 0;
  if (legacy > 0) {
    awarded = useXpStore.getState().creditXp({
      key: WEEKLY_XP_MIGRATION_LEDGER_KEY,
      amount: legacy,
      day: getLocalDayKey(),
      action: 'quiz_finish',
    }).awarded;
  }

  try {
    localStorage.setItem(
      WEEKLY_XP_MIGRATION_FLAG_KEY,
      JSON.stringify({ amount: legacy, awarded, at: Date.now() }),
    );
  } catch {
    /* bayrak yazılamazsa defter anahtarı yine de tekrarı engeller */
  }
  if (useWeeklyChallengeStore.getState().totalChallengeXp !== 0) {
    useWeeklyChallengeStore.setState({ totalChallengeXp: 0 });
  }
  return { amount: awarded, alreadyMigrated: false };
}

interface WeeklyChallengeState {
  // Answers mapped by questionId
  answers: Record<string, UserAnswerRecord>;
  
  // Selected day index to view/play (0-7: 0:Pzt ... 6:Paz, 7:Final)
  selectedDayIndex: number;

  // User streak (days where all 6 questions were answered)
  streakDays: number;
  lastCompletedDateStr: string | null;

  // Earned total XP from challenge (görüntüleme toplamı; kalıcı para birimi değil)
  totalChallengeXp: number;

  // Actions
  selectDay: (dayIndex: number) => void;
  answerQuestion: (questionId: string, optionId: string) => { isCorrect?: boolean; xpEarned: number; isFirstAnswer: boolean };
  isQuestionAnswered: (questionId: string) => boolean;
  getUserAnswer: (questionId: string) => UserAnswerRecord | undefined;
  
  // Day-level getters
  getDayQuestions: (dayIndex?: number) => ChallengeQuestion[];
  isDayCompleted: (dayIndex: number) => boolean;
  getDayProgress: (dayIndex: number) => { completed: number; total: number; percent: number; isFullyDone: boolean };
  
  // Overall week-level getters
  getOverallProgress: () => {
    completedCount: number;
    totalCount: number;
    percent: number;
    completedDaysCount: number;
    isGrandMaster: boolean;
  };

  // Badge list
  getBadges: () => ChallengeBadge[];

  /** Geçmiş havuzu ana deftere taşır (tek seferlik; bkz. `migrateLegacyWeeklyXpOnce`). */
  migrateLegacyChallengeXp: () => WeeklyXpMigrationResult;

  // Reset or clear
  resetProgress: () => void;
}

export const useWeeklyChallengeStore = create<WeeklyChallengeState>()(
  persist(
    (set, get) => {
      // Calculate default day based on current date
      const getTodayIndex = () => {
        const jsDay = new Date().getDay();
        return jsDay === 0 ? 6 : jsDay - 1;
      };

      return {
        answers: {},
        selectedDayIndex: getTodayIndex(),
        streakDays: 0,
        lastCompletedDateStr: null,
        totalChallengeXp: 0,

        selectDay: (dayIndex: number) => {
          if (dayIndex >= 0 && dayIndex <= 7) {
            set({ selectedDayIndex: dayIndex });
          }
        },

        answerQuestion: (questionId: string, optionId: string) => {
          // Geçmiş havuz bu etkileşimden önce ana deftere taşınmış olur.
          migrateLegacyWeeklyXpOnce();
          const state = get();
          const isFirstAnswer = !state.answers[questionId];
          const question = WEEKLY_50_CHALLENGE_BANK.find(q => q.id === questionId);

          if (!question) {
            return { isCorrect: false, xpEarned: 0, isFirstAnswer: false };
          }

          const chosenOption = question.options.find(o => o.id === optionId);
          let isCorrect: boolean | undefined = undefined;
          let xpEarned = 10; // Default +10 XP for participating in question

          if (!question.isOpinionPoll) {
            isCorrect = chosenOption?.isCorrect === true;
            if (isCorrect) {
              xpEarned = 15; // Bonus for correct knowledge
            }
          }

          const now = new Date();
          const todayKey = getLocalDayKey(now);

          // Record answer
          const updatedAnswers = {
            ...state.answers,
            [questionId]: {
              questionId,
              selectedOptionId: optionId,
              isCorrect,
              answeredAt: now.toISOString()
            }
          };

          // Check if today's day questions are fully completed with this answer
          let newStreak = state.streakDays;
          let newLastCompletedDate = state.lastCompletedDateStr;

          const dayQuestions = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === question.dayIndex);
          const allDayAnswered = dayQuestions.every(q => updatedAnswers[q.id] !== undefined);
          // Bu cevap günü ilk kez tamamlıyorsa ölçüm olayı atılır; bonus
          // koşulundan (günde bir kez) bağımsız, gerçek tamamlanmayı sayar.
          const dayJustCompleted = allDayAnswered
            && !dayQuestions.every(q => state.answers[q.id] !== undefined);

          if (allDayAnswered && state.lastCompletedDateStr !== todayKey) {
            // Seri yalnız ardışık günlerde büyür; tek kaçırılan gün dondurma
            // hakkıyla köprülenebilir (03 §5.7.1); ara daha uzunsa 1'den başlar.
            const gapDays = state.lastCompletedDateStr
              ? diffDayKeys(state.lastCompletedDateStr, todayKey)
              : Number.NaN;
            if (gapDays === 2) {
              const bridge = useXpStore.getState().bridgeStreakGap({
                lastDayKey: state.lastCompletedDateStr,
                todayKey,
              });
              newStreak = bridge.bridged ? (state.streakDays || 0) + 1 : 1;
            } else if (gapDays === 1) {
              newStreak = (state.streakDays || 0) + 1;
            } else {
              newStreak = 1;
            }
            newLastCompletedDate = todayKey;
            xpEarned += 50; // Daily set completion bonus
          }

          set({
            answers: updatedAnswers,
            totalChallengeXp: state.totalChallengeXp + (isFirstAnswer ? xpEarned : 0),
            streakDays: newStreak,
            lastCompletedDateStr: newLastCompletedDate
          });

          if (isFirstAnswer) {
            trackEvent(PROGRESS_EVENTS.WEEKLY_ANSWERED, {
              result: isCorrect === undefined ? 'opinion' : isCorrect ? 'correct' : 'incorrect',
              count: xpEarned,
            });
          }
          if (dayJustCompleted) {
            trackEvent(PROGRESS_EVENTS.WEEKLY_DAY_COMPLETE, {
              mode: String(question.dayIndex),
              count: Object.keys(updatedAnswers).length,
            });
          }

          // Tek defter: kazanç ana XP defterine de yazılır (idempotent anahtar).
          if (isFirstAnswer && xpEarned > 0) {
            useXpStore.getState().creditXp({
              key: `weekly_challenge:q:${questionId}`,
              amount: xpEarned,
              day: todayKey,
              action: 'quiz_finish',
            });
          }

          return { isCorrect, xpEarned, isFirstAnswer };
        },

        isQuestionAnswered: (questionId: string) => {
          return !!get().answers[questionId];
        },

        getUserAnswer: (questionId: string) => {
          return get().answers[questionId];
        },

        getDayQuestions: (dayIndex?: number) => {
          const targetIndex = dayIndex !== undefined ? dayIndex : get().selectedDayIndex;
          return WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === targetIndex);
        },

        isDayCompleted: (dayIndex: number) => {
          const answers = get().answers;
          const questions = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === dayIndex);
          if (questions.length === 0) return false;
          return questions.every(q => answers[q.id] !== undefined);
        },

        getDayProgress: (dayIndex: number) => {
          const answers = get().answers;
          const questions = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === dayIndex);
          const total = questions.length;
          const completed = questions.filter(q => answers[q.id] !== undefined).length;
          const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
          return {
            completed,
            total,
            percent,
            isFullyDone: total > 0 && completed === total
          };
        },

        getOverallProgress: () => {
          const answers = get().answers;
          const totalCount = 50;
          const completedCount = Object.keys(answers).length;
          const percent = Math.min(100, Math.round((completedCount / totalCount) * 100));

          // Check how many of the 8 stages (0-7) are completed
          let completedDaysCount = 0;
          for (let i = 0; i < 8; i++) {
            const dayQs = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === i);
            if (dayQs.length > 0 && dayQs.every(q => answers[q.id] !== undefined)) {
              completedDaysCount++;
            }
          }

          return {
            completedCount,
            totalCount,
            percent,
            completedDaysCount,
            isGrandMaster: completedCount >= 50
          };
        },

        getBadges: () => {
          const { answers, streakDays } = get();
          const answeredCount = Object.keys(answers).length;

          // Check specific days
          const isMonDone = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === 0).every(q => answers[q.id]);
          const isTueDone = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === 1).every(q => answers[q.id]);
          const isFinaleDone = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === 7).every(q => answers[q.id]);
          const isAnyDayDone = [0, 1, 2, 3, 4, 5, 6, 7].some((dayIndex) => {
            const dayQs = WEEKLY_50_CHALLENGE_BANK.filter(q => q.dayIndex === dayIndex);
            return dayQs.length > 0 && dayQs.every(q => answers[q.id]);
          });

          return [
            {
              id: 'first_question',
              title: 'İlk Kıvılcım',
              description: 'Meydan okuma döngüsünde ilk sorunu yanıtla',
              icon: '⚡',
              unlocked: answeredCount >= 1,
              category: 'Başlangıç'
            },
            {
              id: 'daily_set',
              title: 'Gün Fatihi',
              description: 'Günün 6 soruluk meydan okumasını eksiksiz bitir',
              icon: '🛡️',
              unlocked: isAnyDayDone,
              category: 'Günlük'
            },
            {
              id: 'shounen_master',
              title: 'Güç Şampiyonu',
              description: 'Pazartesi Shounen etabının 6 sorusunu tamamla',
              icon: '🔥',
              unlocked: isMonDone,
              category: 'Tür Uzmanı'
            },
            {
              id: 'seinen_tactician',
              title: 'Zihin Taktisyeni',
              description: 'Salı Seinen etabının 6 sorusunu tamamla',
              icon: '🧠',
              unlocked: isTueDone,
              category: 'Tür Uzmanı'
            },
            {
              id: 'streak_3',
              title: 'Alevli Seri',
              description: 'En az 3 günlük seri elde et',
              icon: '🔥',
              unlocked: streakDays >= 3,
              category: 'İstikrar'
            },
            {
              id: 'half_way',
              title: 'Yarı Yol Otakusu',
              description: '50 sorunun 25\'ini başarıyla tamamla',
              icon: '⚔️',
              unlocked: answeredCount >= 25,
              category: 'İlerleme'
            },
            {
              id: 'fifty_legend',
              title: '50 Soruluk Efsane',
              description: 'Haftalık havuzun 50 sorusunun tamamını tamamla!',
              icon: '👑',
              unlocked: answeredCount >= 50,
              category: 'Efsane'
            }
          ];
        },

        migrateLegacyChallengeXp: () => migrateLegacyWeeklyXpOnce(),

        resetProgress: () => {
          set({
            answers: {},
            totalChallengeXp: 0,
            streakDays: 0,
            lastCompletedDateStr: null
          });
        }
      };
    },
    {
      name: 'anisync_weekly_challenge_v2',
      onRehydrateStorage: () => () => {
        // Depolama geri yüklenince geçmiş havuzu bir kez ana deftere taşı.
        // Mikro görev: store kurulumu bitmeden setState çağrılmaz.
        queueMicrotask(() => {
          try {
            migrateLegacyWeeklyXpOnce();
          } catch {
            /* açılış akışını göç hatası bozmasın */
          }
        });
      }
    }
  )
);
