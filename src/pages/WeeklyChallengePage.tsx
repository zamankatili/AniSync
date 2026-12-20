import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PageMeta } from '../components/PageMeta';
import { 
  Flame, Trophy, CheckCircle2, Award, Sparkles, Share2, RotateCcw, 
  HelpCircle, Filter, ChevronRight, Check, AlertCircle, BarChart3, Star, ArrowLeft
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { WEEK_DAYS_CONFIG, WEEKLY_50_CHALLENGE_BANK, ChallengeQuestion } from '../data/weeklyChallengeBank';
import { useToastStore } from '../store/useToastStore';
import { useAppStore } from '../context/AppStore';
import { ChallengeInviteBox } from '../components/ChallengeInviteBox';
import { cn } from '../lib/utils';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useModalStore } from '../store/useModalStore';
import {
  localizeDayName,
  localizeDayTheme,
  localizeDayBadge,
  localizeDayDescription,
  localizeDayCategory,
  localizeDifficulty,
  localizeWeeklyBadgeTitle,
  localizeWeeklyBadgeDescription,
  getLocalizedQuestionText,
  getLocalizedExplanationText,
  getLocalizedOptionText,
  getLocalizedCategory,
  getLocalizedTheme,
} from '../lib/weeklyChallengeLocalization';

export const WeeklyChallengePage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useToastStore();
  const { addForumPost, userProfile, currentUser } = useAppStore();
  const { t } = useAppTranslation();

  const {
    selectedDayIndex,
    selectDay,
    getDayQuestions,
    answers,
    answerQuestion,
    getDayProgress,
    getOverallProgress,
    streakDays,
    totalChallengeXp,
    getBadges,
    resetProgress
  } = useWeeklyChallengeStore();

  const [filterType, setFilterType] = useState<'all' | 'quiz' | 'poll' | 'unanswered'>('all');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const resetPanelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(resetPanelRef, { active: showResetConfirm, onClose: () => setShowResetConfirm(false) });

  // Merkezi modal kaydına kendini yazdır (DailyPollModal self-registration deseni).
  useEffect(() => {
    if (!showResetConfirm) return;
    useModalStore.getState().open('weeklyResetConfirm');
    return () => {
      useModalStore.getState().close('weeklyResetConfirm');
    };
  }, [showResetConfirm]);

  const dayQuestions = getDayQuestions(selectedDayIndex);
  const dayConfig = WEEK_DAYS_CONFIG.find(d => d.dayIndex === selectedDayIndex) || WEEK_DAYS_CONFIG[0];
  const dayProgress = getDayProgress(selectedDayIndex);
  const overall = getOverallProgress();
  const badges = getBadges();

  // Filter questions for the selected day
  const filteredQuestions = dayQuestions.filter(q => {
    const isAnswered = !!answers[q.id];
    if (filterType === 'quiz') return !q.isOpinionPoll;
    if (filterType === 'poll') return q.isOpinionPoll;
    if (filterType === 'unanswered') return !isAnswered;
    return true;
  });

  const handleSelectOption = (question: ChallengeQuestion, optId: string) => {
    if (answers[question.id]) return; // already answered
    const res = answerQuestion(question.id, optId);

    if (!question.isOpinionPoll) {
      if (res.isCorrect) {
        addToast(t('challenge_correct_xp_streak', { xp: res.xpEarned }), 'success');
      } else {
        addToast(t('challenge_wrong_answer_note'), 'info');
      }
    } else {
      if (currentUser) addToast(t('challenge_saved_community', { xp: res.xpEarned }), 'success');
      else addToast(t('challenge_saved_local', { xp: res.xpEarned }), 'info');
    }
  };

  const handleShareToFeed = async () => {
    try {
      await addForumPost({
        title: t('weekly_page_share_post_title', { percent: overall.percent }),
        content: t('weekly_page_share_post_content', {
          done: overall.completedCount,
          xp: totalChallengeXp,
          streak: streakDays,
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

  const handleConfirmReset = () => {
    resetProgress();
    setShowResetConfirm(false);
    addToast(t('weekly_page_reset_toast'), 'info');
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 pb-20">
      <PageMeta title={t('weekly_page_meta_title')} description={t('weekly_page_meta_desc')} />

      {/* Top Breadcrumb & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex min-h-[44px] items-center gap-2 text-neutral-400 hover:text-white font-black text-xs uppercase tracking-wider transition-colors"
        >
          <ArrowLeft size={16} /> {t('weekly_page_back_home')}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShareToFeed}
            className="flex min-h-[44px] items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs uppercase tracking-wider px-4 py-2 border-2 border-black transition-all shadow-[2px_2px_0px_0px_#fff]"
          >
            <Share2 size={14} /> {t('weekly_page_share_feed')}
          </button>

          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="flex min-h-[44px] items-center gap-1.5 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 font-black text-xs uppercase tracking-wider px-3 py-2 border-2 border-white/30 transition-colors"
            title={t('weekly_page_reset_title')}
          >
            <RotateCcw size={13} /> {t('weekly_page_reset')}
          </button>
        </div>
      </div>

      {/* Hero Banner */}
      <div className="bg-black border-4 border-white neo-shadow-white p-6 md:p-8 relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none">
          <Flame size={280} strokeWidth={1} />
        </div>

        <div className="relative z-10 max-w-3xl">
          <div className="flex items-center gap-2 mb-3">
            <span className="bg-rose-600 text-white font-black text-xs px-2.5 py-1 border border-white uppercase tracking-wider">
              {t('weekly_page_hero_badge')}
            </span>
            <span className="bg-amber-400 text-black font-black text-xs px-2.5 py-1 border border-black uppercase tracking-wider flex items-center gap-1">
              <Sparkles size={13} /> {t('weekly_page_daily_badge')}
            </span>
          </div>

          <h1 className="text-3xl md:text-5xl font-black text-white uppercase tracking-tight mb-3">
            {t('challenge_weekly_title')}
          </h1>

          <p className="text-sm md:text-base text-neutral-300 font-medium leading-relaxed mb-6">
            {t('weekly_page_hero_desc_before')}{' '}
            <span className="text-amber-400 font-bold">{t('weekly_page_hero_desc_highlight')}</span>{' '}
            {t('weekly_page_hero_desc_after')}
          </p>

          {/* Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-neutral-950 border-2 border-white/30 p-4">
            <div>
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{t('weekly_page_stat_solved')}</div>
              <div className="text-xl md:text-2xl font-black text-white font-mono mt-0.5">
                {overall.completedCount} <span className="text-xs text-neutral-400">{t('weekly_page_of_50_percent', { percent: overall.percent })}</span>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{t('weekly_page_stat_streak')}</div>
              <div className="text-xl md:text-2xl font-black text-orange-400 font-mono mt-0.5 flex items-center gap-1">
                <Flame size={20} className="fill-orange-400" /> {t('weekly_page_days_count', { count: streakDays })}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{t('weekly_page_stat_xp')}</div>
              <div className="text-xl md:text-2xl font-black text-amber-400 font-mono mt-0.5">
                +{totalChallengeXp} XP
              </div>
            </div>

            <div>
              <div className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{t('weekly_page_stat_stages')}</div>
              <div className="text-xl md:text-2xl font-black text-emerald-400 font-mono mt-0.5">
                {overall.completedDaysCount} <span className="text-xs text-neutral-400">{t('weekly_page_of_8_stages')}</span>
              </div>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="mt-4">
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={overall.percent}
              aria-label={t('weekly_page_hero_badge')}
              className="h-3 w-full bg-neutral-900 border border-white/40 overflow-hidden"
            >
              <div 
                className="h-full bg-gradient-to-r from-rose-600 via-amber-400 to-emerald-400 transition-all duration-500"
                style={{ width: `${overall.percent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Challenge & Duel Invite Box */}
      <ChallengeInviteBox
        title={t('weekly_page_invite_title')}
        scoreDisplay={t('weekly_page_score_display', { done: overall.completedCount, percent: overall.percent })}
        subtitle={t('weekly_page_invite_subtitle', { streak: streakDays, xp: totalChallengeXp })}
        challengeType="weekly_challenge"
        statsData={{ streak: streakDays, accuracy: overall.percent }}
      />

      {/* Week Day Map (8 Stages: 7 Days + Finale) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg md:text-xl font-black text-white uppercase tracking-wider flex items-center gap-2">
            <Trophy size={18} className="text-amber-400" /> {t('weekly_page_stage_map')}
          </h2>
          <span className="text-xs font-mono text-neutral-400">
            {t('weekly_page_stage_map_desc')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {WEEK_DAYS_CONFIG.map((day) => {
            const isSelected = selectedDayIndex === day.dayIndex;
            const progress = getDayProgress(day.dayIndex);

            return (
              <button
                key={day.id}
                type="button"
                aria-pressed={isSelected}
                aria-label={localizeDayName(day.id, day.name)}
                onClick={() => selectDay(day.dayIndex)}
                className={cn(
                  "p-3.5 border-2 text-left transition-all cursor-pointer relative group flex flex-col justify-between min-h-[110px]",
                  isSelected 
                    ? "bg-white text-black border-white shadow-[4px_4px_0px_0px_#e11d48] -translate-y-1" 
                    : "bg-black text-white border-white/20 hover:border-white hover:bg-neutral-950",
                  progress.isFullyDone && !isSelected && "border-emerald-500/80 bg-emerald-950/20"
                )}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className={cn(
                      "font-black text-xs uppercase tracking-wider",
                      isSelected ? "text-rose-600" : "text-neutral-400"
                    )}>
                      {localizeDayName(day.id, day.name)}
                    </span>
                    {progress.isFullyDone && (
                      <span className="w-5 h-5 bg-emerald-500 text-black rounded-none flex items-center justify-center font-black text-[10px]">
                        ✓
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-[11px] leading-snug line-clamp-2">
                    {localizeDayTheme(day.id, day.theme)}
                  </div>
                </div>

                <div className="mt-3 pt-2 border-t border-current/10 flex items-center justify-between text-[10px] font-mono font-bold">
                  <span>{progress.completed}/{day.questionCount}</span>
                  <span>%{progress.percent}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Day Section Header & Filters */}
      <div className="bg-neutral-900 border-2 border-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xl md:text-2xl font-black text-white uppercase tracking-tight">
              {localizeDayName(dayConfig.id, dayConfig.name)} • {localizeDayTheme(dayConfig.id, dayConfig.theme)}
            </span>
            <span className={cn("text-xs font-black px-2 py-0.5 border uppercase", dayConfig.accentColor)}>
              {localizeDayBadge(dayConfig.id, dayConfig.badge)}
            </span>
          </div>
          <p className="text-xs text-neutral-400 font-medium">
            {localizeDayDescription(dayConfig.id, dayConfig.description)} {t('weekly_page_day_completed', { done: dayProgress.completed, total: dayConfig.questionCount })}
          </p>
        </div>

        {/* Filters */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            aria-pressed={filterType === 'all'}
            onClick={() => setFilterType('all')}
            className={cn(
              "min-h-[44px] px-3 py-1.5 text-xs font-black uppercase border transition-colors cursor-pointer",
              filterType === 'all' ? "bg-white text-black border-white" : "bg-black text-neutral-400 border-white/20 hover:border-white"
            )}
          >
            {t('weekly_page_filter_all')} ({dayQuestions.length})
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'quiz'}
            onClick={() => setFilterType('quiz')}
            className={cn(
              "min-h-[44px] px-3 py-1.5 text-xs font-black uppercase border transition-colors cursor-pointer",
              filterType === 'quiz' ? "bg-cyan-400 text-black border-cyan-400" : "bg-black text-neutral-400 border-white/20 hover:border-white"
            )}
          >
            {t('weekly_page_filter_quiz')}
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'poll'}
            onClick={() => setFilterType('poll')}
            className={cn(
              "min-h-[44px] px-3 py-1.5 text-xs font-black uppercase border transition-colors cursor-pointer",
              filterType === 'poll' ? "bg-purple-400 text-black border-purple-400" : "bg-black text-neutral-400 border-white/20 hover:border-white"
            )}
          >
            {t('weekly_page_filter_polls')}
          </button>
          <button
            type="button"
            aria-pressed={filterType === 'unanswered'}
            onClick={() => setFilterType('unanswered')}
            className={cn(
              "min-h-[44px] px-3 py-1.5 text-xs font-black uppercase border transition-colors cursor-pointer",
              filterType === 'unanswered' ? "bg-amber-400 text-black border-amber-400" : "bg-black text-neutral-400 border-white/20 hover:border-white"
            )}
          >
            {t('weekly_page_filter_unanswered')} ({dayQuestions.filter(q => !answers[q.id]).length})
          </button>
        </div>
      </div>

      {/* Questions Grid for Selected Day */}
      <div className="space-y-6">
        {filteredQuestions.length === 0 ? (
          <div className="bg-black border-2 border-white/20 p-8 text-center neo-shadow">
            <CheckCircle2 size={48} className="mx-auto text-emerald-400 mb-3" />
            <h3 className="text-xl font-black text-white uppercase tracking-wider mb-1">
              {t('weekly_page_empty_filter_title')}
            </h3>
            <p className="text-xs text-neutral-400 uppercase">
              {t('weekly_page_empty_filter_desc')}
            </p>
          </div>
        ) : (
          filteredQuestions.map((q, qIndex) => {
            const userAnswer = answers[q.id];
            const isAnswered = !!userAnswer;

            return (
              <div 
                key={q.id}
                className={cn(
                  "bg-black border-2 p-5 md:p-6 transition-all",
                  isAnswered ? "border-white/40 neo-shadow" : "border-white neo-shadow-white"
                )}
              >
                {/* Question Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="bg-white text-black font-black px-2.5 py-0.5 text-xs uppercase tracking-wider">
                      {t('weekly_page_question_label', { n: qIndex + 1 })}
                    </span>
                    <span className="text-neutral-400 font-bold text-xs uppercase tracking-wider">
                      {getLocalizedCategory(q.category)} • {getLocalizedTheme(q.theme)}
                    </span>
                    {q.isOpinionPoll ? (
                      <span className="bg-purple-900/60 text-purple-200 border border-purple-400 px-2 py-0.5 text-[10px] font-black uppercase">
                        {t('challenge_community_poll')}
                      </span>
                    ) : (
                      <span className="bg-cyan-900/60 text-cyan-200 border border-cyan-400 px-2 py-0.5 text-[10px] font-black uppercase">
                        {t('challenge_knowledge_quiz')}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isAnswered && (
                      <span className="text-emerald-400 font-black text-xs uppercase flex items-center gap-1 border border-emerald-500/50 bg-emerald-950/40 px-2 py-0.5">
                        <Check size={12} strokeWidth={3} /> {t('completed')}
                      </span>
                    )}
                    <span className={cn(
                      "font-mono text-[10px] font-black px-2 py-0.5 border uppercase",
                      q.difficulty === 'Zor' ? "border-red-500 text-red-400" :
                      q.difficulty === 'Orta' ? "border-amber-400 text-amber-300" : "border-emerald-500 text-emerald-400"
                    )}>
                      {localizeDifficulty(q.difficulty, t('difficulty_normal'))}
                    </span>
                  </div>
                </div>

                {/* Question Statement */}
                <h3 className="text-base md:text-lg font-black text-white uppercase tracking-tight leading-snug mb-5">
                  {getLocalizedQuestionText(q)}
                </h3>

                {/* Options */}
                <div className="space-y-3 mb-4">
                  {q.options.map((opt, optIndex) => {
                    const isSelected = userAnswer?.selectedOptionId === opt.id;

                    let borderClass = "border-white/20 hover:border-white bg-neutral-950";
                    let textClass = "text-white";

                    if (isAnswered) {
                      if (q.isOpinionPoll) {
                        if (isSelected) {
                          borderClass = "border-purple-400 bg-purple-950/40 shadow-[2px_2px_0px_0px_#a855f7]";
                          textClass = "text-purple-200";
                        } else {
                          borderClass = "border-neutral-800 bg-neutral-900/30 opacity-70";
                        }
                      } else {
                        if (opt.isCorrect) {
                          borderClass = "border-emerald-400 bg-emerald-950/60 shadow-[2px_2px_0px_0px_#10b981]";
                          textClass = "text-emerald-200 font-black";
                        } else if (isSelected && !opt.isCorrect) {
                          borderClass = "border-red-500 bg-red-950/40 shadow-[2px_2px_0px_0px_#ef4444]";
                          textClass = "text-red-200";
                        } else {
                          borderClass = "border-neutral-800 bg-neutral-900/30 opacity-50";
                        }
                      }
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectOption(q, opt.id)}
                        disabled={isAnswered}
                        className={cn(
                          "w-full min-h-[44px] text-left p-4 border-2 transition-all relative overflow-hidden group cursor-pointer",
                          borderClass
                        )}
                      >
                        <div className="relative z-10 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className={cn(
                              "w-5 h-5 border-2 flex items-center justify-center shrink-0 font-bold text-xs",
                              isSelected ? "bg-white text-black border-white" : "border-white/40"
                            )}>
                              {isAnswered && opt.isCorrect && <Check size={12} strokeWidth={3} className="text-emerald-500" />}
                              {isAnswered && isSelected && !opt.isCorrect && !q.isOpinionPoll && <span className="text-red-500 font-bold">✕</span>}
                            </div>
                            <span className={cn("text-sm md:text-base font-bold uppercase tracking-wide", textClass)}>
                              {getLocalizedOptionText(q.id, optIndex, opt.text)}
                            </span>
                          </div>

                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Explanation Box */}
                {isAnswered && q.explanation && (
                  <motion.div
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-neutral-900 border-2 border-amber-400/50 p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-1.5 text-amber-400 font-black uppercase tracking-wider mb-1">
                      <Sparkles size={14} />
                      <span>{t('challenge_info_note')}</span>
                    </div>
                    <p className="text-neutral-200 leading-relaxed font-medium">
                      {getLocalizedExplanationText(q)}
                    </p>
                  </motion.div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Otaku Badges & Rewards Section */}
      <div className="bg-black border-4 border-amber-400 neo-shadow p-6 md:p-8">
        <div className="flex items-center justify-between mb-4 pb-3 border-b-2 border-white/10">
          <div>
            <h2 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight flex items-center gap-2">
              <Award size={24} className="text-amber-400" /> {t('weekly_page_badges_title')}
            </h2>
            <p className="text-xs text-neutral-400 font-medium mt-0.5">
              {t('weekly_page_badges_desc')}
            </p>
          </div>
          <span className="text-xs font-mono font-bold text-amber-400">
            {badges.filter(b => b.unlocked).length} / {badges.length} {t('weekly_page_badges_count')}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {badges.map((badge) => (
            <div
              key={badge.id}
              className={cn(
                "p-4 border-2 transition-all relative overflow-hidden",
                badge.unlocked 
                  ? "bg-neutral-950 border-amber-400 shadow-[2px_2px_0px_0px_#fbbf24]" 
                  : "bg-black border-white/10 opacity-50 grayscale"
              )}
            >
              <div className="flex items-start gap-3">
                <span className="text-3xl shrink-0">{badge.icon}</span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-black text-sm text-white uppercase tracking-wider">
                      {localizeWeeklyBadgeTitle(badge.id, badge.title)}
                    </h2>
                  </div>
                  <p className="text-xs text-neutral-400 mt-1 font-medium leading-relaxed">
                    {localizeWeeklyBadgeDescription(badge.id, badge.description)}
                  </p>
                  <div className="mt-2 text-[10px] font-mono font-bold uppercase">
                    {badge.unlocked ? (
                      <span className="text-emerald-400 flex items-center gap-1">
                        <Check size={11} strokeWidth={3} /> {t('completed')}
                      </span>
                    ) : (
                      <span className="text-neutral-400">{t('weekly_page_locked')}</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowResetConfirm(false)}>
          <div
            ref={resetPanelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="weekly-reset-title"
            aria-describedby="weekly-reset-desc"
            className="bg-black border-4 border-white neo-shadow-white max-w-md w-full p-6 text-center outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertCircle size={48} className="mx-auto text-rose-500 mb-4" aria-hidden="true" />
            <h3 id="weekly-reset-title" className="text-xl font-black text-white uppercase tracking-wider mb-2">
              {t('weekly_page_reset_title')}
            </h3>
            <p id="weekly-reset-desc" className="text-xs text-neutral-400 uppercase tracking-wide mb-6 leading-relaxed">
              {t('weekly_page_reset_desc')}
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 min-h-[44px] py-2.5 border-2 border-white text-white font-black text-xs uppercase hover:bg-neutral-900"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="flex-1 min-h-[44px] py-2.5 bg-rose-600 text-white font-black text-xs uppercase border-2 border-white hover:bg-rose-500"
              >
                {t('weekly_page_reset_confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
