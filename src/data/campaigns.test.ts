import { describe, expect, it } from 'vitest';
import { CAMPAIGNS, getCampaignById, type CampaignStepVerb } from './campaigns';

/**
 * AniList `Media(idMal)` ile 2026-12-07'de tek tek doğrulanmış kayıtlar.
 * Sefer adımlarındaki her malId bu listeden gelmek zorundadır; doğrulanmamış
 * kimlik eklenirse bu test kırmızıya döner.
 */
const VERIFIED_MAL_IDS = new Map<number, string>([
  [1, 'Cowboy Bebop'],
  [30, 'Neon Genesis Evangelion'],
  [339, 'Serial Experiments Lain'],
  [33, 'Berserk'],
  [19, 'Monster'],
  [467, 'Ghost in the Shell: Stand Alone Complex'],
  [13601, 'PSYCHO-PASS'],
  [50265, 'SPY x FAMILY'],
]);

const VALID_VERBS: CampaignStepVerb[] = ['add', 'watch-first', 'complete', 'rate', 'knowledge'];

describe('campaigns — veri bütünlüğü', () => {
  it('en az üç sefer tanımlar: 90’lar, Seinen ve kısa başlangıç', () => {
    expect(CAMPAIGNS.length).toBeGreaterThanOrEqual(3);
    expect(getCampaignById('nineties-classics')?.focus).toEqual({
      kind: 'era',
      fromYear: 1990,
      toYear: 1999,
    });
    expect(getCampaignById('seinen-expedition')?.focus).toEqual({
      kind: 'genre',
      genreKey: 'seinen',
    });
    expect(getCampaignById('first-steps')?.focus).toEqual({ kind: 'starter' });
    expect(getCampaignById('does-not-exist')).toBeUndefined();
  });

  it('kimlikler ve adım kimlikleri benzersizdir', () => {
    const ids = CAMPAIGNS.map((campaign) => campaign.id);
    expect(new Set(ids).size).toBe(ids.length);

    const stepIds = CAMPAIGNS.flatMap((campaign) => campaign.steps.map((step) => step.id));
    expect(new Set(stepIds).size).toBe(stepIds.length);
    expect(stepIds.length).toBeGreaterThan(0);
  });

  it('her adımın malId’si AniList ile doğrulanmış listeden gelir', () => {
    for (const campaign of CAMPAIGNS) {
      for (const step of campaign.steps) {
        expect(
          VERIFIED_MAL_IDS.has(step.malId),
          `${campaign.id}/${step.id}: malId ${step.malId} doğrulanmış listede yok`,
        ).toBe(true);
        expect(step.malId).toBeGreaterThan(0);
      }
    }
  });

  it('fiiller izinli kümeden gelir ve knowledge günü (varsa) 0-7 aralığındadır', () => {
    for (const campaign of CAMPAIGNS) {
      for (const step of campaign.steps) {
        expect(VALID_VERBS).toContain(step.verb);
        if (step.knowledgeDayIndex !== undefined) {
          expect(step.verb).toBe('knowledge');
          expect(step.knowledgeDayIndex).toBeGreaterThanOrEqual(0);
          expect(step.knowledgeDayIndex).toBeLessThanOrEqual(7);
        }
      }
    }
  });

  it('her seferin son kontrol tarihi geçerli bir YYYY-MM-DD değeridir', () => {
    for (const campaign of CAMPAIGNS) {
      expect(campaign.lastVerified, campaign.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(campaign.lastVerified)), campaign.id).toBe(false);
      expect(campaign.steps.length, campaign.id).toBeGreaterThan(0);
      expect(campaign.titleTr.trim().length, campaign.id).toBeGreaterThan(0);
    }
  });

  it('İlk Adımlar tam üç adımlıdır: add → watch-first → complete (tek eser)', () => {
    const firstSteps = getCampaignById('first-steps')!;
    expect(firstSteps.steps.map((step) => step.verb)).toEqual(['add', 'watch-first', 'complete']);
    expect(new Set(firstSteps.steps.map((step) => step.malId)).size).toBe(1);
  });

  it('Seinen seferinin bilgi halkası Salı (dayIndex 1) gününe bağlıdır', () => {
    const seinen = getCampaignById('seinen-expedition')!;
    const knowledgeStep = seinen.steps.find((step) => step.verb === 'knowledge');
    expect(knowledgeStep?.knowledgeDayIndex).toBe(1);
  });
});
