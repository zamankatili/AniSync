/**
 * Sefer ilerlemesi türetme + retention dokümanı sanitizer'ı
 * (Kalıcılık Faz 2 çekirdeği, docs/product/03 §5.1/§5.2/§8.2).
 *
 * Saklanan tek şey kimliklerdir (`startedExpeditions`, `masteryUnlocked`);
 * adım ilerlemesi her seferinde watchlist/knowledge'tan türetilir.
 * Bu modül AppStore'a dokunmaz — senkron köprüsü UI/sync ajanının işidir.
 */
import type { Campaign, CampaignStep } from '../data/campaigns';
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
 * `users/{uid}/customData/retention` dokümanının istemci şeması (v1).
 * `masteryUnlocked` girdileri `masteryUnlockKey()` biçimindedir
 * (örn. `genre:action:2`); sanitizer biçimi doğrulamaz, yalnız temizler.
 */
export interface RetentionProgressDoc {
  v: 1;
  startedExpeditions: string[];
  masteryUnlocked: string[];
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

/**
 * Retention dokümanını alan bazlı fail-closed temizler:
 * bozuk/vardiya dışı alan varsayılana iner, sağlam alanlar korunur.
 * Tanınmayan üst alanlar düşer; çıktı her zaman tam v1 şemasıdır.
 * `v` bozuk olsa bile geçerli diziler korunur (v çıktıda hep 1 olur) —
 * sürümü bilinmeyen şeklin dizileri kimlik listesi olduğu için yeniden
 * yorumlanmaz, yalnız uzunluk/çift kırpması uygulanır.
 */
export function sanitizeRetentionProgress(raw: unknown): RetentionProgressDoc {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return emptyRetentionProgress();
  }
  const doc = raw as Record<string, unknown>;
  return {
    v: 1,
    startedExpeditions: sanitizeStringList(doc.startedExpeditions, MAX_STARTED_EXPEDITIONS),
    masteryUnlocked: sanitizeStringList(doc.masteryUnlocked, MAX_MASTERY_UNLOCKED),
  };
}
