import { beforeEach, describe, expect, it } from 'vitest';
import {
  awardUnlockedBadgeRewards,
  badgeUnlockLedgerKey,
  evaluateBadges,
  type Badge,
} from './badgeData';
import { selectActiveSnapshot, useXpStore } from '../store/useXpStore';

const oneAnimeWatchlist = [
  {
    status: 'watching',
    userScore: 0,
    episodesWatched: 0,
    anime: { mal_id: 1, episodes: 12, genres: [{ name: 'Action' }] },
  },
] as never[];

describe('rozet ödülü — karmaReward gerçek XP olur', () => {
  beforeEach(() => {
    useXpStore.setState({ scopes: {}, freezes: {}, activeScope: 'guest' });
  });

  it('açık rozetlerin ödülü ana deftere bir kez yazılır; ikinci geçiş ödemez', () => {
    const progress = evaluateBadges(oneAnimeWatchlist, { played: false, highScore: 0 });
    const unlocked = progress.filter((p) => p.isUnlocked);
    expect(unlocked.length).toBeGreaterThan(0);

    const credit = (badge: Badge) =>
      useXpStore.getState().creditXp({
        key: badgeUnlockLedgerKey(badge.id),
        amount: badge.karmaReward,
        day: '2026-06-15',
      }).awarded;

    const firstPass = awardUnlockedBadgeRewards(progress, credit);
    const expectedTotal = unlocked.reduce((sum, p) => sum + p.badge.karmaReward, 0);
    expect(firstPass.every((c) => c.awarded === c.amount)).toBe(true);
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(expectedTotal);

    const secondPass = awardUnlockedBadgeRewards(progress, credit);
    expect(secondPass.every((c) => c.awarded === 0)).toBe(true);
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(expectedTotal);
  });

  it('ilk adım rozeti (1 anime) 50 XP tanımlı ödülü gerçekten krediler', () => {
    const progress = evaluateBadges(oneAnimeWatchlist, { played: false, highScore: 0 });
    const firstStep = progress.find((p) => p.badge.id === 'first_step')!;
    expect(firstStep.isUnlocked).toBe(true);
    expect(firstStep.badge.karmaReward).toBe(50);

    const credits = awardUnlockedBadgeRewards(progress, (badge) =>
      badge.id === 'first_step'
        ? useXpStore.getState().creditXp({
            key: badgeUnlockLedgerKey(badge.id),
            amount: badge.karmaReward,
            day: '2026-06-15',
          }).awarded
        : 0,
    );
    expect(credits.find((c) => c.badgeId === 'first_step')?.awarded).toBe(50);
    expect(selectActiveSnapshot(useXpStore.getState()).totalXp).toBe(50);
  });

  it('kilitli rozetler ödemez', () => {
    const progress = evaluateBadges([], { played: false, highScore: 0 });
    const eliteCritic = progress.find((p) => p.badge.id === 'elite_critic')!;
    expect(eliteCritic.isUnlocked).toBe(false);

    const credited: string[] = [];
    awardUnlockedBadgeRewards(progress, (badge) => {
      credited.push(badge.id);
      return badge.karmaReward;
    });
    expect(credited).not.toContain('elite_critic');
  });
});
