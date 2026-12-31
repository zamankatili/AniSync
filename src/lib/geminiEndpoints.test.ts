import { describe, expect, it } from 'vitest';
import {
  handleAiRecommendations,
  handleModerateRoom,
  handleTranslate,
  MAX_RECOMMENDATION_TITLES,
  MAX_TRANSLATE_CHARS,
} from './geminiEndpoints';

const auth = { ok: true, uid: 'alice' } as const;

describe('geminiEndpoints — girdi tavanları', () => {
  it('translate: eksik, çok uzun ve desteklenmeyen dil isteklerini Gemini öncesi reddeder', async () => {
    const missing = await handleTranslate({ targetLang: 'tr' }, {}, auth);
    expect(missing.status).toBe(400);

    const tooLong = await handleTranslate(
      { text: 'a'.repeat(MAX_TRANSLATE_CHARS + 1), targetLang: 'tr' },
      {},
      auth,
    );
    expect(tooLong.status).toBe(400);
    expect(tooLong.body).toEqual({ error: 'TEXT_TOO_LONG', maxChars: MAX_TRANSLATE_CHARS });

    const badLang = await handleTranslate({ text: 'merhaba', targetLang: 'de' }, {}, auth);
    expect(badLang.status).toBe(400);

    const notString = await handleTranslate({ text: 123, targetLang: 'tr' }, {}, auth);
    expect(notString.status).toBe(400);
  });

  it('ai-recommendations: dizi tavanı ve tip denetimi', async () => {
    const tooMany = await handleAiRecommendations(
      { savedTitles: Array.from({ length: MAX_RECOMMENDATION_TITLES + 1 }, (_, i) => `Anime ${i}`) },
      {},
      auth,
    );
    expect(tooMany.status).toBe(400);

    const tooLongTitle = await handleAiRecommendations(
      { savedTitles: ['x'.repeat(101)] },
      {},
      auth,
    );
    expect(tooLongTitle.status).toBe(400);

    const notArray = await handleAiRecommendations({ savedTitles: 'Naruto' }, {}, auth);
    expect(notArray.status).toBe(400);

    const badGenres = await handleAiRecommendations({ savedGenres: ['a', 'b', 3] }, {}, auth);
    expect(badGenres.status).toBe(400);

    const badLanguage = await handleAiRecommendations({ language: 'x'.repeat(17) }, {}, auth);
    expect(badLanguage.status).toBe(400);
  });

  it('moderate-room: eksik ad/konu reddedilir', async () => {
    expect((await handleModerateRoom({ name: 'oda' }, {}, auth)).status).toBe(400);
    expect((await handleModerateRoom({ topic: 'konu' }, {}, auth)).status).toBe(400);
    expect((await handleModerateRoom({ name: '  ', topic: 'konu' }, {}, auth)).status).toBe(400);
  });
});
