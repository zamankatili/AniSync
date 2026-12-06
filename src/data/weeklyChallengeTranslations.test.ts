import { describe, it, expect } from 'vitest';
import { WEEKLY_50_CHALLENGE_BANK } from './weeklyChallengeBank';
import { WEEKLY_QUESTION_TRANSLATIONS_EN } from './weeklyChallengeTranslations';
import { WEEKLY_QUESTION_TRANSLATIONS_JA } from './weeklyChallengeTranslationsJa';
import { WEEKLY_QUESTION_TRANSLATIONS_FR } from './weeklyChallengeTranslationsFr';
import type { WeeklyQuestionTranslation } from './weeklyChallengeTranslations';

const LANG_MAPS: Record<string, Record<string, WeeklyQuestionTranslation>> = {
  en: WEEKLY_QUESTION_TRANSLATIONS_EN,
  ja: WEEKLY_QUESTION_TRANSLATIONS_JA,
  fr: WEEKLY_QUESTION_TRANSLATIONS_FR,
};

describe('weekly challenge per-language translations', () => {
  it('bank has exactly 50 questions', () => {
    expect(WEEKLY_50_CHALLENGE_BANK.length).toBe(50);
  });

  for (const [lang, map] of Object.entries(LANG_MAPS)) {
    it(`[${lang}] covers every bank question with a distinct non-empty question`, () => {
      for (const q of WEEKLY_50_CHALLENGE_BANK) {
        const tr = map[q.id];
        expect(tr, `missing ${lang} translation for ${q.id}`).toBeDefined();
        expect(tr!.question.trim().length).toBeGreaterThan(0);
        expect(tr!.question).not.toBe(q.question);
      }
    });

    it(`[${lang}] aligns option translations with the bank option count`, () => {
      for (const q of WEEKLY_50_CHALLENGE_BANK) {
        const tr = map[q.id]!;
        expect(tr.options.length, `option count mismatch for ${q.id} [${lang}]`).toBe(q.options.length);
        for (const opt of tr.options) {
          expect(opt.trim().length).toBeGreaterThan(0);
        }
      }
    });

    it(`[${lang}] translates explanations wherever the Turkish source has one`, () => {
      for (const q of WEEKLY_50_CHALLENGE_BANK) {
        if (q.explanation) {
          const tr = map[q.id]!;
          expect(tr.explanation?.trim().length, `missing ${lang} explanation for ${q.id}`).toBeGreaterThan(0);
        }
      }
    });

    it(`[${lang}] has no orphan translations for unknown question ids`, () => {
      const bankIds = new Set(WEEKLY_50_CHALLENGE_BANK.map((q) => q.id));
      for (const id of Object.keys(map)) {
        expect(bankIds.has(id), `orphan ${lang} translation ${id}`).toBe(true);
      }
    });
  }
});
