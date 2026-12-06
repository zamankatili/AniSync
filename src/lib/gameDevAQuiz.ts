/**
 * Saf yardımcılar — MusicQuiz / VoiceDuel / AniSyncDle iyileştirmeleri.
 *
 * Bileşenlere gömülü olmayan, DOM/store bağımsız mantık burada tutulur ki
 * combobox gezinmesi, HUD duyurusu, paylaşım kareleri ve yerel rekor
 * güncellemeleri birim testleriyle kilitlenebilsin.
 */

/** Combobox'ta etkin öğe yoksa -1. */
export const NO_COMBOBOX_ACTIVE = -1;

/**
 * Ok tuşlarıyla etkin öğeyi taşır. Liste başında/sonunda sarar (wrap);
 * hiç öğe yoksa -1 döner. Etkin öğe yokken Aşağı ilk, Yukarı son öğeye gider.
 */
export const moveComboboxActiveIndex = (
  current: number,
  delta: 1 | -1,
  count: number,
): number => {
  if (!Number.isFinite(count) || count <= 0) return NO_COMBOBOX_ACTIVE;
  if (current < 0 || current >= count) {
    return delta > 0 ? 0 : count - 1;
  }
  return (current + delta + count) % count;
};

/** Sorgu değişip liste küçülürse etkin dizini listenin içine kısıklar. */
export const clampComboboxActiveIndex = (current: number, count: number): number => {
  if (count <= 0 || current < 0) return NO_COMBOBOX_ACTIVE;
  return Math.min(current, count - 1);
};

/** Enter ile seçilecek öneriyi döner; etkin öğe yoksa null. */
export const pickComboboxSuggestion = <T,>(suggestions: readonly T[], activeIndex: number): T | null => {
  const clamped = clampComboboxActiveIndex(activeIndex, suggestions.length);
  return clamped === NO_COMBOBOX_ACTIVE ? null : suggestions[clamped];
};

export type HudChangeKind = 'points_and_streak' | 'points' | 'streak_up' | 'streak_lost' | 'none';

/**
 * VoiceDuel HUD skor/seri duyurusunun türünü seçer. Puan ve seri aynı
 * cevapta değiştiğinde ikisi birden duyurulur; yanlış cevapta seri kaybı
 * ayrıca söylenir. Hiçbir şey değişmediyse duyuru gerekmez.
 */
export const describeHudChange = (
  previous: { score: number; streak: number },
  next: { score: number; streak: number },
): HudChangeKind => {
  const pointsDelta = next.score - previous.score;
  const streakDelta = next.streak - previous.streak;
  if (pointsDelta > 0 && streakDelta > 0) return 'points_and_streak';
  if (pointsDelta > 0) return 'points';
  if (streakDelta > 0) return 'streak_up';
  if (streakDelta < 0) return 'streak_lost';
  return 'none';
};

/** Wordle tarzı paylaşım kareleri: doğru 🟩, yanlış ⬛. */
export const buildShareSquares = (results: readonly boolean[]): string =>
  results.map((correct) => (correct ? '🟩' : '⬛')).join('');

export interface PracticeStats {
  played: number;
  wins: number;
  streak: number;
  maxStreak: number;
}

const nonNegativeInt = (value: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

/**
 * AniSyncDle antrenman istatistiğini tek tur sonucuyla günceller.
 * Günlük istatistikten bağımsızdır; galibiyette seri artar, yenilgide sıfırlanır.
 */
export const nextPracticeStats = (previous: PracticeStats, won: boolean): PracticeStats => {
  const prev = {
    played: nonNegativeInt(previous.played),
    wins: nonNegativeInt(previous.wins),
    streak: nonNegativeInt(previous.streak),
    maxStreak: nonNegativeInt(previous.maxStreak),
  };
  const streak = won ? prev.streak + 1 : 0;
  return {
    played: prev.played + 1,
    wins: prev.wins + (won ? 1 : 0),
    streak,
    maxStreak: Math.max(prev.maxStreak, streak),
  };
};

/**
 * MusicQuiz günlük modda en az denemede kazanma rekorunu günceller.
 * Yenilgide rekor değişmez; ilk galibiyette deneme sayısı rekor olur.
 */
export const betterDailyAttempts = (
  previousBest: number | null,
  attempts: number,
  won: boolean,
): number | null => {
  if (!won || !Number.isFinite(attempts) || attempts <= 0) return previousBest;
  if (previousBest === null || !Number.isFinite(previousBest) || previousBest <= 0) {
    return Math.floor(attempts);
  }
  return Math.min(previousBest, Math.floor(attempts));
};

/** VoiceDuel en iyi seri/skor kalıcılığı: aday eski rekoru geçtiyse rekor. */
export const nextBestValue = (
  previousBest: number,
  candidate: number,
): { best: number; isRecord: boolean } => {
  const prev = nonNegativeInt(previousBest);
  const next = nonNegativeInt(candidate);
  return { best: Math.max(prev, next), isRecord: next > prev && next > 0 };
};

/**
 * AniSyncDle bitiş banner'ına odak taşınmalı mı? (yalnızca oynarken
 * gerçekleşen false→true geçişinde; kayıt geri yüklenirken değil)
 */
export const shouldFocusEndBanner = (
  wasFinished: boolean,
  isFinished: boolean,
  suppressNextFocus: boolean,
): boolean => isFinished && !wasFinished && !suppressNextFocus;
