import { describe, expect, it } from 'vitest';
import {
  breakoutStage,
  cloneGridSlots,
  computeSceneProgress,
  memoryCardNameKey,
  memoryEfficiency,
  parseExploredSceneIds,
  popGridHistory,
  pushGridHistory,
  snakeLevel,
  snakeTickMs,
  type GridSlotLike,
} from './gameDevB';

describe('snakeLevel / snakeTickMs', () => {
  it('seviye her 50 puanda bir artar', () => {
    expect(snakeLevel(0)).toBe(1);
    expect(snakeLevel(49)).toBe(1);
    expect(snakeLevel(50)).toBe(2);
    expect(snakeLevel(99)).toBe(2);
    expect(snakeLevel(100)).toBe(3);
  });

  it('negatif skor 1. seviyede kalır', () => {
    expect(snakeLevel(-10)).toBe(1);
    expect(snakeTickMs(-10)).toBe(120);
  });

  it('tik süresi seviye başına 10ms azalır ve 70ms tabanına iner', () => {
    expect(snakeTickMs(0)).toBe(120);
    expect(snakeTickMs(50)).toBe(110);
    expect(snakeTickMs(100)).toBe(100);
    expect(snakeTickMs(250)).toBe(70);
    expect(snakeTickMs(10000)).toBe(70);
  });
});

describe('breakoutStage', () => {
  it('30 tuğlada 1-2-3 aşamalarına böler', () => {
    expect(breakoutStage(0)).toBe(1);
    expect(breakoutStage(9)).toBe(1);
    expect(breakoutStage(10)).toBe(2);
    expect(breakoutStage(19)).toBe(2);
    expect(breakoutStage(20)).toBe(3);
    expect(breakoutStage(30)).toBe(3);
  });

  it('toplam tuğla sayısına göre ölçeklenir, taşmaz', () => {
    expect(breakoutStage(5, 10)).toBe(1);
    expect(breakoutStage(10, 20)).toBe(2);
    expect(breakoutStage(10, 10)).toBe(1);
    expect(breakoutStage(999, 10)).toBe(1);
    expect(breakoutStage(-1)).toBe(1);
  });
});

describe('memoryEfficiency', () => {
  it('mükemmel bitiriş: her çift ilk denemede', () => {
    expect(memoryEfficiency(8)).toEqual({ percent: 100, rating: 'perfect' });
  });

  it('keskin / istikrarlı / ısınma kademeleri', () => {
    expect(memoryEfficiency(12)).toEqual({ percent: 67, rating: 'sharp' });
    expect(memoryEfficiency(13).rating).toBe('steady');
    expect(memoryEfficiency(18).rating).toBe('steady');
    expect(memoryEfficiency(19).rating).toBe('warming');
    expect(memoryEfficiency(40).percent).toBe(20);
  });

  it('sıfır hamlede yüzde 0 ve yüzde 100 üst sınırında kalır', () => {
    expect(memoryEfficiency(0)).toEqual({ percent: 0, rating: 'perfect' });
    expect(memoryEfficiency(4).percent).toBe(100);
  });

  it('çift sayısına göreli eşikler', () => {
    expect(memoryEfficiency(4, 4).rating).toBe('perfect');
    expect(memoryEfficiency(8, 4).rating).toBe('sharp');
    expect(memoryEfficiency(14, 4).rating).toBe('steady');
    expect(memoryEfficiency(15, 4).rating).toBe('warming');
  });
});

describe('memoryCardNameKey', () => {
  it('desteklenen her emoji için isim anahtarı döner', () => {
    const emojis = ['🍥', '🍜', '🌸', '⚡', '🗡️', '👹', '🐉', '🎧'];
    for (const emoji of emojis) {
      expect(memoryCardNameKey(emoji)).toMatch(/^gameDevB_memory_name_/);
    }
  });

  it('bilinmeyen glifte null döner (bileşen glifin kendisini kullanır)', () => {
    expect(memoryCardNameKey('❓')).toBeNull();
  });
});

describe('parseExploredSceneIds / computeSceneProgress', () => {
  const scenes = [
    { id: 'a', category: 'duygusal' },
    { id: 'b', category: 'duygusal' },
    { id: 'c', category: 'aksiyon' },
    { id: 'd', category: 'aksiyon' },
  ];

  it('yalnız geçerli ve benzersiz kimlikleri kabul eder', () => {
    expect(parseExploredSceneIds('["a","a","x",1,"c"]', scenes.map((s) => s.id))).toEqual(['a', 'c']);
    expect(parseExploredSceneIds('["a"]', [])).toEqual([]);
  });

  it('bozuk girdiyi boş listeye çevirir', () => {
    expect(parseExploredSceneIds(null, ['a'])).toEqual([]);
    expect(parseExploredSceneIds('not json', ['a'])).toEqual([]);
    expect(parseExploredSceneIds('{"a":1}', ['a'])).toEqual([]);
  });

  it('toplam ve kategori bazında ilerlemeyi hesaplar', () => {
    const progress = computeSceneProgress(scenes, ['a', 'c', 'bilinmeyen']);
    expect(progress.explored).toBe(2);
    expect(progress.total).toBe(4);
    expect(progress.percent).toBe(50);
    expect(progress.byCategory.duygusal).toEqual({ explored: 1, total: 2, percent: 50 });
    expect(progress.byCategory.aksiyon).toEqual({ explored: 1, total: 2, percent: 50 });
  });

  it('boş katalogda yüzde 0 döner', () => {
    const progress = computeSceneProgress([], ['a']);
    expect(progress).toMatchObject({ explored: 0, total: 0, percent: 0 });
  });
});

const slot = (index: number, malId: number | null): GridSlotLike => ({
  index,
  anime: malId === null ? null : { mal_id: malId, title: `A${malId}`, image_url: 'x.webp', score: 8 },
});

describe('grid geri alma geçmişi', () => {
  it('anlık görüntüleri klonlar; kaynak değişince geçmiş bozulmaz', () => {
    const original = [slot(0, 1), slot(1, null)];
    const history = pushGridHistory([], original);
    original[0].anime!.title = 'DEGISTI';
    expect(history[0][0].anime?.title).toBe('A1');
  });

  it('üst sınırı aşarsa en eski anlık görüntüyü düşürür', () => {
    let history: GridSlotLike[][] = [];
    for (let i = 0; i < 5; i += 1) history = pushGridHistory(history, [slot(0, i)], 3);
    expect(history).toHaveLength(3);
    expect(history[0][0].anime?.mal_id).toBe(2);
  });

  it('pop son görüntüyü döner ve geçmişi kısaltır; boş geçmişte null', () => {
    expect(popGridHistory([])).toBeNull();
    const history = pushGridHistory(pushGridHistory([], [slot(0, 1)]), [slot(0, 2)]);
    const popped = popGridHistory(history);
    expect(popped?.slots[0].anime?.mal_id).toBe(2);
    expect(popped?.history).toHaveLength(1);
    expect(cloneGridSlots([slot(0, null)])[0].anime).toBeNull();
  });
});
