import { describe, expect, it } from 'vitest';
import { getCampaignById, type Campaign } from '../data/campaigns';
import {
  deriveAllExpeditionProgress,
  deriveExpeditionProgress,
  emptyRetentionProgress,
  sanitizeRetentionProgress,
  type RetentionWatchItem,
} from './retentionProgress';
import { CAMPAIGNS } from '../data/campaigns';

function entry(
  malId: number,
  opts: Partial<Omit<RetentionWatchItem, 'anime'>> = {},
): RetentionWatchItem {
  return {
    status: opts.status ?? 'plan_to_watch',
    userScore: opts.userScore ?? 0,
    episodesWatched: opts.episodesWatched ?? 0,
    anime: { mal_id: malId },
  };
}

const NO_KNOWLEDGE = { challengeDaysCompleted: [] as number[], musicDailyCompleted: false };

function firstSteps(): Campaign {
  const campaign = getCampaignById('first-steps');
  if (!campaign) throw new Error('first-steps seferi yok');
  return campaign;
}

describe('retentionProgress — adım fiilleri', () => {
  it('add: kayıtta var olmak yeter (durum ne olursa olsun)', () => {
    const progress = deriveExpeditionProgress(firstSteps(), [entry(50265)], NO_KNOWLEDGE);
    expect(progress.stepsDone).toEqual(['first-add-spyxfamily']);
    expect(progress.currentStepId).toBe('first-watch-spyxfamily');
    expect(progress.started).toBe(true);
    expect(progress.completed).toBe(false);
  });

  it('watch-first: episodesWatched ≥ 1 ister', () => {
    const def = firstSteps();
    expect(deriveExpeditionProgress(def, [entry(50265, { episodesWatched: 0 })], NO_KNOWLEDGE).stepsDone)
      .toEqual(['first-add-spyxfamily']);
    const started = deriveExpeditionProgress(
      def,
      [entry(50265, { status: 'watching', episodesWatched: 1 })],
      NO_KNOWLEDGE,
    );
    expect(started.stepsDone).toEqual(['first-add-spyxfamily', 'first-watch-spyxfamily']);
  });

  it('complete: yalnız completed durumu sayar', () => {
    const def = firstSteps();
    const watching = deriveExpeditionProgress(
      def,
      [entry(50265, { status: 'watching', episodesWatched: 12 })],
      NO_KNOWLEDGE,
    );
    expect(watching.completed).toBe(false);
    expect(watching.currentStepId).toBe('first-complete-spyxfamily');

    const done = deriveExpeditionProgress(
      def,
      [entry(50265, { status: 'completed', episodesWatched: 12 })],
      NO_KNOWLEDGE,
    );
    expect(done).toMatchObject({
      stepsDone: ['first-add-spyxfamily', 'first-watch-spyxfamily', 'first-complete-spyxfamily'],
      currentStepId: null,
      completed: true,
      totalSteps: 3,
    });
  });

  it('rate: userScore > 0 ister (90’lar seferindeki rate halkası yok; sentetik tanımda doğrulanır)', () => {
    const def: Campaign = {
      id: 'synthetic',
      titleTr: 'Sentetik',
      descriptionTr: 'Sentetik',
      focus: { kind: 'starter' },
      lastVerified: '2026-12-07',
      steps: [{ id: 'synthetic-rate', malId: 50265, verb: 'rate' }],
    };
    expect(deriveExpeditionProgress(def, [entry(50265)], NO_KNOWLEDGE).stepsDone).toEqual([]);
    expect(
      deriveExpeditionProgress(def, [entry(50265, { userScore: 1 })], NO_KNOWLEDGE).stepsDone,
    ).toEqual(['synthetic-rate']);
  });

  it('başka eserin kanıtı adıma yazılmaz (mal_id eşlemesi şart)', () => {
    const progress = deriveExpeditionProgress(
      firstSteps(),
      [entry(1, { status: 'completed', episodesWatched: 26, userScore: 10 })],
      NO_KNOWLEDGE,
    );
    expect(progress.stepsDone).toEqual([]);
    expect(progress.currentStepId).toBe('first-add-spyxfamily');
    expect(progress.started).toBe(false);
  });

  it('sıralı ama kilitleyici değil: sonraki adım önce bitse de currentStep ilk eksiktir', () => {
    const def = getCampaignById('nineties-classics')!;
    const progress = deriveExpeditionProgress(
      def,
      [entry(30, { status: 'completed', episodesWatched: 26 })],
      NO_KNOWLEDGE,
    );
    expect(progress.stepsDone).toEqual(['nineties-complete-evangelion']);
    expect(progress.currentStepId).toBe('nineties-add-bebop');
  });
});

describe('retentionProgress — knowledge adımı', () => {
  const nineties = () => getCampaignById('nineties-classics')!;

  it('gün koşulsuz knowledge adımı: herhangi bir challenge günü veya müzik günlüğü yeter', () => {
    const byDay = deriveExpeditionProgress(nineties(), [], {
      challengeDaysCompleted: [3],
      musicDailyCompleted: false,
    });
    expect(byDay.stepsDone).toContain('nineties-knowledge');

    const byMusic = deriveExpeditionProgress(nineties(), [], {
      challengeDaysCompleted: [],
      musicDailyCompleted: true,
    });
    expect(byMusic.stepsDone).toContain('nineties-knowledge');

    const none = deriveExpeditionProgress(nineties(), [], NO_KNOWLEDGE);
    expect(none.stepsDone).not.toContain('nineties-knowledge');
  });

  it('gün koşullu knowledge adımı (Seinen/Salı): yalnız o gün sayılır', () => {
    const seinen = getCampaignById('seinen-expedition')!;
    const monday = deriveExpeditionProgress(seinen, [], {
      challengeDaysCompleted: [0],
      musicDailyCompleted: false,
    });
    expect(monday.stepsDone).not.toContain('seinen-knowledge');

    const tuesday = deriveExpeditionProgress(seinen, [], {
      challengeDaysCompleted: [1],
      musicDailyCompleted: false,
    });
    expect(tuesday.stepsDone).toContain('seinen-knowledge');
  });

  it('knowledge girdisi tanımsızsa adım yapılmamış sayılır', () => {
    const progress = deriveExpeditionProgress(firstSteps(), [entry(50265, { status: 'completed', episodesWatched: 12 })]);
    expect(progress.completed).toBe(true);
  });
});

describe('retentionProgress — toplu türetme ve boş sefer', () => {
  it('deriveAllExpeditionProgress tüm seferleri aynı kanıtla türetir', () => {
    const all = deriveAllExpeditionProgress(
      CAMPAIGNS,
      [entry(50265, { status: 'completed', episodesWatched: 12 })],
      NO_KNOWLEDGE,
    );
    expect(all.map((p) => p.campaignId)).toEqual(CAMPAIGNS.map((c) => c.id));
    expect(all.find((p) => p.campaignId === 'first-steps')?.completed).toBe(true);
    expect(all.find((p) => p.campaignId === 'nineties-classics')?.completed).toBe(false);
  });

  it('boş adımlı sefer asla tamamlanmış sayılmaz', () => {
    const def: Campaign = {
      id: 'empty',
      titleTr: 'Boş',
      descriptionTr: 'Boş',
      focus: { kind: 'starter' },
      lastVerified: '2026-12-07',
      steps: [],
    };
    expect(deriveExpeditionProgress(def, [], NO_KNOWLEDGE)).toEqual({
      campaignId: 'empty',
      stepsDone: [],
      currentStepId: null,
      started: false,
      completed: false,
      totalSteps: 0,
    });
  });
});

describe('retentionProgress — sanitizer (alan bazlı fail-closed)', () => {
  it('bozuk girdiyi boş v1 dokümanına indirir', () => {
    for (const raw of [null, undefined, 42, 'metin', [], true]) {
      expect(sanitizeRetentionProgress(raw)).toEqual(emptyRetentionProgress());
    }
  });

  it('geçerli dokümanı aynen korur; bilinmeyen alanları düşürür', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: ['nineties-classics', 'first-steps'],
      masteryUnlocked: ['genre:action:2', 'era:1990s:1'],
      bilinmeyen: 'düşmeli',
      nested: { a: 1 },
    });
    expect(clean).toEqual({
      v: 1,
      startedExpeditions: ['nineties-classics', 'first-steps'],
      masteryUnlocked: ['genre:action:2', 'era:1990s:1'],
    });
  });

  it('bozuk alan düşer, sağlam alan korunur (alan bazlı)', () => {
    const clean = sanitizeRetentionProgress({
      v: 'bozuk',
      startedExpeditions: 'dizi değil',
      masteryUnlocked: ['genre:action:1'],
    });
    expect(clean).toEqual({ v: 1, startedExpeditions: [], masteryUnlocked: ['genre:action:1'] });
  });

  it('dizi girdilerinde metin olmayanı, boşluğu ve 64’ten uzunları eler; tekilleştirir', () => {
    const clean = sanitizeRetentionProgress({
      v: 1,
      startedExpeditions: [' first-steps ', '', 42, null, 'first-steps', 'x'.repeat(65), 'seinen-expedition'],
      masteryUnlocked: [true, 'era:1990s:1', 'era:1990s:1'],
    });
    expect(clean.startedExpeditions).toEqual(['first-steps', 'seinen-expedition']);
    expect(clean.masteryUnlocked).toEqual(['era:1990s:1']);
  });

  it('liste uzunlukları tavanlarda durur', () => {
    const started = Array.from({ length: 80 }, (_, i) => `campaign-${i}`);
    const clean = sanitizeRetentionProgress({ v: 1, startedExpeditions: started, masteryUnlocked: [] });
    expect(clean.startedExpeditions).toHaveLength(50);
  });
});
