import { describe, it, expect } from 'vitest';
import { WEEKLY_50_CHALLENGE_BANK } from './weeklyChallengeBank';
import { WEEKLY_QUESTION_TRANSLATIONS_EN } from './weeklyChallengeTranslations';

describe('weekly challenge EN translations', () => {
  it('covers every bank question with a non-empty English question', () => {
    expect(WEEKLY_50_CHALLENGE_BANK.length).toBe(50);
    for (const q of WEEKLY_50_CHALLENGE_BANK) {
      const tr = WEEKLY_QUESTION_TRANSLATIONS_EN[q.id];
      expect(tr, `missing EN translation for ${q.id}`).toBeDefined();
      expect(tr!.question.trim().length).toBeGreaterThan(0);
      // Çeviri gerçekten farklı metin olmalı (kopyala-yapıştır kaçağı yok):
      expect(tr!.question).not.toBe(q.question);
    }
  });

  it('aligns option translations with the bank option count per question', () => {
    for (const q of WEEKLY_50_CHALLENGE_BANK) {
      const tr = WEEKLY_QUESTION_TRANSLATIONS_EN[q.id]!;
      expect(tr.options.length, `option count mismatch for ${q.id}`).toBe(q.options.length);
      for (const opt of tr.options) {
        expect(opt.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('translates explanations wherever the Turkish source has one', () => {
    for (const q of WEEKLY_50_CHALLENGE_BANK) {
      if (q.explanation) {
        const tr = WEEKLY_QUESTION_TRANSLATIONS_EN[q.id]!;
        expect(tr.explanation?.trim().length, `missing EN explanation for ${q.id}`).toBeGreaterThan(0);
      }
    }
  });

  it('has no orphan translations for unknown question ids', () => {
    const bankIds = new Set(WEEKLY_50_CHALLENGE_BANK.map((q) => q.id));
    for (const id of Object.keys(WEEKLY_QUESTION_TRANSLATIONS_EN)) {
      expect(bankIds.has(id), `orphan translation ${id}`).toBe(true);
    }
  });
});
