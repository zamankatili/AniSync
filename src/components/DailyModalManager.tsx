import { useEffect, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAppStore } from '../context/AppStore';
import { useWeeklyChallengeStore } from '../store/useWeeklyChallengeStore';
import { DailyPollModal } from './DailyPollModal';
import { DailyChallengeModal } from './DailyChallengeModal';
import { TasteProfileSurveyModal } from './TasteProfileSurveyModal';
import { useLocation } from 'react-router-dom';
import { useHowItWorksStore } from '../store/useHowItWorksStore';
import { useModalStore, type ModalId } from '../store/useModalStore';
import { readGuestPollVote } from '../lib/gameDevC';

/**
 * Günlük Modal Orkestratörü — yalnız ana sayfada (`/`), günde 1 kez, sayfaya
 * yerleştikten ~4 saniye sonra sırayla açık olmayan günlük içeriği otomatik açar:
 *   1) Günün Anketi (bugün oy verilmemişse)
 *   2) Günün Meydan Okuması (bugünkü gün tamamlanmadıysa)
 *   3) Otaku DNA anketi (hiç yapılmadıysa)
 * localStorage'da `anisync_daily_modal_shown_YYYY-MM-DD` anahtarı yazılır;
 * manuel butonlarla istendiğinde her zaman açılabilir. Diğer sayfalarda açmaz.
 */
const HOME_PATH = '/';

const modalIdFor = (w: 'poll' | 'challenge' | 'taste'): ModalId =>
  w === 'poll' ? 'dailyPoll' : w === 'challenge' ? 'dailyChallenge' : 'taste';

/** Kullanıcının gerçek bir zevk profili var mı (uzak profil veya cihazdaki anket). */
const hasTasteProfile = (favoriteGenres?: string[]): boolean =>
  (favoriteGenres?.length ?? 0) >= 2 || !!localStorage.getItem('anisync_user_taste_dna');

export const DailyModalManager = () => {
  const { activePoll, currentUser, authLoading, userProfile } = useAppStore();
  const { getDayProgress, selectDay } = useWeeklyChallengeStore();
  const location = useLocation();
  const howItWorksOpen = useHowItWorksStore((s) => s.isOpen);
  const pathRef = useRef(location.pathname);
  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  const [which, setWhich] = useState<'none' | 'poll' | 'challenge' | 'taste'>('none');
  const [shownKey, setShownKey] = useState<string | null>(null);
  const modalStackLength = useModalStore((s) => s.stack.length);
  const pendingDaily = useModalStore((s) => s.pendingDaily);

  const openDaily = (w: 'poll' | 'challenge' | 'taste', key: string) => {
    setShownKey(key);
    setWhich(w);
    useModalStore.getState().open(modalIdFor(w));
  };

  const handleCloseCurrent = () => {
    if (shownKey) markShown(shownKey);
    if (which !== 'none') useModalStore.getState().close(modalIdFor(which));
    setWhich('none');
    setShownKey(null);
  };

  const isBlockedNow = (): boolean => {
    const how = useHowItWorksStore.getState();
    if (how.isOpen) return true;
    // Kullanıcı bekleme süresinde ana sayfadan ayrıldıysa açma/kuyruğa alma.
    if (pathRef.current !== HOME_PATH) return true;
    if (useModalStore.getState().stack.length > 0) return true;
    if (document.querySelector('[role="dialog"]')) return true;
    return false;
  };

  useEffect(() => {
    if (authLoading) return;
    // Otomatik açılır modallar yalnız ana sayfadayken tetiklenir.
    if (location.pathname !== HOME_PATH) return;
    // İlk ziyaret rehberi ana sayfada açıksa günlük modalı onun kapanmasını bekler.
    if (howItWorksOpen) return;
    // Başka modal açıkken de sıraya al (pendingDaily kapanınca açılır)
    if (modalStackLength > 0) return;

    const todayKey = getLocalDateKey();
    const dailyKey = `anisync_daily_modal_shown_${todayKey}`;
    if (localStorage.getItem(dailyKey)) return;

    const decide = async () => {
      if (pathRef.current !== HOME_PATH) return;
      // 1) Günün Anketi
      const pollVoted = activePoll
        ? await hasVotedPoll(activePoll.id, currentUser?.uid)
        : true;
      if (pathRef.current !== HOME_PATH) return;
      if (activePoll && !pollVoted) {
        if (isBlockedNow()) {
          useModalStore.getState().setPendingDaily('dailyPoll');
          return;
        }
        openDaily('poll', dailyKey);
        return;
      }
      // 2) Günün Meydan Okuması (bugünkü gün tamamlanmadıysa)
      const todayIdx = getTodayIndex();
      const progress = getDayProgress(todayIdx);
      if (!progress.isFullyDone) {
        if (isBlockedNow()) {
          useModalStore.getState().setPendingDaily('dailyChallenge');
          return;
        }
        selectDay(todayIdx); // modal bugün açılsın (persisted seçimden bağımsız)
        openDaily('challenge', dailyKey);
        return;
      }
      // 3) Otaku DNA (gerçek bir zevk profili yoksa). Hesaplı kullanıcıda
      // `favoriteGenres` uzak profilden gelir; misafirde anket sonucu cihazda durur.
      if (!hasTasteProfile(userProfile.favoriteGenres)) {
        if (isBlockedNow()) {
          useModalStore.getState().setPendingDaily('taste');
          return;
        }
        openDaily('taste', dailyKey);
      }
    };

    // Sayfa oturana ~4-5 sn ver; activePoll Firestore'dan geç gelirse effect yeniden kurulur
    const timer = window.setTimeout(() => void decide(), 4500);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePoll, currentUser, authLoading, location.pathname, userProfile.favoriteGenres?.length, howItWorksOpen, modalStackLength]);

  // Ana sayfadan başka sayfaya geçildiyse açık günlük modalını kapat.
  // Kullanıcı modalı görüp sayfadan ayrıldığı için o gün için "gösterildi"
  // işaretlenir; ana sayfaya dönüşte aynı modal yeniden açılmaz.
  useEffect(() => {
    if (location.pathname === HOME_PATH || which === 'none') return;
    if (shownKey) markShown(shownKey);
    useModalStore.getState().close(modalIdFor(which));
    setWhich('none');
    setShownKey(null);
  }, [location.pathname, which, shownKey]);

  // Sıraya alınan günlük modal: yalnız ana sayfada, başka modal kalmayınca aç.
  useEffect(() => {
    if (!pendingDaily || which !== 'none' || authLoading) return;
    if (location.pathname !== HOME_PATH) return;
    if (howItWorksOpen) return;

    /** Kuyruktaki içerik hâlâ geçerli mi? Başka yerde tamamlanmış olabilir. */
    const isStillRelevant = async (id: ModalId): Promise<boolean> => {
      if (id === 'dailyPoll') {
        return !!activePoll && !(await hasVotedPoll(activePoll.id, currentUser?.uid));
      }
      if (id === 'dailyChallenge') {
        return !getDayProgress(getTodayIndex()).isFullyDone;
      }
      return !hasTasteProfile(userProfile.favoriteGenres);
    };

    const tryOpen = async (): Promise<boolean> => {
      if (useModalStore.getState().stack.length > 0) return false;
      if (document.querySelector('[role="dialog"]')) return false;
      const id = pendingDaily;
      const relevant = await isStillRelevant(id);
      if (pathRef.current !== HOME_PATH) return false;
      // Başka modal açılmış olabilir (async kontrol sırasında).
      if (useModalStore.getState().stack.length > 0) return false;
      useModalStore.getState().setPendingDaily(null);
      if (!relevant) return false;
      // Sıraya alınan challenge da bugünle açılmalı (kalıcı seçimden bağımsız);
      // anlık yolda selectDay çağrılıyor, kuyruk yolunda atlanıyordu.
      if (id === 'dailyChallenge') selectDay(getTodayIndex());
      openDaily(
        id === 'dailyPoll' ? 'poll' : id === 'dailyChallenge' ? 'challenge' : 'taste',
        `anisync_daily_modal_shown_${getLocalDateKey()}`
      );
      return true;
    };

    let stopped = false;
    let inFlight = false;
    const attempt = async () => {
      if (stopped || inFlight) return;
      inFlight = true;
      try {
        const opened = await tryOpen();
        if (opened && !stopped) {
          stopped = true;
          window.clearInterval(interval);
        }
      } finally {
        inFlight = false;
      }
    };

    const interval = window.setInterval(() => void attempt(), 1000);
    void attempt();
    return () => {
      stopped = true;
      window.clearInterval(interval);
    };
    // openDaily bileşen gövdesinde tanımlı; davranış state'e bağlı.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingDaily, which, authLoading, howItWorksOpen, location.pathname, activePoll, currentUser, userProfile.favoriteGenres?.length]);

  if (which === 'poll') {
    return <DailyPollModal isOpen={true} onClose={handleCloseCurrent} />;
  }
  if (which === 'challenge') {
    return <DailyChallengeModal isOpen={true} onClose={handleCloseCurrent} />;
  }
  if (which === 'taste') {
    return <TasteProfileSurveyModal isOpen={true} onClose={handleCloseCurrent} />;
  }
  return null;
};

function getLocalDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Store'daki `getTodayIndex` ile aynı: Pazartesi=0 ... Pazar=6 */
function getTodayIndex(): number {
  const jsDay = new Date().getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function markShown(key: string) {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // yoksay
  }
}

async function hasVotedPoll(pollId: string, uid?: string | null): Promise<boolean> {
  try {
    if (uid) {
      const voteRef = doc(db, `polls/${pollId}/votes/${uid}`);
      const snap = await getDoc(voteRef);
      return snap.exists();
    }
    const raw = localStorage.getItem(`anisync_daily_poll_${pollId}`);
    return readGuestPollVote(raw, new Date().toLocaleDateString()) !== null;
  } catch {
    return false;
  }
}
