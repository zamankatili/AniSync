import { describe, expect, it } from 'vitest';
import {
  SEED_CONFESSIONS,
  parseConfessionNotes,
  type ConfessionNote,
} from './confessions';

const validNote = (overrides: Partial<ConfessionNote> = {}): ConfessionNote => ({
  id: 'n1',
  text: 'gecerli not',
  topic: 'secret',
  color: 'yellow',
  author: 'anon',
  createdAt: '2026-01-01T00:00:00.000Z',
  hearts: 2,
  gasps: 0,
  same: 1,
  comments: [],
  ...overrides,
});

describe('parseConfessionNotes', () => {
  it('örnek notların tamamı seed etiketiyle işaretlidir ve doğrulamadan geçer', () => {
    expect(SEED_CONFESSIONS.length).toBeGreaterThan(0);
    expect(SEED_CONFESSIONS.every((note) => note.seed === true)).toBe(true);
    expect(parseConfessionNotes(SEED_CONFESSIONS)).toHaveLength(SEED_CONFESSIONS.length);
  });

  it('geçerli notu yorumlarıyla birlikte korur', () => {
    const note = validNote({
      hot: true,
      seed: true,
      comments: [
        {
          id: 'c1',
          author: 'someone',
          text: 'yorum',
          createdAt: '2026-01-01T00:05:00.000Z',
          likes: 4,
        },
      ],
    });
    const parsed = parseConfessionNotes([note]);
    expect(parsed).toEqual([note]);
  });

  it('geçersiz topic/color veya eksik alanlı notları eler', () => {
    const parsed = parseConfessionNotes([
      null,
      'not',
      validNote({ id: 'ok' }),
      validNote({ id: 'bad-color', color: 'neon' as never }),
      validNote({ id: 'bad-topic', topic: 'politics' as never }),
      validNote({ id: 'empty-text', text: '   ' }),
      validNote({ id: 'bad-date', createdAt: 'not-a-date' }),
      validNote({ id: '', text: 'no id' }),
    ]);
    expect(parsed.map((note) => note.id)).toEqual(['ok']);
  });

  it('negatif/sayı olmayan sayaçları sıfırlar, geçersiz yorumları düşürür', () => {
    const parsed = parseConfessionNotes([
      {
        ...validNote({ id: 'sanitized' }),
        hearts: -5,
        gasps: Number.NaN,
        same: '12',
        comments: [
          null,
          { id: 'bad', author: 'a', text: 'x', createdAt: 'nope', likes: 1 },
          { id: 'good', author: 'a', text: 'y', createdAt: '2026-01-01T00:00:00.000Z', likes: 3.9 },
          { id: 'neg', author: 'b', text: 'z', createdAt: '2026-01-01T00:00:00.000Z', likes: -2 },
        ],
      },
    ]);
    expect(parsed[0]).toMatchObject({ hearts: 0, gasps: 0, same: 0 });
    expect(parsed[0].comments).toEqual([
      { id: 'good', author: 'a', text: 'y', createdAt: '2026-01-01T00:00:00.000Z', likes: 3 },
      { id: 'neg', author: 'b', text: 'z', createdAt: '2026-01-01T00:00:00.000Z', likes: 0 },
    ]);
  });

  it('dizi olmayan girdide boş liste döner', () => {
    expect(parseConfessionNotes(null)).toEqual([]);
    expect(parseConfessionNotes({})).toEqual([]);
    expect(parseConfessionNotes('[]')).toEqual([]);
  });
});
