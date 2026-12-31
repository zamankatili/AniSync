/**
 * Sentry hata raporlama — env kapılı, tembel yüklenen ve kişisel veri temizleyici.
 *
 *  - `VITE_SENTRY_DSN` yoksa hiçbir şey yüklenmez (dev/test no-op).
 *  - SDK **yalnızca ilk hata yakalandığında** dinamik import edilir. Böylece
 *    hiç hata olmayan ziyaretlerde ~40 KB'lık paket indirilmez.
 *  - Global `error` / `unhandledrejection` dinleyicileri hemen kurulur; SDK
 *    gelene kadar oluşan en fazla 10 hata tamponlanır ve sonra gönderilir.
 *  - `sendDefaultPii: false`; `beforeSend` içinde kullanıcı, istek gövdesi,
 *    çerezler ve URL query'si silinir.
 *  - Performans izleme (tracing) bilinçli olarak kapalı: davranış ölçümü GA4'te.
 */
import type { ErrorEvent } from '@sentry/browser';

type SentryModule = typeof import('@sentry/browser');

export const SENTRY_DSN = String(import.meta.env.VITE_SENTRY_DSN ?? '').trim();
export const SENTRY_RELEASE = String(import.meta.env.VITE_SENTRY_RELEASE ?? '').trim();

const MAX_BUFFERED = 10;

interface BufferedError {
  error: unknown;
  context?: Record<string, unknown>;
}

let client: SentryModule | null = null;
let loadPromise: Promise<SentryModule | null> | null = null;
let handlersInstalled = false;
const buffer: BufferedError[] = [];

/** Aynı hatanın kısa sürede tekrar gönderilmesini engelleyen parmak izi. */
const recent = new Map<string, number>();
const DEDUPE_WINDOW_MS = 5_000;

export const isErrorReportingConfigured = (): boolean => /^https?:\/\//.test(SENTRY_DSN);

const fingerprint = (value: unknown): string => {
  if (value instanceof Error) return `${value.name}:${value.message}`;
  return String(value).slice(0, 200);
};

const shouldSkip = (error: unknown): boolean => {
  const key = fingerprint(error);
  const now = Date.now();
  const last = recent.get(key) ?? 0;
  if (now - last < DEDUPE_WINDOW_MS) return true;
  recent.set(key, now);
  if (recent.size > 50) {
    for (const [k, at] of recent) {
      if (now - at > DEDUPE_WINDOW_MS) recent.delete(k);
    }
  }
  return false;
};

/** URL'lerdeki query/hash ve kullanıcı kimliği taşıyabilecek alanları temizler. */
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi;
const URL_QUERY_PATTERN = /(https?:\/\/[^\s?#]+)[?#][^\s]*/gi;

/** Serbest metindeki e-posta, token ve URL query'sini maskeler. */
export function sanitizeErrorText(value: string): string {
  return value
    .replace(EMAIL_PATTERN, '[email]')
    .replace(BEARER_PATTERN, 'Bearer [redacted]')
    .replace(URL_QUERY_PATTERN, '$1');
}

function sanitizeUrl(value: string): string {
  return sanitizeErrorText(value.split(/[?#]/)[0]);
}

/** `extra` yalnız bilinen bağlam anahtarlarını taşır; serbest veri gönderilmez. */
const ALLOWED_EXTRA_KEYS = new Set([
  'surface',
  'componentStack',
  'boundary',
  'route',
  'feature',
  'component',
]);

const ALLOWED_BREADCRUMB_DATA_KEYS = new Set([
  'url',
  'method',
  'status_code',
  'status',
  'from',
  'to',
  'reason',
  'category',
  'type',
  'name',
  'path',
]);

function cleanExtra(extra: unknown): Record<string, unknown> | undefined {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(extra as Record<string, unknown>)) {
    if (!ALLOWED_EXTRA_KEYS.has(key)) continue;
    if (typeof value === 'string') {
      out[key] = sanitizeErrorText(value).slice(0, 2000);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value == null) {
      out[key] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanBreadcrumbData(data: unknown): Record<string, unknown> | undefined {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!ALLOWED_BREADCRUMB_DATA_KEYS.has(key)) continue;
    if (typeof value === 'string') {
      out[key] = key === 'url' || key === 'from' || key === 'to' || key === 'path'
        ? sanitizeUrl(value)
        : sanitizeErrorText(value).slice(0, 300);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      out[key] = value;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanBreadcrumb(crumb: unknown): unknown {
  if (!crumb || typeof crumb !== 'object' || Array.isArray(crumb)) return crumb;
  const entry = crumb as Record<string, unknown>;
  const next: Record<string, unknown> = { ...entry };
  if (typeof next.message === 'string') {
    next.message = sanitizeErrorText(next.message).slice(0, 500);
  }
  if ('data' in entry) {
    const cleanedData = cleanBreadcrumbData(entry.data);
    if (cleanedData) next.data = cleanedData;
    else delete next.data;
  }
  return next;
}

/**
 * Sentry olayından kullanıcı kimliği, istek gövdesi/başlığı, e-posta, token ve
 * serbest `extra` alanlarını temizler (G-23).
 */
export function scrubEvent(event: Record<string, unknown>): Record<string, unknown> {
  const next = { ...event };
  delete next.user;

  if (typeof next.message === 'string') {
    next.message = sanitizeErrorText(next.message);
  }

  const logentry = next.logentry as Record<string, unknown> | undefined;
  if (logentry && typeof logentry === 'object') {
    next.logentry = {
      ...logentry,
      ...(typeof logentry.message === 'string' ? { message: sanitizeErrorText(logentry.message) } : {}),
      ...(typeof logentry.formatted === 'string' ? { formatted: sanitizeErrorText(logentry.formatted) } : {}),
    };
  }

  const exception = next.exception as { values?: unknown } | undefined;
  if (exception && Array.isArray(exception.values)) {
    next.exception = {
      ...exception,
      values: exception.values.map((item) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
        const value = item as Record<string, unknown>;
        return typeof value.value === 'string'
          ? { ...value, value: sanitizeErrorText(value.value).slice(0, 2000) }
          : value;
      }),
    };
  }

  const request = next.request as Record<string, unknown> | undefined;
  if (request) {
    const url = typeof request.url === 'string' ? sanitizeUrl(request.url) : undefined;
    next.request = {
      ...request,
      ...(url ? { url } : {}),
      data: undefined,
      cookies: undefined,
      headers: undefined,
      query_string: undefined,
      env: undefined,
    };
  }

  if ('extra' in next) {
    const cleanedExtra = cleanExtra(next.extra);
    if (cleanedExtra) next.extra = cleanedExtra;
    else delete next.extra;
  }

  const tags = next.tags;
  if (tags && typeof tags === 'object' && !Array.isArray(tags)) {
    const cleanTags: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(tags as Record<string, unknown>)) {
      if (typeof value === 'string') cleanTags[key] = sanitizeErrorText(value).slice(0, 200);
      else if (typeof value === 'number' || typeof value === 'boolean') cleanTags[key] = value;
    }
    next.tags = cleanTags;
  }

  if (Array.isArray(next.breadcrumbs)) {
    next.breadcrumbs = next.breadcrumbs.map(cleanBreadcrumb);
  }

  return next;
}

function installGlobalHandlers(): void {
  if (handlersInstalled || typeof window === 'undefined') return;
  handlersInstalled = true;

  window.addEventListener('error', (event) => {
    if (event.error) captureError(event.error, { surface: 'window.error' });
  });
  window.addEventListener('unhandledrejection', (event) => {
    captureError(event.reason, { surface: 'unhandledrejection' });
  });
}

/** SDK'yı (varsa) bir kez yükler ve bekleyen hataları gönderir. */
function ensureClient(): Promise<SentryModule | null> {
  if (client) return Promise.resolve(client);
  if (loadPromise) return loadPromise;
  if (!isErrorReportingConfigured() || typeof window === 'undefined') {
    return Promise.resolve(null);
  }

  loadPromise = (async () => {
    try {
      const Sentry = await import('@sentry/browser');
      Sentry.init({
        dsn: SENTRY_DSN,
        environment: import.meta.env.MODE,
        ...(SENTRY_RELEASE ? { release: SENTRY_RELEASE } : {}),
        sendDefaultPii: false,
        tracesSampleRate: 0,
        ignoreErrors: [
          'ResizeObserver loop limit exceeded',
          'ResizeObserver loop completed with undelivered notifications',
          'Non-Error promise rejection captured',
          'Failed to fetch',
          'NetworkError when attempting to fetch resource.',
          'Load failed',
        ],
        beforeSend(event) {
          return scrubEvent(event as unknown as Record<string, unknown>) as unknown as ErrorEvent;
        },
      });
      client = Sentry;
      for (const item of buffer.splice(0, buffer.length)) {
        Sentry.captureException(item.error, item.context ? { extra: item.context } : undefined);
      }
      return Sentry;
    } catch (error) {
      // Raporlama başarısız olsa da uygulama çalışmaya devam eder.
      console.warn('[errorReporting] Sentry başlatılamadı:', error);
      return null;
    }
  })();

  return loadPromise;
}

/**
 * Global dinleyicileri kurar. SDK'yı indirmez — yükleme ilk hatada olur.
 * Birden çok çağrı güvenlidir.
 */
export function initErrorReporting(): void {
  if (typeof window === 'undefined') return;
  if (!isErrorReportingConfigured()) return;
  installGlobalHandlers();
}

/** Yakalanan hatayı (mümkünse) Sentry'ye gönderir. */
export function captureError(error: unknown, context?: Record<string, unknown>): void {
  if (!isErrorReportingConfigured()) return;
  if (shouldSkip(error)) return;

  if (!client) {
    if (buffer.length < MAX_BUFFERED) buffer.push({ error, context });
    void ensureClient();
    return;
  }

  client.captureException(error, context ? { extra: context } : undefined);
}

/** Kritik ama istisna olmayan olaylar (örn. başarısız yapılandırma). */
export function captureMessage(message: string, context?: Record<string, unknown>): void {
  if (!isErrorReportingConfigured()) return;
  if (client) {
    client.captureMessage(message, context ? { extra: context } : undefined);
    return;
  }
  void ensureClient().then((sentry) => {
    sentry?.captureMessage(message, context ? { extra: context } : undefined);
  });
}
