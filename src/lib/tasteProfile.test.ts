import { describe, expect, it } from 'vitest';
import { genreAliasesFor, localizeGenre, normalizeGenreKey, genresMatch } from './genreNames';
import {
  buildTasteWeights,
  findTasteMatches,
  pickDiverse,
  rankByTaste,
  scoreGenres,
  tasteSignature,
  topTasteKeys,
} from './tasteProfile';

describe('taste profile', () => {
  it('normalizes Turkish and English aliases to one canonical key', () => {
    expect(normalizeGenreKey('Action')).toBe('action');
    expect(normalizeGenreKey('Aksiyon')).toBe('action');
    expect(normalizeGenreKey('Fantezi')).toBe('fantasy');
    expect(normalizeGenreKey('Fantastik')).toBe('fantasy');
    expect(normalizeGenreKey('Doğaüstü')).toBe('supernatural');
    expect(genresMatch('Aksiyon', 'Action')).toBe(true);
    expect(genresMatch('Komedi', 'Action')).toBe(false);
    expect(localizeGenre('dark fantasy', 'tr')).toBe('Karanlık Fantazi');
    expect(localizeGenre('Aksiyon', 'en')).toBe('Action');
    expect(localizeGenre('Fantezi', 'fr')).toBe('Fantastique');
    expect(genreAliasesFor('Action')).toEqual(
      expect.arrayContaining(['Action', 'Aksiyon', 'aksiyon']),
    );
  });

  it('weights explicit favorites above completed and watching items', () => {
    const weights = buildTasteWeights({
      favoriteGenres: ['Aksiyon'],
      watchlist: [
        { status: 'completed', userScore: 9, anime: { genres: [{ name: 'Fantasy' }] } },
        { status: 'watching', userScore: 0, anime: { genres: [{ name: 'Mystery' }] } },
        { status: 'plan_to_watch', userScore: 0, anime: { genres: [{ name: 'Horror' }] } },
        { status: 'dropped', userScore: 1, anime: { genres: [{ name: 'Ecchi' }] } },
      ],
    });

    // 3 açık seçim + 2 tamamlanan + 1 yüksek puan = 6
    expect(weights.action).toBe(3);
    expect(weights.fantasy).toBe(3);
    expect(weights.mystery).toBe(1);
    expect(weights.horror).toBeUndefined();
    expect(weights.ecchi).toBeUndefined();
    expect(topTasteKeys(weights)).toEqual(['action', 'fantasy', 'mystery']);
    expect(tasteSignature(weights)).toBe('action:3|fantasy:3|mystery:1');
  });

  it('scores candidates without double-counting aliases', () => {
    const weights = buildTasteWeights({ favoriteGenres: ['Fantezi', 'Fantastik'] });
    expect(scoreGenres(['Fantasy', 'Fantezi', 'Dram'], weights)).toBe(6);
  });

  it('ranks by taste and keeps dominant genres diverse', () => {
    const weights = buildTasteWeights({ favoriteGenres: ['Action', 'Fantasy'] });
    const ranked = rankByTaste(
      [
        { id: 'a1', genres: ['Action', 'Comedy'] },
        { id: 'a2', genres: ['Action', 'Fantasy'] },
        { id: 'f1', genres: ['Fantasy', 'Drama'] },
        { id: 'd1', genres: ['Drama'] },
      ],
      (item) => item.genres,
      weights,
    );

    // a2 hem action hem fantasy eşleştiği için en yüksek puan.
    expect(ranked[0].item.id).toBe('a2');
    const picked = pickDiverse(ranked, 3).map((item) => item.id);
    expect(picked).toHaveLength(3);
    expect(picked[0]).toBe('a2');
    expect(new Set(picked).size).toBe(3);
  });

  it('matches public profiles by canonical shared genres without percentages', () => {
    const weights = buildTasteWeights({ favoriteGenres: ['Aksiyon', 'Fantasy'] });
    const matches = findTasteMatches(
      [
        { uid: 'me', favoriteGenres: ['Action'] },
        { uid: 'u1', favoriteGenres: ['Action', 'Fantasy'] },
        { uid: 'u2', favoriteGenres: ['Aksiyon'] },
        { uid: 'u3', favoriteGenres: ['Horror'] },
      ],
      'me',
      weights,
    );

    expect(matches.map((m) => m.uid)).toEqual(['u1', 'u2']);
    expect(matches[0].sharedKeys).toEqual(['action', 'fantasy']);
    expect(matches[0].score).toBe(6);
  });
});
