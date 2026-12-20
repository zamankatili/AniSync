/**
 * gameDevC — Narratif + günlük oyun yüzeyleri için saf yardımcılar.
 * Backend/store bağımlılığı yoktur; bileşenler yerelleştirilmiş metinleri
 * t() ile üretip buradaki hesapları besler.
 */

export interface GenreToggleResult {
  next: string[];
  /** Seçim engellendiyse nedeni: tavana takıldı ('max') ya da en az 1 şartı ('min'). */
  blocked: 'max' | 'min' | null;
}

/**
 * Taste anketi tür seçimi: en fazla `max` tür, her zaman en az `min` tür kalır.
 * Engellenirse `next` değişmeden döner ve çağıran görünür geri bildirim gösterir.
 */
export const toggleGenreSelection = (
  selected: string[],
  genreId: string,
  max = 4,
  min = 1,
): GenreToggleResult => {
  if (selected.includes(genreId)) {
    if (selected.length <= min) return { next: selected, blocked: 'min' };
    return { next: selected.filter((g) => g !== genreId), blocked: null };
  }
  if (selected.length >= max) return { next: selected, blocked: 'max' };
  return { next: [...selected, genreId], blocked: null };
};

export interface GuestPollVote {
  optionId: string;
}

/**
 * Misafir oy kaydını okur: yalnızca bugünün tarihiyle eşleşen kayıt geçerli
 * sayılır. Aynı anket kimliği gün değişince yeniden açıldığında dünkü oy
 * bugün verilmiş gibi görünmesin (DailyPollModal + DailyModalManager ortak kural).
 */
export const readGuestPollVote = (raw: string | null, today: string): GuestPollVote | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { optionId?: unknown; date?: unknown };
    if (parsed.date !== today) return null;
    if (typeof parsed.optionId === 'string' && parsed.optionId) {
      return { optionId: parsed.optionId };
    }
    if (typeof parsed.optionId === 'number' && Number.isFinite(parsed.optionId)) {
      return { optionId: String(parsed.optionId) };
    }
    return null;
  } catch {
    return null;
  }
};

export interface PollLeaderResult {
  total: number;
  leaderId: string;
  leaderLabel: string;
  leaderVotes: number;
  leaderPercent: number;
  /** Kullanıcının seçiminin yüzdesi; seçili oy yoksa null. */
  selectedPercent: number | null;
  selectedIsLeader: boolean;
}

/**
 * Anket sonuç özeti: toplam oy, lider seçenek ve kullanıcının payı.
 * Toplam oy 0 ise (henüz veri yoksa) null döner — sahte sonuç gösterilmez.
 * Eşitlikte ilk seçenek liderdir (belirli/deterministik).
 */
export const pollResultLeader = (
  options: { id: string; label: string }[],
  votes: Record<string, number>,
  selectedId: string | null,
): PollLeaderResult | null => {
  if (options.length === 0) return null;
  const total = options.reduce((acc, opt) => acc + Math.max(0, votes[opt.id] || 0), 0);
  if (total <= 0) return null;

  let leader = options[0];
  let leaderVotes = Math.max(0, votes[leader.id] || 0);
  for (const opt of options.slice(1)) {
    const v = Math.max(0, votes[opt.id] || 0);
    if (v > leaderVotes) {
      leader = opt;
      leaderVotes = v;
    }
  }

  const selectedVotes = selectedId ? Math.max(0, votes[selectedId] || 0) : 0;
  return {
    total,
    leaderId: leader.id,
    leaderLabel: leader.label,
    leaderVotes,
    leaderPercent: Math.round((leaderVotes / total) * 100),
    selectedPercent: selectedId ? Math.round((selectedVotes / total) * 100) : null,
    selectedIsLeader: !!selectedId && selectedId === leader.id,
  };
};

export interface LifeDecisionCount {
  made: number;
  total: number;
}

/**
 * LifeSim özeti: seçimli olaylardan kaçına geçerli bir seçim yapıldığını sayar.
 * Bilinmeyen seçim kimlikleri karar sayılmaz (dürüst sayaç).
 */
export const countLifeDecisions = (
  events: { id: string; choices?: { id: string }[] }[],
  choicesMade: Record<string, string>,
): LifeDecisionCount => {
  let made = 0;
  let total = 0;
  for (const event of events) {
    if (!event.choices || event.choices.length === 0) continue;
    total += 1;
    const pick = choicesMade[event.id];
    if (pick && event.choices.some((c) => c.id === pick)) made += 1;
  }
  return { made, total };
};

/**
 * TextAdventure paylaşılabilir dökümü: başlık + günlük satırları + alt bilgi.
 * Komut satırları zaten "> " önekiyle saklanır; boş satırlar atılır.
 */
export const buildAdventureShareText = (
  entries: { kind: string; text: string }[],
  header: string,
  footer: string,
): string => {
  const body = entries.map((entry) => entry.text).filter((line) => line.trim().length > 0);
  return [header.trim(), ...body, footer.trim()].filter(Boolean).join('\n');
};

export interface StreakMilestone {
  /** Mevcut 7 günlük döngüde kaçıncı günde olunduğu (0-6). */
  cycleDay: number;
  /** Sonraki 7 günlük kilometre taşına kalan gün (0 = bu döngüde taşı aşıldı). */
  remaining: number;
  /** Seri, 7'nin katı bir güne tam ulaştıysa true. */
  milestoneReached: boolean;
}

/**
 * Günlük meydan okuma seri geri bildirimi: 7 günlük döngü ilerlemesi.
 * Yeni ödül uydurmaz; yalnızca mevcut seri gününün döngü içindeki yerini söyler.
 */
export const streakMilestone = (streakDays: number): StreakMilestone => {
  const days = Math.max(0, Math.floor(streakDays) || 0);
  const cycleDay = days % 7;
  return {
    cycleDay,
    remaining: cycleDay === 0 ? 0 : 7 - cycleDay,
    milestoneReached: days > 0 && cycleDay === 0,
  };
};
