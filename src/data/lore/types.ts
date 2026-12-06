// Anime/Manga evren LOR (lore) veri tipleri
// Her seri/evren için ayrı dosyada saklanır (karışmaması için).
// `en`/`ja`/`fr` opsiyonel dildir; tanımlanan alan sırasıyla { en: {...} } / { ja: {...} } / { fr: {...} } olarak yazılır.
// Eşleşmeyen alanlar varsayılan (baz TR) içerikle döner.

export interface LoreFaction {
  name: string;
  description: string;
  alignment: 'good' | 'neutral' | 'evil';
}

export interface LoreLocation {
  name: string;
  description: string;
  dangerLevel: 'low' | 'medium' | 'high' | 'extreme';
}

export interface LoreCharacter {
  name: string;
  role: string;
  powerLevel: number; // 0-100
}

export interface WorldLore {
  worldId: string;
  summary: string; // Evren özeti
  history: string; // Tarihçe
  powerSystem: {
    name: string;
    description: string;
    ranks: string[]; // Güç seviyeleri/ranklar
  };
  factions: LoreFaction[];
  locations: LoreLocation[];
  notableCharacters: LoreCharacter[];
  keyEvents: string[]; // Önemli olaylar
  themes: string[]; // Temalar
  sourceSeries: string[]; // Kaynak seriler
  /**
   * Opsiyonel EN/JA/FR çevirileri. Yalnızca çevrilen alanlar doldurulur;
   * boş kalanlar varsayılan metne (baz TR) düşeceği için tam çeviri gerekmez.
   */
  en?: WorldLoreLocale;
  ja?: WorldLoreLocale;
  fr?: WorldLoreLocale;
}

export interface WorldLoreLocale {
  summary?: string;
  history?: string;
  powerSystem?: {
    name?: string;
    description?: string;
    ranks?: string[];
  };
  factions?: LoreFaction[];
  locations?: LoreLocation[];
  notableCharacters?: LoreCharacter[];
  keyEvents?: string[];
  themes?: string[];
  sourceSeries?: string[];
}