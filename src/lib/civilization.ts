/**
 * Uygarlık kimliği türetmesi (Kalıcılık Faz 3 sosyal katmanı, docs/product/03
 * §5.3 + §8.3 madde 4 / Kapı K2).
 *
 * Kimlik SEÇİLMEZ, TÜRETİLİR (D6): tohum, DNA anketinin arketipidir
 * (`strategist` / `grit` / `antihero` / `sage`, `TasteProfileSurveyModal`).
 * Ustalık baskın kolu ve tempo tercihi kimliği "güçlendirir" (sonuçta kayıtlı
 * taşınır, kullanıcının özel profilinde gösterilebilir) ama arketip
 * belirleyicidir: aynı arketipte baskın kol/tempo değişse bile civId, unvan,
 * ikon ve renk değişmez. Arketip kanıtı yoksa (DNA anketi hiç çalışmamış ya da
 * kayıt bozuk) kimlik YOKTUR — null döner, uygarlık uydurulmaz (§5.3 dürüstlük
 * kuralı; Expeditions DNA kartındaki nötr durumla aynı ilke).
 *
 * Eşleme, Expeditions sayfasındaki `CIV_BY_ARCHETYPE` ile bire bir aynıdır
 * (ikon/renk orada tanımlıydı; buraya taşındı — sayfanın kendi kopyası ana
 * ajan geçişi yapana dek durur, değerler testlerle eşit tutulur). Unvan
 * anahtarları mevcut i18n anahtarlarıdır (`exp_civ_<archetype>_title`,
 * 4 dilde tanımlı); bu modül yerelleştirme yapmaz, yalnız anahtar taşır.
 *
 * `civId`, `usersPublic` aynasına yazılan değerdir; kural deseni
 * `^[a-z0-9-]+$` ve ≤40 karakter ister (firestore.rules
 * `isValidPublicProfile`). civId'ler dil-nötr kısa slug'lardır.
 */

export type CivilizationArchetype = 'strategist' | 'grit' | 'antihero' | 'sage';

export type TastePacing = 'fast' | 'deep' | 'chill';

export interface CivilizationSummary {
  civId: string;
  archetype: CivilizationArchetype;
  titleKey: string;
  icon: string;
  color: string;
}

export interface CivilizationIdentity extends CivilizationSummary {
  /** Kimliği güçlendiren baskın ustalık kolu anahtarı; kanıt yoksa null. */
  dominantBranchKey: string | null;
  /** DNA tempo tercihi; bilinmeyen değerde null. */
  pacing: TastePacing | null;
}

export interface CivilizationInput {
  archetype?: unknown;
  dominantBranchKey?: unknown;
  pacing?: unknown;
}

export const CIV_BY_ARCHETYPE: Record<
  CivilizationArchetype,
  { civId: string; titleKey: string; icon: string; color: string }
> = {
  strategist: { civId: 'library', titleKey: 'exp_civ_strategist_title', icon: '🧠', color: '#3b82f6' },
  grit: { civId: 'ember', titleKey: 'exp_civ_grit_title', icon: '🔥', color: '#f97316' },
  antihero: { civId: 'shadow', titleKey: 'exp_civ_antihero_title', icon: '⚔️', color: '#8b5cf6' },
  sage: { civId: 'star', titleKey: 'exp_civ_sage_title', icon: '🌌', color: '#14b8a6' },
};

const ARCHETYPE_SET: ReadonlySet<string> = new Set(Object.keys(CIV_BY_ARCHETYPE));
const PACING_SET: ReadonlySet<string> = new Set<string>(['fast', 'deep', 'chill']);

/** Baskın kol anahtarı üst sınırı (retention kimlikleri ≤64 deseni). */
const MAX_BRANCH_KEY_LENGTH = 64;

function normalizeArchetype(value: unknown): CivilizationArchetype | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return clean && ARCHETYPE_SET.has(clean) ? (clean as CivilizationArchetype) : null;
}

function normalizeDominantBranchKey(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean && clean.length <= MAX_BRANCH_KEY_LENGTH ? clean : null;
}

function normalizePacing(value: unknown): TastePacing | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLowerCase();
  return PACING_SET.has(clean) ? (clean as TastePacing) : null;
}

/**
 * Kimliği türetir. Arketip yoksa/geçersizse null (baskın kol ve tempo tek
 * başına kimlik üretmez). Girdi bozuk olabilir (yerel kayıt); fonksiyon
 * hiçbir girdide fırlatmaz.
 */
export function deriveCivilization(
  input: CivilizationInput | null | undefined,
): CivilizationIdentity | null {
  if (!input || typeof input !== 'object') return null;
  const archetype = normalizeArchetype(input.archetype);
  if (!archetype) return null;
  const base = CIV_BY_ARCHETYPE[archetype];
  return {
    civId: base.civId,
    archetype,
    titleKey: base.titleKey,
    icon: base.icon,
    color: base.color,
    dominantBranchKey: normalizeDominantBranchKey(input.dominantBranchKey),
    pacing: normalizePacing(input.pacing),
  };
}

/** civId'den ters bakış (başka profilin `usersPublic.civId` gösterimi için). */
const SUMMARY_BY_CIV_ID: ReadonlyMap<string, CivilizationSummary> = new Map(
  (Object.entries(CIV_BY_ARCHETYPE) as Array<
    [CivilizationArchetype, { civId: string; titleKey: string; icon: string; color: string }]
  >).map(([archetype, base]) => [
    base.civId,
    {
      civId: base.civId,
      archetype,
      titleKey: base.titleKey,
      icon: base.icon,
      color: base.color,
    },
  ]),
);

/**
 * Aynadaki `civId` değerini kimlik özetine çevirir. Bilinmeyen/bozuk değerde
 * null (okuyucu rozet göstermez — dürüst boşluk). civId, arketip adı değildir:
 * `civilizationById('strategist')` null döner, doğru anahtar `library`'dir.
 */
export function civilizationById(civId: unknown): CivilizationSummary | null {
  if (typeof civId !== 'string') return null;
  const clean = civId.trim().toLowerCase();
  if (!clean || clean.length > 40) return null;
  return SUMMARY_BY_CIV_ID.get(clean) ?? null;
}
