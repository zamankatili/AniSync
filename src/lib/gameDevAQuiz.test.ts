import { describe, expect, it } from 'vitest';
import {
  betterDailyAttempts,
  buildShareSquares,
  clampComboboxActiveIndex,
  describeHudChange,
  moveComboboxActiveIndex,
  nextBestValue,
  nextPracticeStats,
  pickComboboxSuggestion,
  shouldFocusEndBanner,
} from './gameDevAQuiz';

describe('moveComboboxActiveIndex', () => {
  it('moves down/up through the list and wraps at both ends', () => {
    expect(moveComboboxActiveIndex(0, 1, 3)).toBe(1);
    expect(moveComboboxActiveIndex(2, 1, 3)).toBe(0);
    expect(moveComboboxActiveIndex(0, -1, 3)).toBe(2);
    expect(moveComboboxActiveIndex(2, -1, 3)).toBe(1);
  });

  it('starts at the first/last item when nothing is active', () => {
    expect(moveComboboxActiveIndex(-1, 1, 3)).toBe(0);
    expect(moveComboboxActiveIndex(-1, -1, 3)).toBe(2);
  });

  it('returns -1 for an empty list', () => {
    expect(moveComboboxActiveIndex(-1, 1, 0)).toBe(-1);
    expect(moveComboboxActiveIndex(0, -1, 0)).toBe(-1);
  });
});

describe('clampComboboxActiveIndex / pickComboboxSuggestion', () => {
  it('clamps a stale index back into a shrunken list', () => {
    expect(clampComboboxActiveIndex(5, 2)).toBe(1);
    expect(clampComboboxActiveIndex(1, 2)).toBe(1);
    expect(clampComboboxActiveIndex(0, 0)).toBe(-1);
    expect(clampComboboxActiveIndex(-1, 3)).toBe(-1);
  });

  it('picks the active suggestion, or null when none is active', () => {
    const suggestions = ['Bleach', 'Naruto Shippuden', 'One Piece'];
    expect(pickComboboxSuggestion(suggestions, 1)).toBe('Naruto Shippuden');
    expect(pickComboboxSuggestion(suggestions, 99)).toBe('One Piece');
    expect(pickComboboxSuggestion(suggestions, -1)).toBeNull();
    expect(pickComboboxSuggestion([], 0)).toBeNull();
  });
});

describe('describeHudChange', () => {
  it('announces points and streak together on a scoring streak answer', () => {
    expect(describeHudChange({ score: 100, streak: 1 }, { score: 310, streak: 2 })).toBe('points_and_streak');
  });

  it('announces points alone when the streak does not grow', () => {
    expect(describeHudChange({ score: 100, streak: 0 }, { score: 200, streak: 0 })).toBe('points');
  });

  it('announces a lost streak on a wrong answer', () => {
    expect(describeHudChange({ score: 300, streak: 3 }, { score: 300, streak: 0 })).toBe('streak_lost');
  });

  it('stays silent when nothing changed', () => {
    expect(describeHudChange({ score: 300, streak: 0 }, { score: 300, streak: 0 })).toBe('none');
  });
});

describe('buildShareSquares', () => {
  it('renders green for correct and black for wrong, in order', () => {
    expect(buildShareSquares([false, true, false])).toBe('⬛🟩⬛');
    expect(buildShareSquares([])).toBe('');
  });
});

describe('nextPracticeStats', () => {
  it('counts a win, grows the streak and tracks the best streak', () => {
    expect(nextPracticeStats({ played: 2, wins: 1, streak: 1, maxStreak: 3 }, true)).toEqual({
      played: 3,
      wins: 2,
      streak: 2,
      maxStreak: 3,
    });
  });

  it('resets the streak on a loss without touching wins/best streak', () => {
    expect(nextPracticeStats({ played: 2, wins: 1, streak: 2, maxStreak: 2 }, false)).toEqual({
      played: 3,
      wins: 1,
      streak: 0,
      maxStreak: 2,
    });
  });

  it('sanitizes invalid stored values', () => {
    expect(nextPracticeStats({ played: -1, wins: NaN, streak: 1.9, maxStreak: 0 }, true)).toEqual({
      played: 1,
      wins: 1,
      streak: 2,
      maxStreak: 2,
    });
  });
});

describe('betterDailyAttempts', () => {
  it('records the first winning attempt count and keeps the minimum after that', () => {
    expect(betterDailyAttempts(null, 4, true)).toBe(4);
    expect(betterDailyAttempts(4, 2, true)).toBe(2);
    expect(betterDailyAttempts(2, 5, true)).toBe(2);
  });

  it('never improves the record on a loss or invalid input', () => {
    expect(betterDailyAttempts(3, 6, false)).toBe(3);
    expect(betterDailyAttempts(null, 6, false)).toBeNull();
    expect(betterDailyAttempts(3, 0, true)).toBe(3);
  });
});

describe('nextBestValue', () => {
  it('flags a record only when the candidate beats a positive previous best', () => {
    expect(nextBestValue(500, 700)).toEqual({ best: 700, isRecord: true });
    expect(nextBestValue(500, 500)).toEqual({ best: 500, isRecord: false });
    expect(nextBestValue(500, 300)).toEqual({ best: 500, isRecord: false });
    expect(nextBestValue(0, 0)).toEqual({ best: 0, isRecord: false });
  });
});

describe('shouldFocusEndBanner', () => {
  it('focuses only on a fresh finish transition that was not suppressed by a restore', () => {
    expect(shouldFocusEndBanner(false, true, false)).toBe(true);
    expect(shouldFocusEndBanner(true, true, false)).toBe(false);
    expect(shouldFocusEndBanner(false, true, true)).toBe(false);
    expect(shouldFocusEndBanner(false, false, false)).toBe(false);
  });
});
