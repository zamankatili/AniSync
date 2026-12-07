import { describe, expect, it } from 'vitest';
import { CAMPAIGNS, getCampaignById } from '../data/campaigns';
import {
  SEASON_DEFINITIONS,
  SEASON_MILESTONE_KEYS,
  getSeasonDefinition,
  type SeasonDefinition,
} from '../data/seasons';
import { getSeason } from './ambience/season';
import { sanitizeRetentionProgress, type ExpeditionProgress } from './retentionProgress';
import { deriveSeasonMilestones, deriveWelcomeBack, getCurrentSeason } from './seasonJourney';

/** Yerel saatle öğlen: ay sınırları saat dilimi kaymasına takılmaz. */
const at = (year: number, monthIndex: number, day = 15): Date =>
  new Date(year, monthIndex, day, 12, 0, 0);

function progress(
  campaignId: string,
  stepsDoneCount: number,
  totalSteps: number,
  completed = false,
): ExpeditionProgress {
  return {
    campaignId,
    stepsDone: Array.from({ length: stepsDoneCount }, (_, i) => `step-${i}`),
    currentStepId: completed ? null : 'step-next',
    started: stepsDoneCount > 0,
    completed,
    totalSteps,
  };
}

function statusOf(states: ReturnType<typeof deriveSeasonMilestones>, key: string): string {
  return states.find((s) => s.key === key)?.status ?? 'missing';
}

describe('getCurrentSeason — sezon id sınırları (takvimsel)', () => {
  it('Aralık, bir sonraki yılın kışına yazılır; Ocak/Şubat aynı id’yi paylaşır', () => {
    expect(getCurrentSeason(at(2026, 11))).toMatchObject({
      seasonId: '2027-winter',
      seasonKey: 'winter',
      seasonYear: 2027,
    });
    expect(getCurrentSeason(at(2027, 0)).seasonId).toBe('2027-winter');
    expect(getCurrentSeason(at(2027, 1)).seasonId).toBe('2027-winter');
  });

  it('Mart–Nisan–Mayıs bahar, Haziran–Ağustos yaz, Eylül–Kasım sonbahar', () => {
    expect(getCurrentSeason(at(2026, 2)).seasonId).toBe('2026-spring');
    expect(getCurrentSeason(at(2026, 3)).seasonId).toBe('2026-spring');
    expect(getCurrentSeason(at(2026, 4)).seasonId).toBe('2026-spring');
    expect(getCurrentSeason(at(2026, 5)).seasonId).toBe('2026-summer');
    expect(getCurrentSeason(at(2026, 7)).seasonId).toBe('2026-summer');
    expect(getCurrentSeason(at(2026, 8)).seasonId).toBe('2026-autumn');
    expect(getCurrentSeason(at(2026, 10)).seasonId).toBe('2026-autumn');
  });

  it('ay sınırları: 28 Şubat kış kalır, 1 Mart bahara döner', () => {
    expect(getCurrentSeason(at(2026, 1, 28)).seasonKey).toBe('winter');
    expect(getCurrentSeason(at(2026, 2, 1)).seasonKey).toBe('spring');
    expect(getCurrentSeason(at(2026, 11, 1)).seasonId).toBe('2027-winter');
  });

  it('yarımküre sezonu etkilemez: Haziran güneyde kış olsa da takvim yazı verir', () => {
    const june = at(2026, 5);
    // Ambiyans güney yarımkürede tersini söyler; sezon yolculuğu takvimseldir.
    expect(getSeason(june, 'south')).toBe('winter');
    expect(getCurrentSeason(june).seasonKey).toBe('summer');
    expect(getCurrentSeason(june).seasonId).toBe('2026-summer');

    const december = at(2026, 11);
    expect(getSeason(december, 'south')).toBe('summer');
    expect(getCurrentSeason(december).seasonKey).toBe('winter');
  });

  it('seasonDef aktif sezonla tutarlı gelir', () => {
    const current = getCurrentSeason(at(2026, 8));
    expect(current.seasonDef).toBe(getSeasonDefinition('autumn'));
    expect(current.seasonDef.expeditionId).toBe('seinen-expedition');
  });
});

describe('seasons — tanım eşlemeleri', () => {
  it('dört mevsim tanımlı; expeditionId’ler gerçek seferlere işaret eder', () => {
    expect(SEASON_DEFINITIONS.map((d) => d.seasonKey)).toEqual([
      'winter',
      'spring',
      'summer',
      'autumn',
    ]);
    for (const def of SEASON_DEFINITIONS) {
      expect(getCampaignById(def.expeditionId), def.seasonKey).toBeDefined();
    }
  });

  it('kış nineties-classics, bahar first-steps, sonbahar seinen-expedition', () => {
    expect(getSeasonDefinition('winter')).toMatchObject({
      titleTr: 'Kış Seferi Sezonu',
      expeditionId: 'nineties-classics',
    });
    expect(getSeasonDefinition('spring')).toMatchObject({
      titleTr: 'Bahar Premierleri',
      expeditionId: 'first-steps',
    });
    expect(getSeasonDefinition('autumn')).toMatchObject({
      titleTr: 'Sonbahar Ustalık',
      expeditionId: 'seinen-expedition',
    });
  });

  it('yaz en uzun sefere bağlı (6’şar adımlık eşitlikte ilk en-uzun: nineties-classics)', () => {
    const maxSteps = Math.max(...CAMPAIGNS.map((c) => c.steps.length));
    expect(maxSteps).toBe(6);
    const summer = getSeasonDefinition('summer');
    expect(summer.titleTr).toBe('Yaz Maratonu');
    expect(getCampaignById(summer.expeditionId)?.steps.length).toBe(maxSteps);
    expect(summer.expeditionId).toBe('nineties-classics');
  });

  it('her tanım §5.6 halkalarını kanıt türleriyle taşır', () => {
    for (const def of SEASON_DEFINITIONS) {
      expect(def.milestones.map((m) => m.key)).toEqual([...SEASON_MILESTONE_KEYS]);
      expect(def.milestones.map((m) => m.evidence)).toEqual([
        'season_viewed',
        'expedition_progress',
        'expedition_completed',
        'community_activity',
      ]);
    }
  });
});

describe('deriveSeasonMilestones — kanıt türetme', () => {
  const winter: SeasonDefinition = getSeasonDefinition('winter'); // nineties-classics, 6 adım

  it('started viewed bayrağına, community girdiye bağlı; sıra/kanıt tanımdan gelir', () => {
    const states = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: null,
      communityDone: false,
      viewed: false,
    });
    expect(states.map((s) => s.key)).toEqual(['started', 'midpoint', 'final', 'community']);
    expect(states.map((s) => s.evidence)).toEqual(winter.milestones.map((m) => m.evidence));
    expect(states.map((s) => s.status)).toEqual(['pending', 'pending', 'pending', 'pending']);

    const opened = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: undefined,
      communityDone: true,
      viewed: true,
    });
    expect(statusOf(opened, 'started')).toBe('done');
    expect(statusOf(opened, 'community')).toBe('done');
    expect(statusOf(opened, 'midpoint')).toBe('pending');
  });

  it('midpoint: adımların yarısından azı pending, tam yarısı done', () => {
    const below = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: progress('nineties-classics', 2, 6),
      communityDone: false,
      viewed: true,
    });
    expect(statusOf(below, 'midpoint')).toBe('pending');

    const half = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: progress('nineties-classics', 3, 6),
      communityDone: false,
      viewed: true,
    });
    expect(statusOf(half, 'midpoint')).toBe('done');
    expect(statusOf(half, 'final')).toBe('pending');
  });

  it('midpoint tek adımda da ≥ yarısı kuralı: 3 adımlık seferde 1 adım yetmez, 2 yeter', () => {
    const spring = getSeasonDefinition('spring'); // first-steps, 3 adım
    const one = deriveSeasonMilestones({
      seasonDef: spring,
      expeditionProgress: progress('first-steps', 1, 3),
      communityDone: false,
      viewed: true,
    });
    expect(statusOf(one, 'midpoint')).toBe('pending');

    const two = deriveSeasonMilestones({
      seasonDef: spring,
      expeditionProgress: progress('first-steps', 2, 3),
      communityDone: false,
      viewed: true,
    });
    expect(statusOf(two, 'midpoint')).toBe('done');
  });

  it('final yalnız sefer tamamlanınca done (ve midpoint de doludur)', () => {
    const done = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: progress('nineties-classics', 6, 6, true),
      communityDone: true,
      viewed: true,
    });
    expect(done.map((s) => s.status)).toEqual(['done', 'done', 'done', 'done']);
  });

  it('boş sefer (totalSteps 0) midpoint’i kendiliğinden done yapmaz', () => {
    const empty = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: progress('nineties-classics', 0, 0, false),
      communityDone: false,
      viewed: false,
    });
    expect(statusOf(empty, 'midpoint')).toBe('pending');
    expect(statusOf(empty, 'final')).toBe('pending');
  });

  it('başka seferin ilerlemesi bu sezonun sefer halkalarına yazılmaz', () => {
    const wrong = deriveSeasonMilestones({
      seasonDef: winter,
      expeditionProgress: progress('seinen-expedition', 6, 6, true),
      communityDone: false,
      viewed: true,
    });
    expect(statusOf(wrong, 'midpoint')).toBe('pending');
    expect(statusOf(wrong, 'final')).toBe('pending');
    expect(statusOf(wrong, 'started')).toBe('done');
  });
});

describe('deriveWelcomeBack — gap<7 null, ≥7 yapılandırılmış özet', () => {
  it('7 günden az boşlukta özet yok', () => {
    expect(deriveWelcomeBack({ gapDays: 0, bestStreak: 12, currentStreak: 5 })).toBeNull();
    expect(deriveWelcomeBack({ gapDays: 6, bestStreak: 12, currentStreak: 5 })).toBeNull();
    expect(deriveWelcomeBack({ gapDays: Number.NaN, bestStreak: 1, currentStreak: 1 })).toBeNull();
  });

  it('tam 7 gün ve üzeri özet üretir; seri değerleri olduğu gibi taşınır', () => {
    expect(deriveWelcomeBack({ gapDays: 7, bestStreak: 21, currentStreak: 1 })).toEqual({
      gapDays: 7,
      bestStreak: 21,
      currentStreak: 1,
      nextStepKind: 'none',
      nextExpeditionStepLabel: null,
      seasonActiveLabel: null,
    });
    expect(deriveWelcomeBack({ gapDays: 30, bestStreak: 21, currentStreak: 3 })?.gapDays).toBe(30);
  });

  it('nextStepKind: sefer adımı etiketi varsa expedition, yalnız sezon etiketi varsa season', () => {
    const both = deriveWelcomeBack({
      gapDays: 9,
      bestStreak: 10,
      currentStreak: 2,
      nextExpeditionStepLabel: '  Bebop’u bitir ',
      seasonActiveLabel: 'Kış Seferi Sezonu sürüyor',
    });
    expect(both).toMatchObject({
      nextStepKind: 'expedition',
      nextExpeditionStepLabel: 'Bebop’u bitir',
      seasonActiveLabel: 'Kış Seferi Sezonu sürüyor',
    });

    const seasonOnly = deriveWelcomeBack({
      gapDays: 9,
      bestStreak: 10,
      currentStreak: 2,
      nextExpeditionStepLabel: '   ',
      seasonActiveLabel: ' Sonbahar Ustalık sürüyor ',
    });
    expect(seasonOnly).toMatchObject({
      nextStepKind: 'season',
      nextExpeditionStepLabel: null,
      seasonActiveLabel: 'Sonbahar Ustalık sürüyor',
    });
  });

  it('negatif/sonlu olmayan seri girdileri 0’a iner (kopya üretmez, alan döndürür)', () => {
    const summary = deriveWelcomeBack({ gapDays: 8, bestStreak: -3, currentStreak: Number.NaN });
    expect(summary).toMatchObject({ bestStreak: 0, currentStreak: 0 });
  });
});

describe('retentionProgress sanitizer — seasonProgress alanı', () => {
  it('sağlam seasonProgress aynen korunur', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: ['nineties-classics'],
      masteryUnlocked: ['genre:action:1'],
      seasonProgress: {
        seasonId: '2027-winter',
        milestones: ['started', 'midpoint'],
        completedAt: '2027-02-20T12:00:00.000Z',
      },
    });
    expect(clean).toEqual({
      v: 1,
      startedExpeditions: ['nineties-classics'],
      masteryUnlocked: ['genre:action:1'],
      seasonProgress: {
        seasonId: '2027-winter',
        milestones: ['started', 'midpoint'],
        completedAt: '2027-02-20T12:00:00.000Z',
      },
    });
  });

  it('eski dokümanda seasonProgress yoksa alan eklenmez, diğerleri korunur', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: ['first-steps'],
      masteryUnlocked: [],
    });
    expect(clean).toEqual({
      v: 1,
      startedExpeditions: ['first-steps'],
      masteryUnlocked: [],
    });
    expect(clean.seasonProgress).toBeUndefined();
  });

  it('bozuk seasonProgress (metin/dizi/sayı) düşer, doküman korunur', () => {
    for (const bad of ['2026-winter', [], 42, true]) {
      const clean = sanitizeRetentionProgress({
        v: 1,
        startedExpeditions: ['first-steps'],
        masteryUnlocked: ['era:1990s:1'],
        seasonProgress: bad,
      });
      expect(clean.seasonProgress).toBeUndefined();
      expect(clean.startedExpeditions).toEqual(['first-steps']);
      expect(clean.masteryUnlocked).toEqual(['era:1990s:1']);
    }
  });

  it('biçim dışı seasonId alanı düşürür', () => {
    for (const seasonId of [42, '', 'winter', '2026-kis', 'winter-2026', '26-winter', null]) {
      const clean = sanitizeRetentionProgress({
        v: 1,
        startedExpeditions: [],
        masteryUnlocked: [],
        seasonProgress: { seasonId, milestones: ['started'] },
      });
      expect(clean.seasonProgress, String(seasonId)).toBeUndefined();
    }
  });

  it('milestones: bilinen anahtarlar kalır; metin olmayan/bilinmeyen/tekrar elenir', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: [],
      masteryUnlocked: [],
      seasonProgress: {
        seasonId: '2026-spring',
        milestones: ['started', 42, '', 'bilinmeyen', ' midpoint ', 'started'],
      },
    });
    expect(clean.seasonProgress).toEqual({
      seasonId: '2026-spring',
      milestones: ['started', 'midpoint'],
    });
  });

  it('milestones dizi değilse boş listeye iner; seasonProgress (geçerli id) korunur', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: [],
      masteryUnlocked: [],
      seasonProgress: { seasonId: '2026-summer', milestones: 'started' },
    });
    expect(clean.seasonProgress).toEqual({ seasonId: '2026-summer', milestones: [] });
  });

  it('bozuk completedAt yalnız alanı düşürür; bilinmeyen iç alanlar elenir', () => {
    for (const completedAt of [42, 'tarih değil', 'x'.repeat(65)]) {
      const clean = sanitizeRetentionProgress({
        v: 1,
        startedExpeditions: ['first-steps'],
        masteryUnlocked: [],
        seasonProgress: {
          seasonId: '2026-autumn',
          milestones: ['started', 'final'],
          completedAt,
          bilinmeyen: 'düşmeli',
        },
      });
      expect(clean.seasonProgress).toEqual({
        seasonId: '2026-autumn',
        milestones: ['started', 'final'],
      });
      expect(clean.startedExpeditions).toEqual(['first-steps']);
    }
  });
});
