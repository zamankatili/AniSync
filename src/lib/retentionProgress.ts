/**
 * Sefer ilerlemesi türetme + retention dokümanı sanitizer'ı
 * (Kalıcılık Faz 2 çekirdeği, docs/product/03 §5.1/§5.2/§8.2;
 * Faz 3 §5.6 sezon ilerlemesi alanı).
 *
 * Saklanan tek şey kimliklerdir (`startedExpeditions`, `masteryUnlocked`,
 * `seasonProgress`); adım ilerlemesi her seferinde watchlist/knowledge'tan
 * türetilir. Bu modül AppStore'a dokunmaz — senkron köprüsü UI/sync
 * ajanının işidir.
 */
import type { Campaign, CampaignStep } from '../data/campaigns';
import { SEASON_MILESTONE_KEYS } from '../data/seasons';
import type { WatchStatus } from '../types';
import {
  hasAnyKnowledgeEvidence,
  type MasteryKnowledgeEvidence,
} from './mastery';

export type { MasteryKnowledgeEvidence };

export interface RetentionWatchItem {
  status: WatchStatus;
  userScore: number;
  episodesWatched: number;
  anime?: {
    mal_id?: number;
    anilist_id?: number;
  } | null;
}

export interface ExpeditionProgress {
  campaignId: string;
  /** Kanıtı olan adım kimlikleri, sefer sırasıyla. */
  stepsDone: string[];
  /** İlk yapılmamış adım; hepsi yapıldıysa null. */
  currentStepId: string | null;
  /** En az bir adım kanıtı var mı? */
  started: boolean;
  /** Tüm adımlar tamam mı? (Boş seferde false.) */
  completed: boolean;
  totalSteps: number;
}

function matchesStepItem(item: RetentionWatchItem, malId: number): boolean {
  return item.anime?.mal_id === malId;
}

function isStepDone(
  step: CampaignStep,
  watchlist: RetentionWatchItem[],
  knowledge?: MasteryKnowledgeEvidence | null,
): boolean {
  if (step.verb === 'knowledge') {
    if (step.knowledgeDayIndex !== undefined) {
      return (knowledge?.challengeDaysCompleted ?? []).includes(step.knowledgeDayIndex);
    }
    return hasAnyKnowledgeEvidence(knowledge);
  }

  const matches = watchlist.filter((item) => item && matchesStepItem(item, step.malId));
  if (matches.length === 0) return false;

  switch (step.verb) {
    case 'add':
      return true;
    case 'watch-first':
      return matches.some((item) => (item.episodesWatched ?? 0) >= 1);
    case 'complete':
      return matches.some((item) => item.status === 'completed');
    case 'rate':
      return matches.some((item) => (item.userScore ?? 0) > 0);
    default:
      return false;
  }
}

/**
 * Bir seferin ilerlemesini türetir.
 *
 * Adımlar sıralıdır ama kilitleyici değildir (§5.1 D4): sonraki adım
 * öncekinden önce kanıtlanabilir; `currentStepId` her zaman ilk
 * yapılmamış adımdır. Süre sınırı yoktur.
 */
export function deriveExpeditionProgress(
  def: Campaign,
  watchlist: RetentionWatchItem[] | null | undefined,
  knowledge?: MasteryKnowledgeEvidence | null,
): ExpeditionProgress {
  const items = watchlist ?? [];
  const stepsDone = def.steps
    .filter((step) => isStepDone(step, items, knowledge))
    .map((step) => step.id);
  const doneSet = new Set(stepsDone);
  const current = def.steps.find((step) => !doneSet.has(step.id));

  return {
    campaignId: def.id,
    stepsDone,
    currentStepId: current ? current.id : null,
    started: stepsDone.length > 0,
    completed: def.steps.length > 0 && stepsDone.length === def.steps.length,
    totalSteps: def.steps.length,
  };
}

/** Tüm seferler için toplu türetme (UI listesi için kolaylık). */
export function deriveAllExpeditionProgress(
  campaigns: Campaign[],
  watchlist: RetentionWatchItem[] | null | undefined,
  knowledge?: MasteryKnowledgeEvidence | null,
): ExpeditionProgress[] {
  return campaigns.map((campaign) => deriveExpeditionProgress(campaign, watchlist, knowledge));
}

/**
 * Faz 3 sezon ilerlemesi (`seasonJourney.getCurrentSeason` çıktısıyla
 * kullanılan tek aktif/son sezon kaydı, §5.6):
 *  - `seasonId`: `getCurrentSeason` biçimi (`YYYY-<winter|spring|summer|autumn>`,
 *    Aralık bir sonraki yılın kışına yazılır; örn. `2027-winter`),
 *  - `milestones`: kanıtlanmış milestone anahtarları (`started` / `midpoint` /
 *    `final` / `community`, `src/data/seasons.ts`),
 *  - `completedAt`: sezon tamamlandığında ISO zaman damgası (isteğe bağlı).
 */
export interface SeasonProgress {
  seasonId: string;
  milestones: string[];
  completedAt?: string;
}

/**
 * `users/{uid}/customData/retention` dokümanının istemci şeması (v1).
 * `masteryUnlocked` girdileri `masteryUnlockKey()` biçimindedir
 * (örn. `genre:action:2`); sanitizer biçimi doğrulamaz, yalnız temizler.
 * `seasonProgress` Faz 3'te eklenen isteğe bağlı alandır; eski (Faz 2)
 * dokümanlarda yoktur ve yokluğu geçerli sayılır — şema sürümü `v: 1` kalır.
 */
export interface RetentionProgressDoc {
  v: 1;
  startedExpeditions: string[];
  masteryUnlocked: string[];
  seasonProgress?: SeasonProgress;
}

/** Boş v1 dokümanı (her çağrıda taze dizi kopyalarıyla). */
export function emptyRetentionProgress(): RetentionProgressDoc {
  return { v: 1, startedExpeditions: [], masteryUnlocked: [] };
}

const MAX_STARTED_EXPEDITIONS = 50;
const MAX_MASTERY_UNLOCKED = 250;
const MAX_ENTRY_LENGTH = 64;

function sanitizeStringList(value: unknown, maxEntries: number): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const clean = entry.trim();
    if (!clean || clean.length > MAX_ENTRY_LENGTH) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= maxEntries) break;
  }
  return out;
}

/** `seasonJourney.getCurrentSeason` çıktısı `seasonId` biçimiyle aynı. */
const SEASON_ID_PATTERN = /^\d{4}-(winter|spring|summer|autumn)$/;
const SEASON_MILESTONE_KEY_SET: ReadonlySet<string> = new Set(SEASON_MILESTONE_KEYS);

function sanitizeSeasonMilestones(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') continue;
    const clean = entry.trim();
    if (!SEASON_MILESTONE_KEY_SET.has(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

/**
 * `seasonProgress` alanını alan bazlı fail-closed temizler:
 *  - alan nesne değilse ya da `seasonId` biçim dışıysa alan tümüyle düşer
 *    (dokümanın diğer alanları korunur),
 *  - `milestones` dizi değilse boş listeye iner; girdiler bilinen
 *    milestone anahtarlarıyla sınırlanır, tekilleştirilir,
 *  - `completedAt` metin değilse / ayrıştırılamıyorsa yalnız o alan düşer.
 */
function sanitizeSeasonProgress(value: unknown): SeasonProgress | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const progress = value as Record<string, unknown>;
  if (typeof progress.seasonId !== 'string') return undefined;
  const seasonId = progress.seasonId.trim();
  if (!SEASON_ID_PATTERN.test(seasonId)) return undefined;

  const milestones = sanitizeSeasonMilestones(progress.milestones);
  const completedAtRaw = typeof progress.completedAt === 'string' ? progress.completedAt.trim() : '';
  const completedAt =
    completedAtRaw &&
    completedAtRaw.length <= MAX_ENTRY_LENGTH &&
    !Number.isNaN(Date.parse(completedAtRaw))
      ? completedAtRaw
      : undefined;

  return {
    seasonId,
    milestones,
    ...(completedAt ? { completedAt } : {}),
  };
}

/**
 * Retention dokümanını alan bazlı fail-closed temizler:
 * bozuk/vardiya dışı alan varsayılana iner, sağlam alanlar korunur.
 * Tanınmayan üst alanlar düşer; çıktı her zaman tam v1 şemasıdır.
 * `v` bozuk olsa bile geçerli diziler korunur (v çıktıda hep 1 olur) —
 * sürümü bilinmeyen şeklin dizileri kimlik listesi olduğu için yeniden
 * yorumlanmaz, yalnız uzunluk/çift kırpması uygulanır.
 * `seasonProgress` bozuksa alan düşer (diğer alanlar kalır); alan yoksa
 * (eski Faz 2 dokümanı) çıktı da alanı içermez.
 */
export function sanitizeRetentionProgress(raw: unknown): RetentionProgressDoc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return emptyRetentionProgress();
  }
  const doc = raw as Record<string, unknown>;
  const seasonProgress = sanitizeSeasonProgress(doc.seasonProgress);
  return {
    v: 1,
    startedExpeditions: sanitizeStringList(doc.startedExpeditions, MAX_STARTED_EXPEDITIONS),
    masteryUnlocked: sanitizeStringList(doc.masteryUnlocked, MAX_MASTERY_UNLOCKED),
    ...(seasonProgress ? { seasonProgress } : {}),
  };
}
