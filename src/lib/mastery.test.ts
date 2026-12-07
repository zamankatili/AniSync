import { describe, expect, it } from 'vitest';
import {
  deriveMastery,
  hasAnyKnowledgeEvidence,
  hasKnowledgeEvidenceForBranch,
  masteryUnlockKey,
  MASTERY_ERA_KEYS,
  type MasteryBranch,
  type MasteryKnowledgeEvidence,
  type MasteryWatchItem,
} from './mastery';

interface ItemOpts {
  status?: MasteryWatchItem['status'];
  userScore?: number;
  year?: number | null;
  genres?: string[];
  malId?: number;
  anilistId?: number;
}

let sequence = 0;
function item(opts: ItemOpts = {}): MasteryWatchItem {
  sequence += 1;
  return {
    status: opts.status ?? 'completed',
    userScore: opts.userScore ?? 0,
    anime: {
      mal_id: opts.malId ?? 100000 + sequence,
      anilist_id: opts.anilistId,
      year: opts.year === undefined ? 2020 : opts.year,
      genres: (opts.genres ?? ['Action']).map((name) => ({ name })),
    },
  };
}

/** `count` tamamlanmış eser; ilk `rated` tanesi puanlı. */
function completedSet(
  count: number,
  opts: { rated?: number; score?: number; genre?: string; year?: number } = {},
): MasteryWatchItem[] {
  return Array.from({ length: count }, (_, index) =>
    item({
      userScore: index < (opts.rated ?? 0) ? (opts.score ?? 5) : 0,
      genres: [opts.genre ?? 'Action'],
      year: opts.year ?? 2020,
    }),
  );
}

const NO_KNOWLEDGE: MasteryKnowledgeEvidence = {
  challengeDaysCompleted: [],
  musicDailyCompleted: false,
};

function genreBranch(branches: MasteryBranch[], key: string): MasteryBranch {
  const branch = branches.find((b) => b.kind === 'genre' && b.branchKey === key);
  if (!branch) throw new Error(`genre branch yok: ${key}`);
  return branch;
}

function eraBranch(branches: MasteryBranch[], key: string): MasteryBranch {
  const branch = branches.find((b) => b.kind === 'era' && b.branchKey === key);
  if (!branch) throw new Error(`era branch yok: ${key}`);
  return branch;
}

describe('mastery — kademe eşikleri', () => {
  it('kademe 1 sınırı: 2 eser tier 0, 3 eser tier 1', () => {
    expect(genreBranch(deriveMastery(completedSet(2), NO_KNOWLEDGE), 'action')).toMatchObject({
      tier: 0,
      completedCount: 2,
      nextTier: { needCompleted: 1, needRated: 0, needKnowledge: false },
    });
    expect(genreBranch(deriveMastery(completedSet(3), NO_KNOWLEDGE), 'action')).toMatchObject({
      tier: 1,
      completedCount: 3,
      nextTier: { needCompleted: 5, needRated: 3, needKnowledge: false },
    });
  });

  it('kademe 2 sınırı: 8 tamamlanmış + en az 3 puanlanmış ister', () => {
    const sevenRated = genreBranch(deriveMastery(completedSet(8, { rated: 3 }), NO_KNOWLEDGE), 'action');
    expect(sevenRated.tier).toBe(2);

    const twoRated = genreBranch(deriveMastery(completedSet(8, { rated: 2 }), NO_KNOWLEDGE), 'action');
    expect(twoRated).toMatchObject({
      tier: 1,
      ratedCount: 2,
      nextTier: { needCompleted: 0, needRated: 1, needKnowledge: false },
    });

    const sevenCompleted = genreBranch(
      deriveMastery(completedSet(7, { rated: 7 }), NO_KNOWLEDGE),
      'action',
    );
    expect(sevenCompleted.tier).toBe(1);
    expect(sevenCompleted.nextTier.needCompleted).toBe(1);
  });

  it('puanlanmış = userScore > 0 (≥8 DEĞİL): 7 puanlı tamamlanmış eserler de sayılır', () => {
    // §5.2'deki "puan≥8" ifadesiyle bilinçli ayrışma: görev tanımı ve kademe
    // metni ("puanlanmış eser") >0 diyor; bu test o kararı kilitler.
    const branch = genreBranch(
      deriveMastery(completedSet(8, { rated: 8, score: 7 }), NO_KNOWLEDGE),
      'action',
    );
    expect(branch.ratedCount).toBe(8);
    expect(branch.tier).toBe(2);
  });

  it('kademe 3 sınırı: 15 + 3 puanlı + bilgi kanıtı ister; kanıtsız tier 2’de kalır', () => {
    const pending = genreBranch(deriveMastery(completedSet(15, { rated: 3 }), NO_KNOWLEDGE), 'action');
    expect(pending).toMatchObject({
      tier: 2,
      knowledgeSatisfied: false,
      nextTier: { needCompleted: 0, needRated: 0, needKnowledge: true },
    });

    const unlocked = genreBranch(
      deriveMastery(completedSet(15, { rated: 3 }), {
        challengeDaysCompleted: [0], // Pazartesi = action/shounen günü
        musicDailyCompleted: false,
      }),
      'action',
    );
    expect(unlocked).toMatchObject({
      tier: 3,
      knowledgeSatisfied: true,
      nextTier: { needCompleted: 0, needRated: 0, needKnowledge: false },
    });
  });

  it('kademe 3 kümülatiftir: puansız 15 tamamlanmış + bilgi kanıtı tier 3 açmaz', () => {
    const branch = genreBranch(
      deriveMastery(completedSet(15, { rated: 2 }), {
        challengeDaysCompleted: [0],
        musicDailyCompleted: false,
      }),
      'action',
    );
    expect(branch.tier).toBe(1);
    expect(branch.nextTier).toEqual({ needCompleted: 0, needRated: 1, needKnowledge: false });
  });
});

describe('mastery — kanıt kuralları', () => {
  it('plan_to_watch sayılmaz (niyet kanıt değildir)', () => {
    const branches = deriveMastery(
      [
        item({ status: 'plan_to_watch', userScore: 10 }),
        item({ status: 'plan_to_watch', userScore: 10 }),
        item({ status: 'plan_to_watch', userScore: 10 }),
      ],
      NO_KNOWLEDGE,
    );
    expect(branches.find((b) => b.branchKey === 'action')).toBeUndefined();
    expect(eraBranch(branches, '2020s').completedCount).toBe(0);
  });

  it('watching + yüksek puan da sayılmaz (tasteProfile gevşekliğinden katı)', () => {
    const branches = deriveMastery(
      Array.from({ length: 5 }, () => item({ status: 'watching', userScore: 10 })),
      NO_KNOWLEDGE,
    );
    expect(branches.find((b) => b.branchKey === 'action')).toBeUndefined();
  });

  it('aynı eser iki kez sayılmaz; kopyalar arasında puan birleşir', () => {
    const branches = deriveMastery(
      [
        item({ malId: 42, userScore: 0 }),
        item({ malId: 42, userScore: 9 }),
        item({ malId: 43 }),
        item({ malId: 44 }),
      ],
      NO_KNOWLEDGE,
    );
    const branch = genreBranch(branches, 'action');
    expect(branch.completedCount).toBe(3);
    expect(branch.ratedCount).toBe(1);
    expect(branch.tier).toBe(1);
  });

  it('MAL kimliği 0 ise anilist_id kimlik olur; ikisi de yoksa eser sayılmaz', () => {
    const branches = deriveMastery(
      [
        item({ malId: 0, anilistId: 21 }),
        item({ malId: 0, anilistId: 21 }),
        item({ malId: 0, anilistId: undefined }),
        item({ malId: 0, anilistId: undefined }),
      ],
      NO_KNOWLEDGE,
    );
    expect(genreBranch(branches, 'action').completedCount).toBe(1);
  });

  it('Türkçe/İngilizce tür yazımları aynı kola düşer', () => {
    const branches = deriveMastery(
      [item({ genres: ['Aksiyon'] }), item({ genres: ['Action'] }), item({ genres: ['AKSİYON'] })],
      NO_KNOWLEDGE,
    );
    const branch = genreBranch(branches, 'action');
    expect(branch.completedCount).toBe(3);
    expect(branch.label).toBe('Action');
  });
});

describe('mastery — era kolları', () => {
  it('boş listede dört era kolu tier 0 ve sayaç 0 ile döner', () => {
    const branches = deriveMastery([], NO_KNOWLEDGE);
    expect(branches).toHaveLength(4);
    for (const key of MASTERY_ERA_KEYS) {
      expect(eraBranch(branches, key)).toMatchObject({ tier: 0, completedCount: 0, ratedCount: 0 });
    }
  });

  it('yıl onluğa yuvarlanır; 1990 öncesi ve null yıl era sayılmaz ama türe sayılır', () => {
    const branches = deriveMastery(
      [
        item({ year: 1995 }),
        item({ year: 1999 }),
        item({ year: 1985 }),
        item({ year: null }),
        item({ year: 2026 }),
      ],
      NO_KNOWLEDGE,
    );
    expect(eraBranch(branches, '1990s').completedCount).toBe(2);
    expect(eraBranch(branches, '2020s').completedCount).toBe(1);
    expect(genreBranch(branches, 'action').completedCount).toBe(5);
  });
});

describe('mastery — bilgi kanıtı eşlemesi', () => {
  it('eşlenen tür yalnız kendi gününü sayar: seinen’de Pazartesi yetmez, Salı yeter', () => {
    const set = completedSet(15, { rated: 3, genre: 'Seinen' });
    const monday = genreBranch(
      deriveMastery(set, { challengeDaysCompleted: [0], musicDailyCompleted: false }),
      'seinen',
    );
    expect(monday.knowledgeSatisfied).toBe(false);
    expect(monday.tier).toBe(2);

    const tuesday = genreBranch(
      deriveMastery(set, { challengeDaysCompleted: [1], musicDailyCompleted: false }),
      'seinen',
    );
    expect(tuesday.knowledgeSatisfied).toBe(true);
    expect(tuesday.tier).toBe(3);
  });

  it('eşlenmeyen türde herhangi bir gün veya müzik günlüğü kanıttır', () => {
    const knowledge: MasteryKnowledgeEvidence = { challengeDaysCompleted: [6], musicDailyCompleted: false };
    expect(hasKnowledgeEvidenceForBranch('genre', 'horror', knowledge)).toBe(true);
    expect(
      hasKnowledgeEvidenceForBranch('genre', 'horror', { challengeDaysCompleted: [], musicDailyCompleted: true }),
    ).toBe(true);
    expect(hasKnowledgeEvidenceForBranch('genre', 'horror', NO_KNOWLEDGE)).toBe(false);
  });

  it('müzik kolunda müzik günlüğü kendi başına kanıttır (D5 örneği)', () => {
    expect(
      hasKnowledgeEvidenceForBranch('genre', 'music', {
        challengeDaysCompleted: [],
        musicDailyCompleted: true,
      }),
    ).toBe(true);
    expect(
      hasKnowledgeEvidenceForBranch('genre', 'music', {
        challengeDaysCompleted: [4],
        musicDailyCompleted: false,
      }),
    ).toBe(true);
  });

  it('era kolunda yedek kural geçerli: herhangi bir gün kanıttır', () => {
    expect(
      hasKnowledgeEvidenceForBranch('era', '1990s', { challengeDaysCompleted: [5], musicDailyCompleted: false }),
    ).toBe(true);
  });

  it('geçersiz gün indeksleri kanıt sayılmaz', () => {
    expect(hasAnyKnowledgeEvidence({ challengeDaysCompleted: [99, -1, 1.5], musicDailyCompleted: false })).toBe(false);
    expect(hasAnyKnowledgeEvidence(undefined)).toBe(false);
    expect(hasAnyKnowledgeEvidence(null)).toBe(false);
  });
});

describe('mastery — unlock anahtarı', () => {
  it('retention biçemini üretir ve geçersiz kademeyi boş bırakır', () => {
    expect(masteryUnlockKey('genre', 'Action', 2)).toBe('genre:action:2');
    expect(masteryUnlockKey('era', '1990s', 1)).toBe('era:1990s:1');
    expect(masteryUnlockKey('genre', 'action', 0)).toBe('');
    expect(masteryUnlockKey('genre', 'action', 4)).toBe('');
  });
});
