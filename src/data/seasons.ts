/**
 * Sezon tanımları (Kalıcılık Faz 3 — docs/product/03 §5.6, §8.3).
 *
 * Sezon = meteorolojik takvime hizalı 3 aylık dönem (Ara–Şub / Mar–May /
 * Haz–Ağu / Eyl–Kas). Bu dosya yalnız TANIM taşır; hangi sezonun aktif
 * olduğu ve milestone durumları saf türetmeyle hesaplanır
 * (`src/lib/seasonJourney.ts`). Sezon id'si takvimseldir; yarımküre
 * tercihi yalnız ambiyansı etkiler, sezon eşlemesini etkilemez (§5.6).
 *
 * Sefer eşlemeleri (Faz 3 kapsamı):
 *  - winter → `nineties-classics` ("Kış Seferi Sezonu", §5.6)
 *  - spring → `first-steps` ("Bahar Premierleri")
 *  - summer → en uzun sefer ("Yaz Maratonu"): `nineties-classics` ve
 *    `seinen-expedition` 6'şar adımla en uzun; eşitlik CAMPAIGNS
 *    sırasındaki ilk en-uzun (`nineties-classics`) lehine çözüldü.
 *    Ayrıca seinen sonbahara ayrıldığı için ardışık sezonda aynı
 *    seferin tekrarı da önlenmiş olur.
 *  - autumn → `seinen-expedition` ("Sonbahar Ustalık")
 */
import type { Season } from '../lib/ambience/season';

export type SeasonKey = Season;

export type SeasonMilestoneKey = 'started' | 'midpoint' | 'final' | 'community';

export const SEASON_MILESTONE_KEYS = ['started', 'midpoint', 'final', 'community'] as const;

/**
 * Milestone kanıt türü:
 *  - `season_viewed`: sezon kartı açıldı (`viewed` girdisi),
 *  - `expedition_progress`: aktif sefer adımlarının en az yarısı kanıtlı,
 *  - `expedition_completed`: aktif sefer zinciri tamamlandı,
 *  - `community_activity`: aynı dönemde anket oyu veya Watch Party katılımı.
 */
export type SeasonMilestoneEvidence =
  | 'season_viewed'
  | 'expedition_progress'
  | 'expedition_completed'
  | 'community_activity';

export interface SeasonMilestoneDefinition {
  key: SeasonMilestoneKey;
  evidence: SeasonMilestoneEvidence;
  labelTr: string;
  descriptionTr: string;
}

export interface SeasonDefinition {
  seasonKey: SeasonKey;
  titleTr: string;
  /** Takvimsel ay aralığı etiketi (§5.6: panelde sezon adı takvimsel yazılır). */
  monthsLabelTr: string;
  descriptionTr: string;
  /** Bu sezonun yolculuğuna bağlı sefer kimliği (`src/data/campaigns.ts`). */
  expeditionId: string;
  /** §5.6 milestone halkaları; her sezonda aynı kanıt şekliyle tekrarlanır. */
  milestones: readonly SeasonMilestoneDefinition[];
}

/** §5.6 milestone tablosu (örnek değerler Faz 3'te sabitlendi). */
export const SEASON_MILESTONES: readonly SeasonMilestoneDefinition[] = [
  {
    key: 'started',
    evidence: 'season_viewed',
    labelTr: 'Sezon başlangıcı',
    descriptionTr: 'Sezon kartının açılması.',
  },
  {
    key: 'midpoint',
    evidence: 'expedition_progress',
    labelTr: 'Orta nokta',
    descriptionTr: 'Aktif sefer adımlarının en az yarısının kanıtlanması.',
  },
  {
    key: 'final',
    evidence: 'expedition_completed',
    labelTr: 'Final',
    descriptionTr: 'Aktif sefer zincirinin tamamlanması.',
  },
  {
    key: 'community',
    evidence: 'community_activity',
    labelTr: 'Topluluk halkası',
    descriptionTr: 'Aynı dönemde ankete oy verme veya Watch Party’ye katılma.',
  },
];

const DEFINITION_BY_KEY: Record<SeasonKey, SeasonDefinition> = {
  winter: {
    seasonKey: 'winter',
    titleTr: 'Kış Seferi Sezonu',
    monthsLabelTr: 'Ara–Şub',
    descriptionTr: "90'lar klasikleri seferiyle kış geceleri yolculuğu.",
    expeditionId: 'nineties-classics',
    milestones: SEASON_MILESTONES,
  },
  spring: {
    seasonKey: 'spring',
    titleTr: 'Bahar Premierleri',
    monthsLabelTr: 'Mar–May',
    descriptionTr: 'Kısa ve bitirilebilir bir başlangıç seferi.',
    expeditionId: 'first-steps',
    milestones: SEASON_MILESTONES,
  },
  summer: {
    seasonKey: 'summer',
    titleTr: 'Yaz Maratonu',
    monthsLabelTr: 'Haz–Ağu',
    descriptionTr: 'En uzun seferle uzun soluklu bir maraton.',
    expeditionId: 'nineties-classics',
    milestones: SEASON_MILESTONES,
  },
  autumn: {
    seasonKey: 'autumn',
    titleTr: 'Sonbahar Ustalık',
    monthsLabelTr: 'Eyl–Kas',
    descriptionTr: 'Seinen kolunda ustalık derinleştiren olgun temalı sefer.',
    expeditionId: 'seinen-expedition',
    milestones: SEASON_MILESTONES,
  },
};

/** Dört mevsim tanımı, meteorolojik döngü sırasıyla (kıştan başlar). */
export const SEASON_DEFINITIONS: readonly SeasonDefinition[] = [
  DEFINITION_BY_KEY.winter,
  DEFINITION_BY_KEY.spring,
  DEFINITION_BY_KEY.summer,
  DEFINITION_BY_KEY.autumn,
];

/** Sezon tanımını anahtarından bulur (dört mevsim için tanımlı). */
export function getSeasonDefinition(seasonKey: SeasonKey): SeasonDefinition {
  return DEFINITION_BY_KEY[seasonKey];
}
