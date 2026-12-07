/**
 * Ülke → dil eşlemesi (desteklenen diller: tr / en / ja / fr).
 *
 * Kaynak: Vercel kenar başlıkları (`/api/geo`) — ülke + bölge kodu; IP yok.
 * Bilinmeyen/geçersiz ülke için null döner ve çağıran dedektör
 * sonucunu (tarayıcı dili) korur. Kanada ve İsviçre'de bölge kodu
 * belirleyicidir (QC→fr, frankofon kantonlar→fr); geri kalan her
 * geçerli ülke için İngilizce en güvenli varsayılandır.
 */

export type SupportedLang = 'tr' | 'en' | 'ja' | 'fr';

const COUNTRY_LANGUAGE: Record<string, SupportedLang> = {
  TR: 'tr',
  AZ: 'tr',
  JP: 'ja',
  FR: 'fr',
  BE: 'fr',
  LU: 'fr',
  MC: 'fr',
};

const CH_FR_CANTONS = new Set(['GE', 'VD', 'FR', 'NE', 'JU', 'VS']);

export const languageForCountry = (
  country: unknown,
  region?: unknown,
): SupportedLang | null => {
  if (typeof country !== 'string') return null;
  const code = country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code) || code === 'XX') return null;

  const regionCode =
    typeof region === 'string' ? region.trim().toUpperCase() : '';

  if (code === 'CH') {
    return CH_FR_CANTONS.has(regionCode) ? 'fr' : 'en';
  }
  if (code === 'CA') {
    return regionCode === 'QC' ? 'fr' : 'en';
  }

  return COUNTRY_LANGUAGE[code] ?? 'en';
};
