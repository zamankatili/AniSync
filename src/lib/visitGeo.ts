/**
 * Ziyaret coğrafyası yardımcıları — kaba ülke/bölge kodu, asla IP.
 *
 * Gizlilik sınırı:
 *  - Sunucuda Vercel'in kenar başlıklarından (`x-vercel-ip-country`,
 *    `x-vercel-ip-country-region`) YALNIZCA ülke/bölge kodu okunur;
 *    IP adresi ne döndürülür ne saklanır.
 *  - İstemci bu kodu `siteVisits` kaydına isteğe bağlı yazar; Firestore
 *    kuralları biçimi doğrular (bkz. firestore.rules).
 *  - Bilinmeyen (`XX`) ya da geçersiz değer null sayılır; ziyaret bu
 *    durumda yalnızca zaman damgasıyla kaydedilir (eski davranış).
 */

export interface VisitGeo {
  /** ISO 3166-1 alpha-2 ülke kodu (büyük harf) ya da null. */
  country: string | null;
  /** Ülke-altı bölge kodu (büyük harf) ya da null; ülke yoksa hep null. */
  region: string | null;
}

const COUNTRY_PATTERN = /^[A-Z]{2}$/;
const REGION_PATTERN = /^[A-Z0-9-]{1,24}$/;

export const normalizeCountryCode = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  if (!COUNTRY_PATTERN.test(code)) return null;
  // Vercel bilinmeyen konumda "XX" gönderir; bu bir ülke değildir.
  if (code === 'XX') return null;
  return code;
};

export const normalizeRegionCode = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return REGION_PATTERN.test(code) ? code : null;
};

type HeaderBag = Record<string, string | string[] | undefined>;

const headerValue = (headers: HeaderBag | undefined, name: string): string | undefined => {
  const raw = headers?.[name];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' ? raw : undefined;
};

/**
 * Vercel kenar başlıklarından kaba coğrafyayı ayıklar. Başlıklar yoksa
 * (yerel geliştirme, başka barındırma) her ikisi de null döner.
 */
export const parseGeoHeaders = (headers: HeaderBag | undefined): VisitGeo => {
  const country = normalizeCountryCode(headerValue(headers, 'x-vercel-ip-country'));
  const region = country
    ? normalizeRegionCode(headerValue(headers, 'x-vercel-ip-country-region'))
    : null;
  return { country, region };
};

export interface CountryCount {
  /** Ülke kodu; null = kodu olmayan (bilinmeyen/eski) kayıtlar. */
  code: string | null;
  count: number;
}

/**
 * Ziyaret kayıtlarını ülke koduna göre sayar; bilinmeyenler tek kovada
 * toplanır ve listenin sonunda yer alır. Sıralama sayıya göredir, eşitlikte kod adına.
 */
export const summarizeVisitCountries = (
  rows: readonly { country?: unknown }[],
): CountryCount[] => {
  const counts = new Map<string | null, number>();
  for (const row of rows) {
    const code = normalizeCountryCode(row?.country);
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => {
      if (a.code === null && b.code !== null) return 1;
      if (a.code !== null && b.code === null) return -1;
      if (b.count !== a.count) return b.count - a.count;
      return String(a.code).localeCompare(String(b.code));
    });
};

/** Ülke kodunun seçili dildeki adı; çözülemezse kodun kendisi. */
export const formatCountryName = (code: string | null, lang: string): string => {
  if (!code) return '';
  try {
    const name = new Intl.DisplayNames([lang], { type: 'region' }).of(code);
    // Intl, bilinmeyen kodlarda "Unknown Region" benzeri yer tutucular döner.
    if (!name || /unknown/i.test(name)) return code;
    return name;
  } catch {
    return code;
  }
};
