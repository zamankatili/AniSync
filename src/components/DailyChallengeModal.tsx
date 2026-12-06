import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  X, CheckCircle2, ChevronRight,
  Share2, Flame, Trophy, ArrowRight
} from 'lucide-react';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { WEEK_DAYS_CONFIG, ChallengeQuestion } from '../data/weeklyChallengeBank';
import { useToastStore } from '../store/useToastStore';
import { useAppStore } from '../context/AppStore';
import { cn } from '../lib/utils';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useAppTranslation } from '../hooks/useAppTranslation';
import {
  localizeDayName,
  localizeDayTheme,
  getLocalizedQuestionText,
  getLocalizedExplanationText,
  getLocalizedOptionText,
  getLocalizedCategory,
} from '../lib/weeklyChallengeLocalization';
import { useModalStore } from '../store/useModalStore';
import { streakMilestone } from '../lib/gameDevC';

interface DailyChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyChallengeModal: React.FC<DailyChallengeModalProps> = ({ isOpen, onClose }) => {
  const navigate = useNavigate();
  const { addToast } = useToastStore();
  const { addForumPost, userProfile, currentUser } = useAppStore();
  const { t } = useAppTranslation();

  const {
    selectedDayIndex,
    getDayQuestions,
    answers,
    answerQuestion,
    getDayProgress,
    getOverallProgress,
    streakDays,
    totalChallengeXp,
  } = useWeeklyChallengeStore();

  // Active question index within selected day
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [showResult, setShowResult] = useState(false);

  // Açılış/gün değişiminde durumu sıfırla; gün zaten bittiyse sonuç ekranını aç.
  useEffect(() => {
    if (!isOpen) return;
    setCurrentIndex(0);
    setSelectedOptionId(null);
    setShowResult(getDayProgress(selectedDayIndex).isFullyDone);
  }, [isOpen, selectedDayIndex, getDayProgress]);

  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: isOpen, onClose });

  // Odak zinciri (MusicQuiz deseni): Confirm sonrası seçenekler disabled
  // olunca odak body'ye düşmemeli — Next'e, sonraki soruda başlığa, sonuçta
  // sonuç başlığına taşınır. Açılışta panel odağı korunur (ilk anahtar yazılır).
  const nextButtonRef = useRef<HTMLButtonElement | null>(null);
  const questionHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const focusKeyRef = useRef('');
  const wasOpenRef = useRef(false);
  const focusQuestionId = getDayQuestions(selectedDayIndex)[currentIndex]?.id;
  const focusAnswered = !!answers[focusQuestionId ?? ''];
  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    const key = `${focusQuestionId ?? ''}:${focusAnswered}:${showResult}`;
    if (!wasOpenRef.current || !focusKeyRef.current) {
      wasOpenRef.current = true;
      focusKeyRef.current = key;
      return;
    }
    if (focusKeyRef.current === key) return;
    focusKeyRef.current = key;
    if (showResult) resultHeadingRef.current?.focus();
    else if (focusAnswered) nextButtonRef.current?.focus();
    else questionHeadingRef.current?.focus();
  }, [isOpen, focusQuestionId, focusAnswered, showResult]);

  // Merkezi modal kaydına kendini yazdır (bkz. DailyPollModal).
  useEffect(() => {
    if (!isOpen) return;
    useModalStore.getState().open('dailyChallenge');
    return () => {
      useModalStore.getState().close('dailyChallenge');
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const dayQuestions = getDayQuestions(selectedDayIndex);
  const dayConfig = WEEK_DAYS_CONFIG.find(d => d.dayIndex === selectedDayIndex) || WEEK_DAYS_CONFIG[0];
  const dayProgress = getDayProgress(selectedDayIndex);
  const overall = getOverallProgress();
  const milestone = streakMilestone(streakDays);

  const currentQuestion: ChallengeQuestion | undefined = dayQuestions[currentIndex] || dayQuestions[0];
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined;
  const isAnswered = !!currentAnswer;

  const handleSelectOption = (optId: string) => {
    if (isAnswered) return;
    setSelectedOptionId(optId);
  };

  const handleConfirmAnswer = () => {
    if (!selectedOptionId || !currentQuestion || isAnswered) return;

    const res = answerQuestion(currentQuestion.id, selectedOptionId);
    if (!currentQuestion.isOpinionPoll) {
      if (res.isCorrect) {
        addToast(t('challenge_correct_xp', { xp: res.xpEarned }), 'success');
      } else {
        addToast(t('challenge_wrong_answer'), 'info');
      }
    } else {
      addToast(t('challenge_saved_xp', { xp: res.xpEarned }), 'success');
    }
  };

  const handleNextQuestion = () => {
    if (currentIndex < dayQuestions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      setSelectedOptionId(null);
    } else {
      setShowResult(true);
    }
  };

  const handleShareResult = async () => {
    try {
      await addForumPost({
        title: t('challenge_share_post_title', { day: localizeDayName(dayConfig.id, dayConfig.name) }),
        content: t('challenge_share_post_content', {
          theme: localizeDayTheme(dayConfig.id, dayConfig.theme),
          xp: totalChallengeXp,
        }),
        likes: 0,
        replies: 0,
        category: 'Discussion',
        type: 'discussion'
      });
    } catch {
      addToast(t('share_failed'), 'error');
      return;
    }
    if (currentUser) {
      addToast(t('challenge_shared_feed_toast'), 'success');
    } else {
      addToast(t('share_guest_local_note'), 'info');
    }
  };

  const handleOpenFullPage = () => {
    onClose();
    navigate('/challenge');
  };

  return (
    <div onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
      <div ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="daily-challenge-title" className="w-full max-w-xl bg-white border-4 border-black neo-shadow flex flex-col max-h-[92vh] overflow-hidden outline-none">
        
        {/* Header */}
        <div className="p-3.5 bg-neutral-950 text-white border-b-4 border-black flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-amber-400 text-black border border-black flex items-center justify-center font-black">
              <Flame size={18} strokeWidth={2.5} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span id="daily-challenge-title" className="font-black text-xs uppercase text-amber-400">
                  {t('challenge_day_quiz_title', { day: localizeDayName(dayConfig.id, dayConfig.name).toUpperCase() })}
                </span>
                <span className="bg-rose-600 text-white font-black text-[9px] px-1.5 py-0.2 border border-white">
                  {t('challenge_daily_6')}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400 font-bold uppercase truncate">
                {t('challenge_theme_cycle', { theme: localizeDayTheme(dayConfig.id, dayConfig.theme), done: overall.completedCount })}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('close_label')}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 flex flex-col justify-between">
          {!showResult && currentQuestion ? (
            <div className="space-y-4">
              
              {/* Progress Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-black uppercase text-black">
                  <span>{t('challenge_question_counter', { current: currentIndex + 1, total: dayQuestions.length })}</span>
                  <span className="text-rose-600 font-mono">{t('challenge_total_xp', { xp: totalChallengeXp })}</span>
                </div>
                <div role="progressbar" aria-valuemin={0} aria-valuemax={dayQuestions.length} aria-valuenow={currentIndex + 1} aria-label={t('challenge_question_counter', { current: currentIndex + 1, total: dayQuestions.length })} className="w-full bg-neutral-200 h-3 border-2 border-black overflow-hidden p-0.5">
                  <div 
                    className="bg-amber-400 h-full transition-all duration-300" 
                    style={{ width: `${((currentIndex + 1) / dayQuestions.length) * 100}%` }}
                  />
                </div>
              </div>

              {/* Category Pill */}
              <div className="flex items-center gap-2">
                <span className="bg-black text-white px-2 py-0.5 text-[10px] font-black uppercase border border-black">
                  {getLocalizedCategory(currentQuestion.category)}
                </span>
                <span className="text-[10px] font-bold text-neutral-500 uppercase">
                  {currentQuestion.isOpinionPoll ? t('challenge_opinion_poll') : t('challenge_knowledge_quiz')}
                </span>
              </div>

              {/* Question Statement */}
              <h3 ref={questionHeadingRef} tabIndex={-1} className="text-base sm:text-lg font-black text-black uppercase leading-snug tracking-tight outline-none">
                {getLocalizedQuestionText(currentQuestion)}
              </h3>

              {/* Options List */}
              <div className="space-y-2.5 pt-1">
                {(() => {
                  const effectiveChosen = currentAnswer?.selectedOptionId || selectedOptionId;
                  return currentQuestion.options.map((option, optionIndex) => {
                    const isSelected = effectiveChosen === option.id;

                    let optionStyle = "bg-neutral-50 hover:bg-neutral-100 text-black border-black";
                    if (isSelected && !isAnswered) {
                      optionStyle = "bg-amber-400 text-black border-black neo-shadow";
                    } else if (isAnswered) {
                      if (!currentQuestion.isOpinionPoll) {
                        if (option.isCorrect) {
                          optionStyle = "bg-emerald-400 text-black border-black font-black";
                        } else if (isSelected && !option.isCorrect) {
                          optionStyle = "bg-rose-500 text-white border-black font-black";
                        } else {
                          optionStyle = "bg-neutral-100 text-neutral-500 border-neutral-300 opacity-60";
                        }
                      } else {
                        optionStyle = isSelected ? "bg-amber-400 text-black border-black" : "bg-neutral-50 text-neutral-600";
                      }
                    }

                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={isSelected}
                        disabled={isAnswered}
                        onClick={() => handleSelectOption(option.id)}
                        className={cn(
                          "w-full min-h-[44px] p-3 border-2 text-left font-black text-xs uppercase flex items-center justify-between transition-all cursor-pointer shadow-[2px_2px_0px_0px_#000] relative overflow-hidden",
                          optionStyle
                        )}
                      >
                        <div className="flex items-center gap-2 relative z-10">
                          <span className="w-5 h-5 rounded-none border border-black bg-white text-black flex items-center justify-center text-[10px] font-mono shrink-0 font-bold">
                            {option.id.charAt(0).toUpperCase()}
                          </span>
                          <span>{getLocalizedOptionText(currentQuestion.id, optionIndex, option.text)}</span>
                        </div>

                        <div className="flex items-center gap-2 relative z-10 shrink-0 font-mono text-xs">
                          {isAnswered && !currentQuestion.isOpinionPoll && option.isCorrect && (
                            <CheckCircle2 size={16} className="text-black shrink-0" />
                          )}
                        </div>
                      </button>
                    );
                  });
                })()}
              </div>

              {/* Explanation Box when Answered */}
              {isAnswered && currentQuestion.explanation && (
                <div className="p-3 bg-amber-50 border-2 border-black text-xs font-bold text-neutral-900 leading-relaxed animate-in fade-in">
                  <span className="font-black text-black uppercase block mb-0.5">
                    {t('challenge_explanation_label')}
                  </span>
                  {getLocalizedExplanationText(currentQuestion)}
                </div>
              )}
            </div>
          ) : (
            /* Completed Result Screen */
            <div className="py-6 text-center space-y-4">
              <div className="w-16 h-16 bg-amber-400 text-black border-4 border-black flex items-center justify-center mx-auto neo-shadow">
                <Trophy size={32} strokeWidth={2.5} />
              </div>

              <div>
                <span className="bg-black text-amber-400 text-[10px] font-black uppercase px-2 py-0.5 border border-black">
                  {t('challenge_day_completed_badge')}
                </span>
                <h3 ref={resultHeadingRef} tabIndex={-1} className="text-2xl font-black text-black uppercase tracking-tight mt-1 outline-none">
                  {t('challenge_great_job', { name: userProfile.name })}
                </h3>
                <p className="text-xs text-neutral-600 font-bold max-w-sm mx-auto uppercase mt-1">
                  {t('challenge_day_done_desc', { day: localizeDayName(dayConfig.id, dayConfig.name), done: overall.completedCount })}
                </p>
              </div>

              {/* Score Card */}
              <div className="bg-neutral-950 border-4 border-black p-4 text-white max-w-xs mx-auto neo-shadow space-y-2">
                <div className="flex justify-between text-xs font-bold uppercase border-b border-white/20 pb-1">
                  <span>{t('challenge_total_xp_label')}</span>
                  <span className="text-amber-400 font-black">+{totalChallengeXp} XP</span>
                </div>
                <div className="flex justify-between text-xs font-bold uppercase border-b border-white/20 pb-1">
                  <span>{t('challenge_daily_streak')}</span>
                  <span className="text-rose-500 font-black">🔥 {t('challenge_days_count', { count: streakDays })}</span>
                </div>
                <div className="flex justify-between text-xs font-bold uppercase">
                  <span>{t('challenge_50_progress')}</span>
                  <span className="text-cyan-400 font-black">%{overall.percent}</span>
                </div>
              </div>

              {streakDays > 0 && (
                <p className="text-[11px] font-black uppercase tracking-wide text-rose-600">
                  {milestone.milestoneReached
                    ? t('gameDevC_challenge_streak_reached')
                    : t('gameDevC_challenge_streak_remaining', { count: milestone.remaining })}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleShareResult}
                  className="min-h-[44px] px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white border-2 border-black font-black text-xs uppercase flex items-center gap-1.5 cursor-pointer neo-shadow"
                >
                  <Share2 size={13} />
                  <span>{t('challenge_share_community')}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenFullPage}
                  className="min-h-[44px] px-4 py-2 bg-amber-400 hover:bg-amber-300 text-black border-2 border-black font-black text-xs uppercase flex items-center gap-1.5 cursor-pointer neo-shadow"
                >
                  <span>{t('challenge_open_all_50')}</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-4 border-t-2 border-black flex items-center justify-between gap-3 mt-4">
            <button
              type="button"
              onClick={handleOpenFullPage}
              className="min-h-[44px] px-2 text-xs font-black uppercase text-neutral-600 hover:text-black flex items-center gap-1 cursor-pointer"
            >
              <span>{t('challenge_see_all_50')}</span> <ArrowRight size={13} />
            </button>

            {showResult ? null : !isAnswered ? (
              <button
                type="button"
                disabled={!selectedOptionId}
                onClick={handleConfirmAnswer}
                className="min-h-[44px] px-5 py-2 bg-amber-400 hover:bg-amber-300 disabled:bg-neutral-200 text-black border-2 border-black font-black text-xs uppercase transition-transform active:translate-y-0.5 cursor-pointer shadow-[2px_2px_0px_0px_#000]"
              >
                {t('challenge_confirm_answer')}
              </button>
            ) : (
              <button
                ref={nextButtonRef}
                type="button"
                onClick={handleNextQuestion}
                className="min-h-[44px] px-5 py-2 bg-rose-600 hover:bg-rose-500 text-white border-2 border-black font-black text-xs uppercase flex items-center gap-1.5 transition-transform active:translate-y-0.5 cursor-pointer neo-shadow"
              >
                <span>{currentIndex < dayQuestions.length - 1 ? t('challenge_next_question') : t('challenge_see_result')}</span>
                <ChevronRight size={14} strokeWidth={3} />
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
