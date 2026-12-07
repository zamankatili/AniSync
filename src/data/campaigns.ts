/**
 * Keşif Seferleri (Kalıcılık Faz 2 — docs/product/03 §5.1, §8.2).
 *
 * Sefer = sıralı ama kilitleyici OLMAYAN adım zinciri; ilerleme yalnız gerçek
 * watchlist/knowledge kanıtından türetilir (`src/lib/retentionProgress.ts`).
 * Bu dosya yalnız TANIM taşır; durum saklanmaz (bkz. `retention` dokümanı).
 *
 * mal_id doğrulaması (2026-12-07): her adımın mal_id'si AniList GraphQL
 * `Media(idMal)` sorgusuyla PowerShell üzerinden tek tek doğrulandı
 * (title romaji/english + startDate.year + status + countryOfOrigin).
 * Başlığı uyuşmayan adaylar listeye ALINMADI (örn. idMal 80'in
 * "Mobile Suit Gundam (1979)" çıkması, 306'nın Abenobashi olması).
 * Adımlar yalnız FINISHED eserlerden seçildi.
 *
 * Doğrulanan kayıtlar:
 *  - 1   Cowboy Bebop (1998, FINISHED, JP, TV)
 *  - 30  Neon Genesis Evangelion (1995, FINISHED, JP, TV)
 *  - 339 Serial Experiments Lain (1998, FINISHED, JP, TV)
 *  - 33  Berserk (1997, FINISHED, JP, TV)
 *  - 19  Monster (2004, FINISHED, JP, TV)
 *  - 467 Ghost in the Shell: Stand Alone Complex (2002, FINISHED, JP, TV)
 *  - 13601 PSYCHO-PASS (2012, FINISHED, JP, TV)
 *  - 50265 SPY x FAMILY (2022, FINISHED, JP, TV)
 */

export type CampaignStepVerb = 'add' | 'watch-first' | 'complete' | 'rate' | 'knowledge';

export interface CampaignStep {
  /** Sefer içinde benzersiz adım kimliği (ilerlemede `stepsDone` bunu taşır). */
  id: string;
  /**
   * Hedef eserin MAL kimliği (AniList `idMal` ile doğrulanmış).
   * `knowledge` adımında hedef eser bağlam içindir; kanıt watchlist'ten değil
   * knowledge girdisinden gelir (bkz. `retentionProgress.ts`).
   */
  malId: number;
  verb: CampaignStepVerb;
  /**
   * Yalnız `knowledge` adımında: kanıt olarak istenen challenge gün indeksi
   * (0=Pazartesi … 7=Büyük Final, `WEEK_DAYS_CONFIG`). Tanımsızsa herhangi
   * bir bilgi kanıtı (tamamlanmış challenge günü veya müzik günlüğü) yeter.
   */
  knowledgeDayIndex?: number;
}

export type CampaignFocus =
  | { kind: 'era'; fromYear: number; toYear: number }
  | { kind: 'genre'; genreKey: string }
  | { kind: 'starter' };

export interface Campaign {
  id: string;
  titleTr: string;
  descriptionTr: string;
  focus: CampaignFocus;
  /** Adımlardaki mal_id'lerin AniList ile son doğrulandığı tarih (YYYY-MM-DD). */
  lastVerified: string;
  steps: CampaignStep[];
}

const LAST_VERIFIED = '2026-12-07';

export const CAMPAIGNS: Campaign[] = [
  {
    id: 'nineties-classics',
    titleTr: "90'lar Klasikleri",
    descriptionTr: "1990'ların bitmiş klasikleriyle kısa bir zaman yolculuğu.",
    focus: { kind: 'era', fromYear: 1990, toYear: 1999 },
    lastVerified: LAST_VERIFIED,
    steps: [
      { id: 'nineties-add-bebop', malId: 1, verb: 'add' },
      { id: 'nineties-watch-bebop', malId: 1, verb: 'watch-first' },
      { id: 'nineties-complete-bebop', malId: 1, verb: 'complete' },
      { id: 'nineties-complete-evangelion', malId: 30, verb: 'complete' },
      { id: 'nineties-complete-lain', malId: 339, verb: 'complete' },
      // Bilgi halkası (§5.1 örnek zinciri adım 5): gün koşulu yok, herhangi
      // bir challenge günü veya müzik günlüğü kanıtı ilerletir.
      { id: 'nineties-knowledge', malId: 339, verb: 'knowledge' },
    ],
  },
  {
    id: 'seinen-expedition',
    titleTr: 'Seinen Seferi',
    descriptionTr: 'Olgun temalı, bitmiş seinen yolculuğu: Berserk’ten Psycho-Pass’e.',
    focus: { kind: 'genre', genreKey: 'seinen' },
    lastVerified: LAST_VERIFIED,
    steps: [
      { id: 'seinen-add-berserk', malId: 33, verb: 'add' },
      { id: 'seinen-complete-berserk', malId: 33, verb: 'complete' },
      { id: 'seinen-complete-monster', malId: 19, verb: 'complete' },
      { id: 'seinen-complete-sac', malId: 467, verb: 'complete' },
      { id: 'seinen-complete-psychopass', malId: 13601, verb: 'complete' },
      // Salı = Seinen & Psikolojik Zeka günü (WEEK_DAYS_CONFIG dayIndex 1);
      // §5.2 D5'teki "Seinen kolu ↔ Salı challenge günü" eşlemesi.
      { id: 'seinen-knowledge', malId: 33, verb: 'knowledge', knowledgeDayIndex: 1 },
    ],
  },
  {
    id: 'first-steps',
    titleTr: 'İlk Adımlar',
    descriptionTr: 'Yeni başlayan için tek eserlik kısa zafer: ekle, başla, bitir.',
    focus: { kind: 'starter' },
    lastVerified: LAST_VERIFIED,
    steps: [
      { id: 'first-add-spyxfamily', malId: 50265, verb: 'add' },
      { id: 'first-watch-spyxfamily', malId: 50265, verb: 'watch-first' },
      { id: 'first-complete-spyxfamily', malId: 50265, verb: 'complete' },
    ],
  },
];

/** Tanımlı seferi kimliğinden bulur; yoksa `undefined`. */
export function getCampaignById(id: string): Campaign | undefined {
  return CAMPAIGNS.find((campaign) => campaign.id === id);
}
