/**
 * AI / yazma uçları için ortak kapı: CORS allowlist + Firebase ID doğrulama +
 * kullanıcı (uid) bazlı hız sınırı.
 *
 * - CORS: yalnız bilinen kökenlere (uygulama alan adı + Capacitor kabukları)
 *   izin verilir; env ile `API_ALLOWED_ORIGINS` genişletilebilir. `*` yok.
 * - Kimlik: `requireApiAuth` (üretimde Bearer zorunlu, dev'de serbest).
 * - Kota: girişli istekler uid anahtarıyla sayılır; IP anahtarı yalnız
 *   geliştirme/anonymous isteklerde yedek olarak kullanılır (rateLimit.ts).
 */
import { requireApiAuth, type ApiAuthResult } from './apiAuth';
import { enforceRateLimit, type RateLimitRule } from './rateLimit';

interface MinimalResponse {
  setHeader(name: string, value: string | number): unknown;
  status(code: number): { json(body: unknown): unknown; end?(): unknown };
}

interface MinimalRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

export const DEFAULT_ALLOWED_ORIGINS = [
  'https://anisync-tau.vercel.app',
  'capacitor://localhost',
  'http://localhost',
  'https://localhost',
] as const;

/** İzinli köken listesi: varsayılanlar + `API_ALLOWED_ORIGINS` (virgülle). */
export function getAllowedOrigins(): string[] {
  const extra = String(process.env.API_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return [...new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra])];
}

export function isOriginAllowed(origin: string): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  return getAllowedOrigins().includes(normalized);
}

/** İstekte Origin varsa ve allowlist'teyse yanıt başlıklarını ekler. */
export function applyApiCors(req: MinimalRequest, res: MinimalResponse): void {
  const rawOrigin = req?.headers?.origin;
  const origin = Array.isArray(rawOrigin) ? rawOrigin[0] : rawOrigin;
  if (!origin) return;
  res.setHeader('Vary', 'Origin');
  if (isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
}

/** OPTIONS ön kontrolünü sonlandırır; true dönerse handler erken çıkmalıdır. */
export function handleApiPreflight(req: MinimalRequest, res: MinimalResponse): boolean {
  applyApiCors(req, res);
  if (String(req?.method ?? '').toUpperCase() !== 'OPTIONS') return false;
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.status(204).end?.();
  return true;
}

/**
 * Kimlik + kota kapısı. Başarısızsa yanıtı yazar ve `null` döner; başarılıysa
 * doğrulanmış kimliği (uid dahil) döner ve handler `preAuth` olarak kullanır
 * (token ikinci kez doğrulanmaz).
 */
export async function guardApiRequest(
  req: MinimalRequest,
  res: MinimalResponse,
  rule: RateLimitRule,
): Promise<ApiAuthResult | null> {
  applyApiCors(req, res);
  const auth = await requireApiAuth(req.headers as Record<string, unknown> | undefined);
  if (!auth.ok) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(auth.status ?? 401).json({ error: auth.error ?? 'Unauthorized' });
    return null;
  }
  if (!(await enforceRateLimit(req, res, rule, auth.uid))) return null;
  return auth;
}
