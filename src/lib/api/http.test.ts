import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchJson, HttpError } from './http';

/**
 * Ortak HTTP katmanı: retry/backoff sözleşmesi ve iptal davranışı.
 * Özellikle: önceden iptal edilmiş sinyalle ağa ÇIKILMAZ ve backoff
 * sırasında iptal, yeni denemeyi tetiklemez (eskiden iki yol da ağa
 * tekrar çıkıyordu).
 */
const stubResponse = (init: { ok?: boolean; status?: number; body?: unknown; retryAfter?: string } = {}) =>
  ({
    ok: init.ok ?? true,
    status: init.status ?? 200,
    headers: { get: (name: string) => (name.toLowerCase() === 'retry-after' ? (init.retryAfter ?? null) : null) },
    json: async () => init.body ?? {},
  }) as Response;

describe('fetchJson — retry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('429 sonrası üstel backoff ile yeniden dener ve başarıyı döner', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(stubResponse({ ok: false, status: 429 }))
      .mockResolvedValueOnce(stubResponse({ body: { hello: 'world' } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchJson('https://example.test/x', {}, { retries: 2, baseDelayMs: 1 })).resolves.toEqual({ hello: 'world' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('Retry-After başlığı backoff süresini belirler', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(stubResponse({ ok: false, status: 429, retryAfter: '0' }))
      .mockResolvedValueOnce(stubResponse({ body: { ok: true } }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchJson('https://example.test/x', {}, { retries: 1, baseDelayMs: 5000 })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('yeniden denenemeyen 404 tek denemede HttpError fırlatır', async () => {
    const fetchMock = vi.fn(async () => stubResponse({ ok: false, status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchJson('https://example.test/x', {}, { retries: 3, baseDelayMs: 1 })).rejects.toBeInstanceOf(HttpError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('fetchJson — iptal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('önceden iptal edilmiş sinyalle ağa çıkmadan reddeder', async () => {
    const fetchMock = vi.fn(async () => stubResponse({ body: {} }));
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    controller.abort();

    await expect(fetchJson('https://example.test/x', {}, { signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('backoff sırasında iptal edilirse yeni deneme yapmaz', async () => {
    const fetchMock = vi.fn(async () => stubResponse({ ok: false, status: 429 }));
    vi.stubGlobal('fetch', fetchMock);

    const controller = new AbortController();
    const promise = fetchJson('https://example.test/x', {}, { retries: 3, baseDelayMs: 5000, signal: controller.signal });
    // İlk yanıt (429) işlenip backoff'a girilsin diye kısa bekleme.
    await new Promise((resolve) => setTimeout(resolve, 30));
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
