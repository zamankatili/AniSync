/**
 * Sezon yolculuğu + dönüş özeti türetme (Kalıcılık Faz 3 çekirdeği,
 * docs/product/03 §5.6/§5.7.2/§8.3).
 *
 * Saf fonksiyonlardır: tarih hesabı yeniden yazılmaz, durum saklanmaz.
 *  - Mevsim, ambiyans motorundaki kuzey meteorolojik takvimden alınır
 *    (`src/lib/ambience/season.ts` `getSeason(date, 'north')`). Yarımküre
 *    bilinçli yok sayılır: sezon bir topluluk takvimidir (§5.6 yarımküre
 *    kararı); kişisel mevsim hissi ambiyansın işidir.
 *  - Sezon yılı, AniList `seasonYear` kuralından alınır
 *    (`src/lib/season.ts` `getAnimeSeason`): Aralık, BİR SONRAKİ yılın
 *    kışına aittir. Böylece Ara 2026 ile Oca–Şub 2027 aynı
 *    `2027-winter` sezonunu paylaşır.
 *  - Milestone durumları sefer ilerlemesinden türetilir; UI kanıtlanmış
 *    anahtarları `retention.seasonProgress.milestones` alanına yazar.
 *  - Hoş geldin dönüşü özeti yalnız yapılandırılmış alanlar döndürür;
 *    suçlamasız kopya/metinsel satırlar UI katmanındadır (§5.7.2).
 */
import {
  getSeasonDefinition,
  type SeasonDefinition,
  type SeasonMilestoneEvidence,
  type SeasonMilestoneKey,
} from '../data/seasons';
import { getSeason, type Season } from './ambience/season';
import type { ExpeditionProgress } from './retentionProgress';
import { getAnimeSeason } from './season';

export interface CurrentSeason {
  /** `${seasonYear}-${seasonKey}` biçimi (örn. `2026-winter`, `2027-spring`). */
  seasonId: string;
  seasonKey: Season;
  /** AniList `seasonYear` kuralıyla (Aralık → sonraki yıl). */
  seasonYear: number;
  seasonDef: SeasonDefinition;
}

/**
 * Aktif sezonu takvimsel olarak üretir. Yarımküre parametresi yoktur:
 * güney yarımküre kullanıcısı da aynı takvim sezonunu görür (§5.6).
 */
export function getCurrentSeason(date: Date = new Date()): CurrentSeason {
  const seasonKey = getSeason(date, 'north');
  const seasonYear = getAnimeSeason(date).seasonYear;
  return {
    seasonId: `${seasonYear}-${seasonKey}`,
    seasonKey,
    seasonYear,
    seasonDef: getSeasonDefinition(seasonKey),
  };
}

export type SeasonMilestoneStatus = 'done' | 'pending';

export interface SeasonMilestoneState {
  key: SeasonMilestoneKey;
  evidence: SeasonMilestoneEvidence;
  status: SeasonMilestoneStatus;
}

export interface SeasonMilestoneInput {
  seasonDef: SeasonDefinition;
  /**
   * Sezonun bağlı seferinin ilerlemesi (`deriveExpeditionProgress` çıktısı).
   * Sefer kimliği `seasonDef.expeditionId` ile eşleşmezse milestone'lar
   * sefer kanıtından ilerletilmez (yanlış sefere kredi yazılmaz).
   */
  expeditionProgress: ExpeditionProgress | null | undefined;
  /** Aynı dönemde ankete oy verildi veya Watch Party'ye katılındı. */
  communityDone: boolean;
  /** Sezon kartı açıldı (isteğe bağlı DNA/zevk güncelleme dahil). */
  viewed: boolean;
}

/**
 * Sezon milestone durumlarını türetir (§5.6 tablosu kanıtlarıyla):
 *  - `started`: `viewed` bayrağı,
 *  - `midpoint`: aktif sefer adımlarının en az yarısı kanıtlı
 *    (`stepsDone * 2 >= totalSteps`; boş seferde asla),
 *  - `final`: aktif sefer tamamlandı,
 *  - `community`: `communityDone` bayrağı.
 * Sıra ve kanıt türleri `seasonDef.milestones` tanımından gelir.
 */
export function deriveSeasonMilestones(input: SeasonMilestoneInput): SeasonMilestoneState[] {
  const { seasonDef, expeditionProgress, communityDone, viewed } = input;
  const matchesSeasonExpedition =
    expeditionProgress != null && expeditionProgress.campaignId === seasonDef.expeditionId;
  const stepsDoneCount = matchesSeasonExpedition
    ? new Set(expeditionProgress.stepsDone).size
    : 0;
  const totalSteps = matchesSeasonExpedition ? expeditionProgress.totalSteps : 0;

  const doneByKey: Record<SeasonMilestoneKey, boolean> = {
    started: viewed === true,
    midpoint: totalSteps > 0 && stepsDoneCount * 2 >= totalSteps,
    final: matchesSeasonExpedition && expeditionProgress.completed === true,
    community: communityDone === true,
  };

  return seasonDef.milestones.map((milestone) => ({
    key: milestone.key,
    evidence: milestone.evidence,
    status: doneByKey[milestone.key] ? ('done' as const) : ('pending' as const),
  }));
}

export type WelcomeBackNextStepKind = 'expedition' | 'season' | 'none';

export interface WelcomeBackInput {
  /** Son ziyaretten beri geçen gün (≥7 ise özet gösterilir, §5.7.2). */
  gapDays: number;
  bestStreak: number;
  currentStreak: number;
  /** Devam eden seferin kaldığı adımın metni (UI'da hazırlanır; boşsa yok). */
  nextExpeditionStepLabel?: string;
  /** Aktif sezonun hâlâ geçerli kısmının metni (varsa). */
  seasonActiveLabel?: string;
}

export interface WelcomeBackSummary {
  gapDays: number;
  bestStreak: number;
  currentStreak: number;
  /**
   * Sonraki adımın türü: devam eden sefer adımı varsa `expedition`,
   * yoksa aktif sezon halkası `season`, ikisi de yoksa `none`.
   * UI kopyayı/satırları bu türe göre kurar; burası metin üretmez.
   */
  nextStepKind: WelcomeBackNextStepKind;
  nextExpeditionStepLabel: string | null;
  seasonActiveLabel: string | null;
}

function normalizeNonNegativeCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
}

function normalizeLabel(value: string | undefined): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean ? clean : null;
}

/**
 * Hoş geldin dönüşü özetini türetir (§5.7.2): `gapDays < 7` ise `null`.
 * Dönüş `null` olmayan tek seferlik sakin kartın verisidir; kopya üretmez,
 * yalnız UI'ın satır kuracağı yapılandırılmış alanları döndürür.
 * Seri değerleri negatif/sonlu olmayan girdilerde 0'a iner.
 */
export function deriveWelcomeBack(input: WelcomeBackInput): WelcomeBackSummary | null {
  if (!input || !Number.isFinite(input.gapDays) || input.gapDays < 7) {
    return null;
  }
  const nextExpeditionStepLabel = normalizeLabel(input.nextExpeditionStepLabel);
  const seasonActiveLabel = normalizeLabel(input.seasonActiveLabel);
  return {
    gapDays: Math.trunc(input.gapDays),
    bestStreak: normalizeNonNegativeCount(input.bestStreak),
    currentStreak: normalizeNonNegativeCount(input.currentStreak),
    nextStepKind: nextExpeditionStepLabel ? 'expedition' : seasonActiveLabel ? 'season' : 'none',
    nextExpeditionStepLabel,
    seasonActiveLabel,
  };
}
