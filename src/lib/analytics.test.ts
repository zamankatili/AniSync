import { describe, expect, it } from 'vitest';
import {
  ALLOWED_EVENT_PARAMS,
  getAnalyticsConsent,
  isAnalyticsConfigured,
  sanitizeAnalyticsPath,
  sanitizeEventName,
  sanitizeEventParams,
  PROGRESS_EVENTS,
  TASTE_LOOP_EVENTS,
  trackConversionOnce,
  trackEvent,
  trackPageView,
} from './analytics';

describe('analytics', () => {
  it('stays disabled when no GA4 id is configured', () => {
    // Test ortamında VITE_GA4_ID tanımsız; hiçbir şey yüklenmemeli.
    expect(isAnalyticsConfigured()).toBe(false);
    expect(trackPageView('/anime/16498')).toBeUndefined();
    expect(trackEvent('game_start', { mode: 'voice' })).toBe(false);
  });

  it('defaults to unset consent without storage access', () => {
    expect(getAnalyticsConsent()).toBe('unset');
  });

  it('strips query strings and hashes from page paths', () => {
    expect(sanitizeAnalyticsPath('/calendar?month=11#top')).toBe('/calendar');
    expect(sanitizeAnalyticsPath('/')).toBe('/');
    expect(sanitizeAnalyticsPath('')).toBe('/');
  });

  it('redacts identity segments in known routes', () => {
    expect(sanitizeAnalyticsPath('/anime/16498')).toBe('/anime/:id');
    expect(sanitizeAnalyticsPath('/media/anilist:154587')).toBe('/media/:id');
    expect(sanitizeAnalyticsPath('/watch-party/room-42')).toBe('/watch-party/:id');
    expect(sanitizeAnalyticsPath('/profile/AbC123')).toBe('/profile/:id');
  });

  it('keeps non-identity routes readable', () => {
    expect(sanitizeAnalyticsPath('/voice-duel')).toBe('/voice-duel');
    expect(sanitizeAnalyticsPath('/lore')).toBe('/lore');
  });

  it('keeps taste-loop event names within the GA4 allowlist', () => {
    Object.values(TASTE_LOOP_EVENTS).forEach((name) => {
      expect(sanitizeEventName(name)).toBe(name);
      expect(name).toMatch(/^[a-z][a-z0-9_]{2,39}$/);
    });
  });

  it('keeps progress event names within the GA4 allowlist', () => {
    expect(PROGRESS_EVENTS).toEqual({
      XP_AWARDED: 'xp_awarded',
      LEVEL_UP: 'level_up',
      STREAK_DAY: 'streak_day',
      BADGE_UNLOCKED: 'badge_unlocked',
      WEEKLY_ANSWERED: 'weekly_answered',
      WEEKLY_DAY_COMPLETE: 'weekly_day_complete',
      EXPEDITION_STARTED: 'expedition_started',
      EXPEDITION_STEP_DONE: 'expedition_step_done',
      EXPEDITION_COMPLETED: 'expedition_completed',
      MASTERY_TIER_UNLOCKED: 'mastery_tier_unlocked',
      EXPLORATION_MAP_OPENED: 'exploration_map_opened',
      EXPLORATION_REGION_OPENED: 'exploration_region_opened',
      SEASON_VIEWED: 'season_viewed',
      SEASON_MILESTONE_DONE: 'season_milestone_done',
      SEASON_COMPLETED: 'season_completed',
      WELCOME_BACK_SHOWN: 'welcome_back_shown',
      WELCOME_BACK_QUEST_DONE: 'welcome_back_quest_done',
    });
    Object.values(PROGRESS_EVENTS).forEach((name) => {
      expect(sanitizeEventName(name)).toBe(name);
      expect(name).toMatch(/^[a-z][a-z0-9_]{2,39}$/);
    });
  });

  it('keeps only allowlisted progress parameters (numbers/categories, no PII)', () => {
    expect(sanitizeEventParams({
      source: 'daily_login',
      count: 10,
      difficulty: 'hard',
      email: 'user@example.com',
      uid: 'abc123',
      note: 'x'.repeat(41),
    })).toEqual({ source: 'daily_login', count: 10, difficulty: 'hard' });
    expect(sanitizeEventParams({ result: 'badge_id_that_is_too_long_for_ga4'.padEnd(41, 'x') }))
      .toEqual({});
    expect(sanitizeEventParams({ count: Number.NaN, mode: '3' })).toEqual({ mode: '3' });
  });

  it('never sends progress events while measurement is disabled', () => {
    for (const name of Object.values(PROGRESS_EVENTS)) {
      expect(trackEvent(name, { count: 1 })).toBe(false);
    }
  });

  it('rejects unsafe custom event names', () => {
    expect(sanitizeEventName('game_start')).toBe('game_start');
    expect(sanitizeEventName('Game Start')).toBeNull();
    expect(sanitizeEventName('x')).toBeNull();
    expect(sanitizeEventName('a'.repeat(60))).toBeNull();
  });

  it('drops unknown or unsafe event parameters', () => {
    const params = sanitizeEventParams({
      mode: 'voice',
      difficulty: 'zor',
      count: 10,
      result: true,
      email: 'user@example.com',
      note: 'x'.repeat(41),
      nested: { a: 1 },
      empty: '',
    });

    expect(params).toEqual({ mode: 'voice', difficulty: 'zor', count: 10, result: true });
    for (const key of Object.keys(params)) {
      expect(ALLOWED_EVENT_PARAMS).toContain(key);
    }
  });

  it('never sends conversions while measurement is disabled', () => {
    // GA4 kimliği tanımsız: dönüşüm ne gönderilir ne de işaretlenir.
    expect(trackConversionOnce('signup', 'signup', { surface: 'email' })).toBe(false);
    expect(trackConversionOnce('first_game_finish', 'first_game_finish', { surface: 'voice_duel' })).toBe(false);
  });

  it('rejects unsafe conversion keys', () => {
    expect(trackConversionOnce('Signup', 'signup')).toBe(false);
    expect(trackConversionOnce('a', 'signup')).toBe(false);
    expect(trackConversionOnce('../etc', 'signup')).toBe(false);
  });
});
