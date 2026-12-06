import { describe, expect, it } from 'vitest';
import { SEED_POLLS, dedupePollsByQuestion, generateMorePolls, pollQuestionKey } from './polls';

const questionKeys = (polls: readonly { question: string; highlight: string; questionEnd: string }[]) =>
  polls.map((poll) => pollQuestionKey(poll));

describe('polls seed havuzu', () => {
  it('SEED_POLLS içindeki soru metinleri tekildir', () => {
    const keys = questionKeys(SEED_POLLS);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('generateMorePolls tekrar üretmez: sayı havuzu aşarsa benzersiz havuzun tamamı döner', () => {
    const generated = generateMorePolls(35);
    const keys = questionKeys(generated);
    expect(new Set(keys).size).toBe(keys.length);
    expect(generated).toHaveLength(SEED_POLLS.length);
    expect(keys).toEqual(questionKeys(SEED_POLLS));
  });

  it('küçük sayıda seed sırasının ilk dilimini döner; 0 ve negatif sayıda boş döner', () => {
    expect(questionKeys(generateMorePolls(5))).toEqual(questionKeys(SEED_POLLS.slice(0, 5)));
    expect(generateMorePolls(0)).toEqual([]);
    expect(generateMorePolls(-3)).toEqual([]);
  });

  it('AdminPage seed birleşimi (SEED_POLLS + generateMorePolls) toplamı tekil ve tutarlıdır', () => {
    const combined = dedupePollsByQuestion([...SEED_POLLS, ...generateMorePolls(35)]);
    const keys = questionKeys(combined);
    expect(new Set(keys).size).toBe(combined.length);
    expect(combined).toHaveLength(SEED_POLLS.length);
  });

  it('dedupe aynı soruyu farklı id/boşlukla eler ve ilk kaydı korur', () => {
    const duplicate = {
      ...SEED_POLLS[0],
      question: `  ${SEED_POLLS[0].question}  `,
      id: 'duplicate-copy',
    };
    const result = dedupePollsByQuestion([SEED_POLLS[0], duplicate]);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(SEED_POLLS[0]);
  });
});
