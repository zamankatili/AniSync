/**
 * gameDevB saf yardımcıları — Arcade / IconicScenes / AnimeGridMaker
 * iyileştirmelerinin yan etkisiz mantığı. Bileşenler yalnızca bunları
 * çağırır; kalıcılık (varsa) bileşende, skor saklama useHighScore'da kalır.
 */

// ---------------------------------------------------------------------------
// Snake: skor → seviye / tik hızı (mevcut formülün aynısı, artık testli)
// ---------------------------------------------------------------------------

/** Her 50 puanda bir seviye artar (1 tabanlı). */
export const snakeLevel = (score: number): number =>
  Math.floor(Math.max(0, score) / 50) + 1;

/** Seviye başına 10ms hızlanma, 70ms taban (önceki oyun döngüsüyle aynı). */
export const snakeTickMs = (score: number): number =>
  Math.max(70, 120 - (snakeLevel(score) - 1) * 10);

// ---------------------------------------------------------------------------
// Breakout: kırılan tuğla → ilerleme aşaması (yalnız gösterim; hıza dokunmaz)
// ---------------------------------------------------------------------------

/** 30 tuğlada 3 aşama: 0-9 → 1, 10-19 → 2, 20+ → 3. */
export const breakoutStage = (brokenBricks: number, totalBricks = 30): number => {
  const maxStage = Math.max(1, Math.ceil(totalBricks / 10));
  const stage = Math.floor(Math.max(0, brokenBricks) / 10) + 1;
  return Math.min(maxStage, stage);
};

// ---------------------------------------------------------------------------
// Memory: hamle verimliliği değerlendirmesi
// ---------------------------------------------------------------------------

export type MemoryRating = 'perfect' | 'sharp' | 'steady' | 'warming';

export interface MemoryEfficiency {
  /** pairs / moves yüzdesi (0-100 arası, yuvarlanmış). */
  percent: number;
  rating: MemoryRating;
}

/**
 * En az hamle = çift sayısıdır (her çift ilk denemede). Buna yakın bitirişler
 * daha yüksek değerlendirilir; eşikler çift sayısına göreli tanımlanır.
 */
export const memoryEfficiency = (moves: number, pairs = 8): MemoryEfficiency => {
  const safePairs = Math.max(1, pairs);
  const safeMoves = Math.max(0, moves);
  const percent = safeMoves > 0 ? Math.min(100, Math.round((safePairs / safeMoves) * 100)) : 0;
  const rating: MemoryRating =
    safeMoves <= safePairs
      ? 'perfect'
      : safeMoves <= safePairs + 4
        ? 'sharp'
        : safeMoves <= safePairs + 10
          ? 'steady'
          : 'warming';
  return { percent, rating };
};

/** Emoji glifinden kart adı çeviri anahtarına (aria-label isimlendirmesi). */
const MEMORY_CARD_NAME_KEYS: Record<string, string> = {
  '🍥': 'gameDevB_memory_name_narutomaki',
  '🍜': 'gameDevB_memory_name_ramen',
  '🌸': 'gameDevB_memory_name_sakura',
  '⚡': 'gameDevB_memory_name_lightning',
  '🗡️': 'gameDevB_memory_name_dagger',
  '👹': 'gameDevB_memory_name_oni',
  '🐉': 'gameDevB_memory_name_dragon',
  '🎧': 'gameDevB_memory_name_headphones',
};

export const memoryCardNameKey = (emoji: string): string | null =>
  MEMORY_CARD_NAME_KEYS[emoji] ?? null;

// ---------------------------------------------------------------------------
// IconicScenes: görüntülenen sahne ilerlemesi (yerel, dürüst sayaç)
// ---------------------------------------------------------------------------

export interface SceneProgressEntry {
  id: string;
  category: string;
}

export interface SceneCategoryProgress {
  explored: number;
  total: number;
  percent: number;
}

export interface SceneProgress {
  explored: number;
  total: number;
  percent: number;
  byCategory: Record<string, SceneCategoryProgress>;
}

const toPercent = (explored: number, total: number): number =>
  total > 0 ? Math.round((explored / total) * 100) : 0;

/** localStorage'daki ham metni geçerli sahne kimlikleriyle doğrulanmış listeye çevirir. */
export const parseExploredSceneIds = (raw: string | null, validIds: Iterable<string>): string[] => {
  if (!raw) return [];
  const valid = new Set(validIds);
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === 'string' && valid.has(item) && !out.includes(item)) out.push(item);
    }
    return out;
  } catch {
    return [];
  }
};

export const computeSceneProgress = (
  scenes: SceneProgressEntry[],
  exploredIds: Iterable<string>,
): SceneProgress => {
  const explored = new Set(exploredIds);
  const byCategory: Record<string, SceneCategoryProgress> = {};
  let exploredCount = 0;

  for (const scene of scenes) {
    const bucket = (byCategory[scene.category] ??= { explored: 0, total: 0, percent: 0 });
    bucket.total += 1;
    if (explored.has(scene.id)) {
      bucket.explored += 1;
      exploredCount += 1;
    }
  }
  for (const bucket of Object.values(byCategory)) {
    bucket.percent = toPercent(bucket.explored, bucket.total);
  }

  return {
    explored: exploredCount,
    total: scenes.length,
    percent: toPercent(exploredCount, scenes.length),
    byCategory,
  };
};

// ---------------------------------------------------------------------------
// AnimeGridMaker: geri alma geçmişi (slot anlık görüntüleri)
// ---------------------------------------------------------------------------

export interface GridSlotLike {
  index: number;
  anime: {
    mal_id: number;
    title: string;
    image_url: string;
    score?: number | null;
  } | null;
}

export const cloneGridSlots = (slots: GridSlotLike[]): GridSlotLike[] =>
  slots.map((slot) => ({ ...slot, anime: slot.anime ? { ...slot.anime } : null }));

/** Geçmişe bir anlık görüntü ekler; üst sınır aşılırsa en eskiler düşer. */
export const pushGridHistory = (
  history: GridSlotLike[][],
  snapshot: GridSlotLike[],
  limit = 20,
): GridSlotLike[][] => {
  const safeLimit = Math.max(1, limit);
  return [...history, cloneGridSlots(snapshot)].slice(-safeLimit);
};

/** Son anlık görüntüyü çıkarır; geçmiş boşsa null döner. */
export const popGridHistory = (
  history: GridSlotLike[][],
): { history: GridSlotLike[][]; slots: GridSlotLike[] } | null => {
  if (history.length === 0) return null;
  return {
    history: history.slice(0, -1),
    slots: cloneGridSlots(history[history.length - 1]),
  };
};
