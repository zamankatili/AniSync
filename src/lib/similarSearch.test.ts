import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./api/anilist', () => ({ searchAniList: vi.fn() }));
vi.mock('./api/jikan', () => ({ searchJikan: vi.fn() }));

import { searchAniList } from './api/anilist';
import { searchJikan } from './api/jikan';
import {
  buildSearchVariants,
  searchAnimeForPicker,
  stripDiacritics,
} from './similarSearch';

const mockSearchAniList = vi.mocked(searchAniList);
const mockSearchJikan = vi.mocked(searchJikan);

const danmachiItem = {
  id: 1,
  source: 'anilist',
  kind: 'anime',
  title: 'Dungeon ni Deai wo Motomeru no wa Machigatteiru Darou ka',
  titleEnglish: 'Is It Wrong to Try to Pick Up Girls in a Dungeon?',
  externalIds: { mal: 32935 },
  images: { jpg: { image_url: 'https://img/danmachi.jpg' } },
  score: 8.0,
  seasonYear: 2015,
  genres: [{ name: 'Fantasy' }],
  studios: [],
} as never;

const emptyResult = { items: [], page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never;
const foundResult = { items: [danmachiItem], page: 1, hasNextPage: false, kind: 'anime', source: 'anilist' } as never;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('stripDiacritics / buildSearchVariants', () => {
  it('strips macrons and collapses whitespace', () => {
    expect(stripDiacritics('Darō ka  Machigatteiru')).toBe('Daro ka Machigatteiru');
  });

  it('builds the fallback chain for the DanMachi query', () => {
    const variants = buildSearchVariants(
      'Dungeon ni Deai o Motomeru no wa Machigatteiru Darō ka',
    );
    expect(variants[0]).toBe('Dungeon ni Deai o Motomeru no wa Machigatteiru Darō ka');
    expect(variants).toContain('Dungeon ni Deai o Motomeru no wa Machigatteiru Daro ka');
    expect(variants).toContain('Dungeon ni Deai wo Motomeru no wa Machigatteiru Daro ka');
    expect(variants).toContain('Dungeon ni Deai');
  });

  it('returns no variants for blank queries', () => {
    expect(buildSearchVariants('   ')).toEqual([]);
  });
});

describe('searchAnimeForPicker', () => {
  it('finds DanMachi via the prefix variant when exact queries miss', async () => {
    mockSearchAniList.mockImplementation(async (params) =>
      params.query === 'Dungeon ni Deai' ? foundResult : emptyResult,
    );

    const results = await searchAnimeForPicker(
      'Dungeon ni Deai o Motomeru no wa Machigatteiru Darō ka',
    );

    expect(results).toHaveLength(1);
    expect(results[0].mal_id).toBe(32935);
    expect(mockSearchJikan).not.toHaveBeenCalled();
  });

  it('falls back to Jikan when every AniList variant is empty', async () => {
    mockSearchAniList.mockResolvedValue(emptyResult);
    mockSearchJikan.mockResolvedValue({
      items: [danmachiItem],
      page: 1,
      hasNextPage: false,
      kind: 'anime',
      source: 'jikan',
    } as never);

    const results = await searchAnimeForPicker('Dungeon ni Deai o Motomeru no wa Machigatteiru Darō ka');

    expect(results).toHaveLength(1);
    expect(results[0].mal_id).toBe(32935);
  });

  it('returns [] without network calls for blank queries', async () => {
    await expect(searchAnimeForPicker('   ')).resolves.toEqual([]);
    expect(mockSearchAniList).not.toHaveBeenCalled();
    expect(mockSearchJikan).not.toHaveBeenCalled();
  });

  it('rejects when every attempt fails', async () => {
    mockSearchAniList.mockRejectedValue(new Error('anilist down'));
    mockSearchJikan.mockRejectedValue(new Error('jikan down'));
    await expect(searchAnimeForPicker('DanMachi')).rejects.toThrow();
  });
});
