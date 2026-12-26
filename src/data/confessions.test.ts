import { describe, expect, it } from 'vitest';
import {
  SEED_CONFESSIONS,
  confessionCommentFromFirestore,
  confessionModerationRowFromFirestore,
  confessionNoteFromFirestore,
  generateConfessionAlias,
  getConfessionCommentCount,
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

describe('Firestore itiraf dönüştürücüleri', () => {
  const firestoreNote = (overrides: Record<string, unknown> = {}) => ({
    text: 'paylasimli panodan gecerli not',
    topic: 'secret',
    color: 'yellow',
    authorAlias: 'gece_yolcu_42',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    hearts: 2,
    gasps: 1,
    same: 0,
    commentCount: 3,
    reportCount: 0,
    status: 'visible',
    ...overrides,
  });

  it('görünür notu UI modeline çevirir; gizli/bozuk belgeyi reddeder', () => {
    const note = confessionNoteFromFirestore('n1', firestoreNote());
    expect(note).toMatchObject({
      id: 'n1',
      author: 'gece_yolcu_42',
      createdAt: '2026-01-01T00:00:00.000Z',
      hearts: 2,
      gasps: 1,
      commentCount: 3,
      comments: [],
    });
    // Firestore Timestamp benzeri { toDate } ve { seconds } değerleri de kabul edilir.
    expect(
      confessionNoteFromFirestore('n2', firestoreNote({ createdAt: { seconds: 1767225600 } }))?.createdAt,
    ).toBe('2026-01-01T00:00:00.000Z');
    expect(confessionNoteFromFirestore('n3', firestoreNote({ status: 'hidden' }))).toBeNull();
    expect(confessionNoteFromFirestore('n4', firestoreNote({ topic: 'politics' }))).toBeNull();
    expect(confessionNoteFromFirestore('n5', firestoreNote({ text: 'kisa' }))).toBeNull();
    expect(confessionNoteFromFirestore('n6', firestoreNote({ authorAlias: '' }))).toBeNull();
    expect(confessionNoteFromFirestore('n7', firestoreNote({ createdAt: 'nope' }))).toBeNull();
    // Yazar uid'i gibi bilinmeyen alanlar istemci modeline sızmaz.
    const leaked = confessionNoteFromFirestore('n8', firestoreNote({ authorUid: 'alice' })) as unknown as Record<string, unknown>;
    expect(leaked.authorUid).toBeUndefined();
  });

  it('yorumu çevirir; gizli, boş veya uzun yorumu reddeder', () => {
    const comment = confessionCommentFromFirestore('c1', {
      text: 'gercek yorum',
      authorAlias: 'gece_yolcu_42',
      createdAt: new Date('2026-01-01T00:05:00.000Z'),
      likes: 4,
      status: 'visible',
    });
    expect(comment).toEqual({
      id: 'c1',
      author: 'gece_yolcu_42',
      text: 'gercek yorum',
      createdAt: '2026-01-01T00:05:00.000Z',
      likes: 4,
    });
    expect(confessionCommentFromFirestore('c2', { text: 'x', authorAlias: 'a_b_12', createdAt: new Date(), likes: 0, status: 'hidden' })).toBeNull();
    expect(confessionCommentFromFirestore('c3', { text: '   ', authorAlias: 'a_b_12', createdAt: new Date(), likes: 0, status: 'visible' })).toBeNull();
    expect(confessionCommentFromFirestore('c4', { text: 'x'.repeat(241), authorAlias: 'a_b_12', createdAt: new Date(), likes: 0, status: 'visible' })).toBeNull();
  });

  it('moderasyon satırı durum fark etmeksizin rapor sayacını taşır', () => {
    const row = confessionModerationRowFromFirestore('n1', firestoreNote({ status: 'hidden', reportCount: 4 }));
    expect(row).toMatchObject({ id: 'n1', status: 'hidden', reportCount: 4, authorAlias: 'gece_yolcu_42' });
    expect(confessionModerationRowFromFirestore('n2', firestoreNote({ status: 'deleted' }))).toBeNull();
  });

  it('takma ad güvenli karakterlerden oluşur ve sayaç yardımcısı commentCount’u kullanır', () => {
    const alias = generateConfessionAlias(() => 0.5);
    expect(alias).toMatch(/^[a-z]+_[a-z]+_\d{2}$/);
    expect(confessionNoteFromFirestore('n1', firestoreNote())).not.toBeNull();
    expect(getConfessionCommentCount(validNote({ comments: [] }))).toBe(0);
    expect(
      getConfessionCommentCount(validNote({ comments: [], commentCount: 7 })),
    ).toBe(7);
  });
});
