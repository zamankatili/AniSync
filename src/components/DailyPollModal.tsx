import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, CheckCircle2, TrendingUp, Sparkles, Share2 } from 'lucide-react';
import { useToastStore } from '../store/useToastStore';
import { useAppStore } from '../context/AppStore';
import { getSafeImageUrl, cn, handleImageError } from '../lib/utils';
import { doc, getDoc, setDoc, collection, increment, runTransaction } from 'firebase/firestore';
import { db } from '../firebase';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { useModalStore } from '../store/useModalStore';
import { pollResultLeader, readGuestPollVote } from '../lib/gameDevC';

interface DailyPollModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DailyPollModal: React.FC<DailyPollModalProps> = ({ isOpen, onClose }) => {
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [localVotes, setLocalVotes] = useState<Record<string, number>>({});
  const [isSuggestMode, setIsSuggestMode] = useState(false);
  const [suggestionQuestion, setSuggestionQuestion] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { addToast } = useToastStore();
  const { activePoll, currentUser } = useAppStore();
  const { t } = useAppTranslation();
  const [shareFallback, setShareFallback] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  useDialogA11y(panelRef, { active: isOpen, onClose });

  // Oy sonrası Confirm düğmesi unmount olur; odak sonuç metnine taşınır.
  const resultsRef = useRef<HTMLParagraphElement>(null);
  const votedInitRef = useRef(false);
  const prevVotedRef = useRef(false);
  useEffect(() => {
    if (!votedInitRef.current) {
      votedInitRef.current = true;
      prevVotedRef.current = hasVoted;
      return;
    }
    if (hasVoted && !prevVotedRef.current) resultsRef.current?.focus();
    prevVotedRef.current = hasVoted;
  }, [hasVoted]);

  // Merkezi modal kaydına kendini yazdır: manuel (Home) açılışlar da
  // DailyModalManager'ın kuyruğunu kilitler; manager zaten açtıysa open() tekilleştirir.
  const pollRegistered = isOpen && !!activePoll;
  useEffect(() => {
    if (!pollRegistered) return;
    useModalStore.getState().open('dailyPoll');
    return () => {
      useModalStore.getState().close('dailyPoll');
    };
  }, [pollRegistered]);

  useEffect(() => {
    if (!activePoll) return;
    let cancelled = false;

    // Her anket değiştiğinde oylama durumunu kontrol et
    const checkVote = async () => {
      try {
        if (currentUser) {
          // Check firestore for user vote
          const voteRef = doc(db, `polls/${activePoll.id}/votes/${currentUser.uid}`);
          const voteDoc = await getDoc(voteRef);
          // Yanıt gelene kadar anket/kullanıcı değişmiş olabilir; eski yanıtı yazma.
          if (cancelled) return;
          if (voteDoc.exists()) {
            setHasVoted(true);
            setSelectedOption(voteDoc.data().optionId);
          } else {
            setHasVoted(false);
            setSelectedOption(null);
          }
        } else {
          // Fallback local storage: yalnızca bugün verilen oy geçerlidir.
          const vote = readGuestPollVote(
            localStorage.getItem(`anisync_daily_poll_${activePoll.id}`),
            new Date().toLocaleDateString()
          );
          if (cancelled) return;
          if (vote) {
            setHasVoted(true);
            setSelectedOption(vote.optionId);
          } else {
            setHasVoted(false);
            setSelectedOption(null);
          }
        }
      } catch {
        // Bozuk yerel kayıt veya okuma hatası: oy verilmemiş say, modal kilitlenmesin.
        if (cancelled) return;
        setHasVoted(false);
        setSelectedOption(null);
      }
    };
    void checkVote();

    // Yüklenen anketin güncel oylarını al
    setLocalVotes(activePoll.votes || {});
    return () => {
      cancelled = true;
    };
  }, [activePoll, currentUser]);

  const handleSelect = (id: string) => {
    if (hasVoted) return;
    setSelectedOption(id);
  };

  const confirmVote = async () => {
    if (hasVoted || isSubmitting || !activePoll || !selectedOption) return;

    const optionId = selectedOption;
    setIsSubmitting(true);
    setHasVoted(true);

    // Simulate optimistic update
    setLocalVotes(prev => ({
      ...prev,
      [optionId]: (prev[optionId] || 0) + 1
    }));

    const rollback = () => {
      setHasVoted(false);
      setLocalVotes(prev => ({
        ...prev,
        [optionId]: Math.max(0, (prev[optionId] || 1) - 1)
      }));
    };

    try {
      if (currentUser) {
        const voteRef = doc(db, `polls/${activePoll.id}/votes/${currentUser.uid}`);
        const pollRef = doc(db, 'polls', activePoll.id);

        // Tek oy güvencesi + sayaç atomikliği: aynı kullanıcı iki kez oy veremez.
        await runTransaction(db, async (tx) => {
          const voteSnap = await tx.get(voteRef);
          if (voteSnap.exists()) throw new Error('ALREADY_VOTED');
          tx.set(voteRef, { optionId, timestamp: new Date().toISOString() });
          tx.update(pollRef, { [`votes.${optionId}`]: increment(1) });
        });
      } else {
        localStorage.setItem(`anisync_daily_poll_${activePoll.id}`, JSON.stringify({
          date: new Date().toLocaleDateString(),
          optionId
        }));
      }
    } catch (e) {
      const alreadyVoted = e instanceof Error && e.message === 'ALREADY_VOTED';
      if (alreadyVoted) {
        // Başka sekme/oturumda oy verilmiş: sonuçları göster ama sayaç iyimser
        // artışını geri al, "kaydedildi" deme.
        setLocalVotes(prev => ({
          ...prev,
          [optionId]: Math.max(0, (prev[optionId] || 1) - 1)
        }));
        return;
      }
      // Yazım başarısız: kilidi ve sayacı geri al; kullanıcı tekrar deneyebilsin.
      rollback();
      addToast(t('poll_vote_failed'), 'error');
      return;
    } finally {
      setIsSubmitting(false);
    }

    addToast(t('poll_thanks_vote'), 'success');
  };

  const submitSuggestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestionQuestion.trim()) return;
    
    if (!currentUser) {
      addToast(t('poll_login_to_suggest'), 'info');
      return;
    }
    
    setIsSubmitting(true);
    try {
      const suggestRef = doc(collection(db, 'suggestedPolls'));
      await setDoc(suggestRef, {
        question: suggestionQuestion,
        userId: currentUser.uid,
        authorName: currentUser.displayName || t('poll_anonymous'),
        createdAt: new Date().toISOString(),
        status: 'pending'
      });
      addToast(t('poll_suggestion_sent'), 'success');
      setIsSuggestMode(false);
      setSuggestionQuestion("");
    } catch (e) {
      addToast(t('poll_suggestion_failed'), 'error');
    }
    setIsSubmitting(false);
  };

  const suggestPoll = () => {
    setIsSuggestMode(true);
  };

  if (!activePoll) return null;

  // Toplam oy hesaplama
  const totalVotes = activePoll.options.reduce((acc: number, opt: any) => acc + (localVotes[opt.id] || 0), 0) + (hasVoted && Object.keys(localVotes).length === 0 ? 1 : 0);

  // Sonuç özeti: lider + kullanıcının payı (veri yoksa null, özet gösterilmez).
  const summaryVotes = hasVoted && selectedOption && Object.keys(localVotes).length === 0 ? { [selectedOption]: 1 } : localVotes;
  const leader = pollResultLeader(activePoll.options, summaryVotes, selectedOption);

  const handleShareResults = async () => {
    if (!leader) return;
    const text = t('gameDevC_poll_share_text', {
      question: activePoll.question,
      leader: leader.leaderLabel,
      percent: leader.leaderPercent,
      total: leader.total,
    });
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // paylaşım iptal/başarısız → panoyu dene
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setShareFallback('');
      addToast(t('gameDevC_poll_share_copied'), 'success');
    } catch {
      setShareFallback(text);
      addToast(t('gameDevC_poll_share_failed'), 'info');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          />
          
          <motion.div
            ref={panelRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="daily-poll-title"
            className="relative w-full max-w-lg max-h-[90vh] flex flex-col neo-surface-light overflow-hidden outline-none"
          >
            <div className="relative shrink-0 h-32 bg-rose-500 border-b-4 border-black p-6 flex flex-col justify-end overflow-hidden">
              <div className="absolute -top-4 right-0 p-4 opacity-30">
                <TrendingUp size={120} strokeWidth={2} className="text-black" />
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={t('close_label')}
                className="absolute top-4 right-4 flex min-h-[44px] min-w-[44px] items-center justify-center bg-black text-white hover:bg-white hover:text-black border-2 border-transparent hover:border-black transition-colors z-20"
              >
                <X size={24} strokeWidth={3} />
              </button>
              
              <div className="relative z-10 flex items-center gap-3 text-black">
                <Sparkles size={28} strokeWidth={2.5} />
                <h2 id="daily-poll-title" className="text-2xl md:text-3xl font-black uppercase tracking-widest">{t('poll_title')}</h2>
              </div>
            </div>

            <div className="p-4 md:p-6 overflow-y-auto">
              {isSuggestMode ? (
                <div className="flex flex-col h-full animate-in fade-in slide-in-from-bottom-2 duration-300">
                  <div className="flex items-center justify-between mb-4">
                    <h3 id="daily-poll-suggest-title" className="text-xl font-black text-black uppercase tracking-widest">{t('poll_suggest_title')}</h3>
                    <button type="button" onClick={() => setIsSuggestMode(false)} className="inline-flex min-h-[44px] items-center px-2 text-sm font-black text-black/50 hover:text-black uppercase tracking-widest transition-colors">
                      {t('poll_cancel')}
                    </button>
                  </div>
                  <p className="text-xs font-bold text-black/70 mb-4 uppercase tracking-widest">
                    {t('poll_suggest_desc')}
                  </p>
                  <form onSubmit={submitSuggestion} className="flex flex-col gap-4">
                    <textarea
                      autoFocus
                      aria-labelledby="daily-poll-suggest-title"
                      value={suggestionQuestion}
                      onChange={(e) => setSuggestionQuestion(e.target.value)}
                      placeholder={t('poll_suggest_placeholder')}
                      className="w-full h-32 p-3 font-bold text-sm neo-surface-light resize-none focus:outline-none focus:border-rose-500 transition-colors uppercase tracking-wide"
                      maxLength={150}
                      required
                    />
                    <div className="flex justify-between items-center text-[10px] sm:text-xs font-black text-black/50 uppercase tracking-widest">
                      <span>{t('poll_chars_left', { count: 150 - suggestionQuestion.length })}</span>
                    </div>
                    <button 
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full min-h-[44px] bg-black hover:bg-rose-500 text-white font-black py-3 sm:py-4 uppercase tracking-widest text-base sm:text-lg border-4 border-black transition-colors flex items-center justify-center gap-3 neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0 disabled:opacity-50"
                    >
                      {isSubmitting ? t('poll_submitting') : t('poll_submit_suggestion')}
                    </button>
                  </form>
                </div>
              ) : (
                <>
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-6">
                    <p className="text-sm text-black/70 font-black uppercase tracking-widest">
                      {t('poll_community_decides')}
                    </p>
                    <span className="text-sm bg-black text-white px-3 py-1 font-black uppercase tracking-widest neo-shadow-white w-fit">
                      {t('poll_votes_count', { count: totalVotes })}
                    </span>
                  </div>

                  <h3 className="text-xl md:text-2xl font-black text-black mb-6 leading-tight">
                    {activePoll.question.toUpperCase()} <span className="p-1 px-2 border-4 border-black bg-rose-500 text-white rounded-none neo-shadow-white mx-1 inline-block rotate-2">{activePoll.highlight.toUpperCase()}</span>{activePoll.questionEnd?.toUpperCase() || ''}
                  </h3>

                  <div className="space-y-3">
                    {activePoll.options.map((option: any) => {
                      const isSelected = selectedOption === option.id;
                      const dbVotes = localVotes[option.id] || 0;
                      const optionVotes = dbVotes + (isSelected && Object.keys(localVotes).length === 0 ? 1 : 0);
                      const percentage = totalVotes > 0 ? Math.round((optionVotes / totalVotes) * 100) : 0;
                      
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => handleSelect(option.id)}
                          disabled={hasVoted}
                          className={cn(
                            "w-full min-h-[44px] relative overflow-hidden border-4 transition-all flex items-center gap-3 text-left p-2 sm:p-3",
                            hasVoted 
                              ? isSelected 
                                ? 'border-black bg-rose-500 text-white neo-shadow-white' 
                                : 'border-black/20 bg-black/5 opacity-50 grayscale'
                              : isSelected
                                ? 'border-black bg-black text-white neo-shadow-white'
                                : 'border-black bg-white hover:bg-rose-500 hover:text-white neo-shadow hover:translate-y-[4px] hover:translate-x-[4px] hover:shadow-none transition-all'
                          )}
                        >
                          {hasVoted && (
                            <div 
                              className="absolute left-0 top-0 bottom-0 bg-white/20 transition-all duration-1000 ease-out" 
                              style={{ width: `${percentage}%` }}
                            />
                          )}
                          
                          {option.image && (
                            <div className="relative z-10 w-10 h-10 shrink-0 border-2 border-current bg-white flex items-center justify-center p-1">
                               <img 
                                 src={getSafeImageUrl(option.image)} 
                                 alt={option.label} 
                                 className="w-full h-full object-cover grayscale" 
                                 referrerPolicy="no-referrer"
                                 onError={handleImageError} loading="lazy" decoding="async" />
                            </div>
                          )}
                          
                          <div className="relative z-10 flex-1">
                            <div className="font-black flex flex-col sm:flex-row sm:items-center justify-between text-left uppercase tracking-wider">
                              <span className="text-sm sm:text-base leading-tight">{option.label}</span>
                              {hasVoted && <span className="sm:ml-3 font-black text-lg sm:text-xl">{percentage}%</span>}
                            </div>
                          </div>

                          {hasVoted && isSelected && (
                            <div className="relative z-10 text-white shrink-0 ml-2">
                              <CheckCircle2 size={24} strokeWidth={3} />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {!hasVoted && selectedOption && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-6 shrink-0"
                    >
                      <button
                        type="button"
                        onClick={confirmVote}
                        disabled={isSubmitting}
                        className="w-full min-h-[44px] bg-black hover:bg-rose-500 text-white font-black py-3 sm:py-4 uppercase tracking-widest text-base sm:text-lg border-4 border-black transition-colors flex items-center justify-center gap-3 neo-shadow-white hover:shadow-none translate-x-[4px] translate-y-[4px] hover:translate-x-0 hover:translate-y-0 disabled:opacity-50"
                      >
                        <CheckCircle2 size={24} strokeWidth={3} /> {t('poll_cast_vote')}
                      </button>
                    </motion.div>
                  )}

                  {hasVoted && (
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="mt-6 flex flex-col gap-3 shrink-0"
                    >
                      <p ref={resultsRef} tabIndex={-1} className="text-xs sm:text-sm font-black text-black uppercase tracking-widest text-center flex flex-col sm:flex-row items-center justify-center gap-2 neo-surface-light py-3 outline-none">
                        <CheckCircle2 size={20} className="text-black shrink-0" strokeWidth={3} /> {t('poll_results_saved')}
                      </p>

                      {leader && (
                        <div className="text-center space-y-1" role="status" aria-live="polite">
                          <p className="text-xs sm:text-sm font-black text-black uppercase tracking-widest">
                            {t('gameDevC_poll_leader', { leader: leader.leaderLabel })} · {leader.leaderPercent}%
                          </p>
                          {leader.selectedIsLeader ? (
                            <p className="text-[11px] sm:text-xs font-black text-rose-600 uppercase tracking-widest">
                              {t('gameDevC_poll_your_pick_leading')}
                            </p>
                          ) : leader.selectedPercent !== null ? (
                            <p className="text-[11px] sm:text-xs font-black text-black/60 uppercase tracking-widest">
                              {t('gameDevC_poll_your_pick_percent', { percent: leader.selectedPercent })}
                            </p>
                          ) : null}
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-3">
                        <button
                          type="button"
                          onClick={() => void handleShareResults()}
                          disabled={!leader}
                          className="flex-1 min-h-[44px] bg-black hover:bg-rose-500 text-white font-black py-3 border-4 border-black flex items-center justify-center gap-3 transition-colors text-xs sm:text-sm uppercase tracking-widest neo-shadow hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none disabled:opacity-50"
                        >
                          <Share2 size={20} strokeWidth={2.5} /> {t('gameDevC_poll_share_results')}
                        </button>
                        <button
                          type="button"
                          onClick={suggestPoll}
                          className="flex-1 min-h-[44px] neo-surface-light hover:bg-black hover:text-white text-black font-black py-3 flex items-center justify-center gap-3 transition-colors text-xs sm:text-sm uppercase tracking-widest hover:translate-x-[4px] hover:translate-y-[4px] hover:shadow-none"
                        >
                          <Sparkles size={20} strokeWidth={2.5} /> {t('poll_suggest_title')}
                        </button>
                      </div>

                      {shareFallback && (
                        <textarea
                          readOnly
                          value={shareFallback}
                          rows={2}
                          aria-label={t('gameDevC_poll_share_results')}
                          onFocus={(event) => event.currentTarget.select()}
                          className="w-full p-2 font-bold text-xs bg-white border-4 border-black resize-none focus:outline-none focus:border-rose-500"
                        />
                      )}
                    </motion.div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
