/**
 * Tür/era ustalığı — kademe türetme (Kalıcılık Faz 2, docs/product/03 §5.2).
 *
 * Saf fonksiyon: girdi watchlist + knowledge kanıtı, çıktı kolların kademesi.
 * Hiçbir şey saklanmaz; kademe kanıt tamamlanınca türetilir.
 *
 * Kanıt kuralı ve `tasteProfile.ts` ile farkı (bilinçli ayrışma):
 *  - Ustalık yalnız `status === 'completed'` ve FARKLI eserleri sayar
 *    (kimlik: mal_id, yoksa anilist_id; ikisi de yoksa eser sayılmaz).
 *    `plan_to_watch` niyet sayılmaz; aynı eser tek kez sayılır.
 *  - `tasteProfile` bundan gevşektir: `watching` de ağırlık taşır ve
 *    puan ≥ 8 bonusu durumdan bağımsız eklenir. Ustalık kademesi zevk
 *    ağırlığı değildir; o yüzden daha katıdır.
 *  - "Puanlanmış" burada görev tanımı gereği `userScore > 0` demektir
 *    (tamamlanmış eserler arasında). §5.2 metnindeki "puan≥8" ifadesiyle
 *    çelişir; kademe 2'nin "en az 3 puanlanmış eser" şartındaki kelime
 *    ("puanlanmış") esas alındı ve ≥8 eşiği ustalıkta UYGULANMAZ.
 *    (testlerde `completed + userScore 7` örneği bunu kilitler.)
 *
 * Kademeler (kümülatif):
 *  - 1: ≥3 tamamlanmış
 *  - 2: ≥8 tamamlanmış + ≥3 puanlanmış (>0)
 *  - 3: ≥15 tamamlanmış + ≥3 puanlanmış + bilgi kanıtı (D5)
 */
import type { WatchStatus } from '../types';
import { localizeGenre, normalizeGenreKey } from './genreNames';

export interface MasteryWatchItem {
  status: WatchStatus;
  userScore: number;
  anime?: {
    mal_id?: number;
    anilist_id?: number;
    year?: number | null;
    genres?: Array<{ name: string } | string>;
  } | null;
}

export interface MasteryKnowledgeEvidence {
  /** Tamamlanan challenge gün indeksleri (0=Pzt … 6=Paz, 7=Büyük Final). */
  challengeDaysCompleted: number[];
  /** Müzik günlüğünün (Music Quiz) bitirilmiş olması. */
  musicDailyCompleted: boolean;
}

export type MasteryTier = 0 | 1 | 2 | 3;

export interface MasteryNextTier {
  /** Sonraki kademeye kalan tamamlanmış eser ihtiyacı (≥0). */
  needCompleted: number;
  /** Sonraki kademeye kalan puanlanmış (>0) eser ihtiyacı (≥0). */
  needRated: number;
  /** Sonraki kademe bilgi kanıtı istiyorsa ve henüz yoksa true. */
  needKnowledge: boolean;
}

export type MasteryBranchKind = 'genre' | 'era';

export interface MasteryBranch {
  branchKey: string;
  kind: MasteryBranchKind;
  /** Tür kolunda İngilizce tür adı; era kolunda `1990s` biçimi. */
  label: string;
  tier: MasteryTier;
  completedCount: number;
  ratedCount: number;
  /** Bu kol için bilgi kanıtı var mı (kademe 3 kapısı; UI "kanıt bekleniyor" etiketi için). */
  knowledgeSatisfied: boolean;
  /** Sonraki kademe için kalan ihtiyaçlar; kademe 3'te hepsi 0/false. */
  nextTier: MasteryNextTier;
}

export const MASTERY_TIER_REQUIREMENTS: ReadonlyArray<{
  tier: 1 | 2 | 3;
  needCompleted: number;
  needRated: number;
  needKnowledge: boolean;
}> = [
  { tier: 1, needCompleted: 3, needRated: 0, needKnowledge: false },
  { tier: 2, needCompleted: 8, needRated: 3, needKnowledge: false },
  { tier: 3, needCompleted: 15, needRated: 3, needKnowledge: true },
];

/** Sabit era kolları (kapalı küme; her zaman çıktıda yer alır). */
export const MASTERY_ERA_KEYS = ['1990s', '2000s', '2010s', '2020s'] as const;

/**
 * Tür → challenge günü eşlemesi. Kaynak: `WEEK_DAYS_CONFIG` tema günleri
 * (Pazartesi=Shounen & Güç, Salı=Seinen & Psikolojik, Çarşamba=Romantizm &
 * Slice of Life, Perşembe=Isekai & Fantastik, Cuma=Müzik). Eşlenmeyen
 * türlerde/era kollarında bilgi kanıtı herhangi bir gün veya müzik
 * günlüğüdür (aşağıdaki yedek kural). Cumartesi (felsefe) ve Pazar
 * (düello) günlerinin tema adı kanonik bir tür anahtarına indirgenmediği
 * için hiçbir türe özel eşlenmez; yalnız yedek kuralda sayılırlar.
 */
export const GENRE_KNOWLEDGE_DAYS: Readonly<Record<string, readonly number[]>> = {
  action: [0],
  shounen: [0],
  seinen: [1],
  psychological: [1],
  romance: [2],
  'slice of life': [2],
  isekai: [3],
  fantasy: [3],
  music: [4],
};

function sanitizeChallengeDays(knowledge?: MasteryKnowledgeEvidence | null): number[] {
  if (!knowledge || !Array.isArray(knowledge.challengeDaysCompleted)) return [];
  return knowledge.challengeDaysCompleted.filter(
    (day) => Number.isInteger(day) && day >= 0 && day <= 7,
  );
}

/** Herhangi bir bilgi kanıtı: tamamlanmış bir challenge günü VEYA müzik günlüğü. */
export function hasAnyKnowledgeEvidence(
  knowledge?: MasteryKnowledgeEvidence | null,
): boolean {
  if (sanitizeChallengeDays(knowledge).length > 0) return true;
  return knowledge?.musicDailyCompleted === true;
}

/**
 * Kol bazında bilgi kanıtı (§5.2 D5):
 *  - eşlenen tür: kendi gün(ler)i (müzik kolunda ayrıca müzik günlüğü —
 *    §5.2'deki "Müzik kolu ↔ Müzik Quiz" örneği),
 *  - eşlenmeyen tür / era kolu: herhangi bir gün VEYA müzik günlüğü.
 */
export function hasKnowledgeEvidenceForBranch(
  kind: MasteryBranchKind,
  branchKey: string,
  knowledge?: MasteryKnowledgeEvidence | null,
): boolean {
  const key = normalizeGenreKey(branchKey);
  const days = kind === 'genre' ? GENRE_KNOWLEDGE_DAYS[key] : undefined;
  if (!days) return hasAnyKnowledgeEvidence(knowledge);

  const completedDays = sanitizeChallengeDays(knowledge);
  if (days.some((day) => completedDays.includes(day))) return true;
  // Müzik kolundaki quiz kanıtı, müzik günlüğünün kendisidir.
  if (key === 'music' && knowledge?.musicDailyCompleted === true) return true;
  return false;
}

/** `retention.masteryUnlocked` girdisi biçimi: `genre:action:2`, `era:1990s:1`. */
export function masteryUnlockKey(
  kind: MasteryBranchKind,
  branchKey: string,
  tier: number,
): string {
  if (!Number.isInteger(tier) || tier < 1 || tier > 3) return '';
  const key = kind === 'genre' ? normalizeGenreKey(branchKey) : branchKey.trim();
  if (!key) return '';
  return `${kind}:${key}:${tier}`;
}

interface DistinctCompleted {
  rated: boolean;
  year: number | null;
  genreKeys: Set<string>;
}

function identityKey(item: MasteryWatchItem): string | null {
  const malId = item.anime?.mal_id;
  if (typeof malId === 'number' && Number.isFinite(malId) && malId > 0) {
    return `mal:${Math.trunc(malId)}`;
  }
  const anilistId = item.anime?.anilist_id;
  if (typeof anilistId === 'number' && Number.isFinite(anilistId) && anilistId > 0) {
    return `anilist:${Math.trunc(anilistId)}`;
  }
  return null;
}

function genreKeysOf(item: MasteryWatchItem): string[] {
  const keys = new Set<string>();
  for (const genre of item.anime?.genres ?? []) {
    const name = typeof genre === 'string' ? genre : genre?.name;
    const key = normalizeGenreKey(name ?? '');
    if (key) keys.add(key);
  }
  return Array.from(keys);
}

const eraKeyOfYear = (year: number | null | undefined): string | null => {
  if (typeof year !== 'number' || !Number.isFinite(year)) return null;
  const decade = Math.floor(year / 10) * 10;
  const key = `${decade}s`;
  return (MASTERY_ERA_KEYS as readonly string[]).includes(key) ? key : null;
};

function buildBranch(
  kind: MasteryBranchKind,
  branchKey: string,
  completedCount: number,
  ratedCount: number,
  knowledgeSatisfied: boolean,
): MasteryBranch {
  let tier: MasteryTier = 0;
  if (completedCount >= 3) tier = 1;
  if (completedCount >= 8 && ratedCount >= 3) tier = 2;
  if (completedCount >= 15 && ratedCount >= 3 && knowledgeSatisfied) tier = 3;

  const remaining = (needCompleted: number, needRated: number, needKnowledge: boolean): MasteryNextTier => ({
    needCompleted: Math.max(0, needCompleted - completedCount),
    needRated: Math.max(0, needRated - ratedCount),
    needKnowledge,
  });

  let nextTier: MasteryNextTier;
  if (tier === 0) nextTier = remaining(3, 0, false);
  else if (tier === 1) nextTier = remaining(8, 3, false);
  else if (tier === 2) nextTier = remaining(15, 3, !knowledgeSatisfied);
  else nextTier = { needCompleted: 0, needRated: 0, needKnowledge: false };

  return {
    branchKey,
    kind,
    label: kind === 'genre' ? localizeGenre(branchKey, 'en') : branchKey,
    tier,
    completedCount,
    ratedCount,
    knowledgeSatisfied,
    nextTier,
  };
}

/**
 * Watchlist'ten ustalık kollarını türetir.
 *
 * Tür kolları yalnız tamamlanmış eserlerde görünen kanonik türler için
 * üretilir (tür evreni açıktır; hiç görülmemiş tür kol üretmez).
 * Era kolları kapalı küme olduğu için her zaman dört onlukla döner.
 * Sıra: türler (tamamlanma ↓, puanlanma ↓, anahtar ↑), sonra eralar (artan).
 */
export function deriveMastery(
  watchlist: MasteryWatchItem[] | null | undefined,
  knowledge?: MasteryKnowledgeEvidence | null,
): MasteryBranch[] {
  const distinct = new Map<string, DistinctCompleted>();
  for (const item of watchlist ?? []) {
    if (!item || item.status !== 'completed') continue;
    const id = identityKey(item);
    if (!id) continue;
    const existing = distinct.get(id);
    const rated = (item.userScore ?? 0) > 0;
    if (!existing) {
      distinct.set(id, {
        rated,
        year: typeof item.anime?.year === 'number' ? item.anime.year : null,
        genreKeys: new Set(genreKeysOf(item)),
      });
    } else {
      existing.rated = existing.rated || rated;
      if (existing.year === null && typeof item.anime?.year === 'number') {
        existing.year = item.anime.year;
      }
      for (const key of genreKeysOf(item)) existing.genreKeys.add(key);
    }
  }

  const genreCounts = new Map<string, { completed: number; rated: number }>();
  const eraCounts = new Map<string, { completed: number; rated: number }>(
    MASTERY_ERA_KEYS.map((key) => [key, { completed: 0, rated: 0 }]),
  );

  for (const entry of distinct.values()) {
    for (const key of entry.genreKeys) {
      const counts = genreCounts.get(key) ?? { completed: 0, rated: 0 };
      counts.completed += 1;
      if (entry.rated) counts.rated += 1;
      genreCounts.set(key, counts);
    }
    const eraKey = eraKeyOfYear(entry.year);
    if (eraKey) {
      const counts = eraCounts.get(eraKey)!;
      counts.completed += 1;
      if (entry.rated) counts.rated += 1;
    }
  }

  const genreBranches = Array.from(genreCounts.entries())
    .sort(
      ([keyA, a], [keyB, b]) =>
        b.completed - a.completed || b.rated - a.rated || keyA.localeCompare(keyB),
    )
    .map(([key, counts]) =>
      buildBranch('genre', key, counts.completed, counts.rated, hasKnowledgeEvidenceForBranch('genre', key, knowledge)),
    );

  const eraBranches = MASTERY_ERA_KEYS.map((key) => {
    const counts = eraCounts.get(key)!;
    return buildBranch('era', key, counts.completed, counts.rated, hasKnowledgeEvidenceForBranch('era', key, knowledge));
  });

  return [...genreBranches, ...eraBranches];
}
