import { describe, expect, it } from 'vitest';
import {
  applyApiCors,
  guardApiRequest,
  handleApiPreflight,
  isOriginAllowed,
} from './apiGuard';
import { RATE_LIMITS } from './rateLimit';

function createRes() {
  const headers: Record<string, string | number> = {};
  let statusCode = 0;
  let body: unknown;
  let ended = false;
  const res = {
    setHeader(name: string, value: string | number) {
      headers[name] = value;
      return res;
    },
    status(code: number) {
      statusCode = code;
      return {
        json(payload: unknown) {
          body = payload;
          return res;
        },
        end() {
          ended = true;
          return res;
        },
      };
    },
  };
  return {
    res,
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    get ended() {
      return ended;
    },
  };
}

describe('apiGuard', () => {
  it('CORS allowlist yalnız bilinen kökenleri kabul eder', () => {
    expect(isOriginAllowed('https://anisync-tau.vercel.app')).toBe(true);
    expect(isOriginAllowed('capacitor://localhost')).toBe(true);
    expect(isOriginAllowed('http://localhost')).toBe(true);
    expect(isOriginAllowed('https://evil.example')).toBe(false);
    expect(isOriginAllowed('')).toBe(false);
  });

  it('applyApiCors izinli kökene ACAO ekler, yabancı kökene eklemez', () => {
    const allowed = createRes();
    applyApiCors({ headers: { origin: 'https://anisync-tau.vercel.app' } }, allowed.res);
    expect(allowed.headers['Access-Control-Allow-Origin']).toBe('https://anisync-tau.vercel.app');
    expect(allowed.headers.Vary).toBe('Origin');

    const blocked = createRes();
    applyApiCors({ headers: { origin: 'https://evil.example' } }, blocked.res);
    expect(blocked.headers['Access-Control-Allow-Origin']).toBeUndefined();
  });

  it('OPTIONS ön kontrolü 204 ile biter ve izinli başlıkları yazar', () => {
    const ctx = createRes();
    const handled = handleApiPreflight(
      { method: 'OPTIONS', headers: { origin: 'capacitor://localhost' } },
      ctx.res,
    );
    expect(handled).toBe(true);
    expect(ctx.statusCode).toBe(204);
    expect(ctx.ended).toBe(true);
    expect(ctx.headers['Access-Control-Allow-Headers']).toContain('Authorization');
    expect(ctx.headers['Access-Control-Allow-Methods']).toContain('POST');
  });

  it('geçersiz Bearer token 401 ile reddedilir', async () => {
    const ctx = createRes();
    const result = await guardApiRequest(
      { method: 'POST', headers: { authorization: 'Bearer not-a-jwt' } },
      ctx.res,
      RATE_LIMITS.translate,
    );
    expect(result).toBeNull();
    expect(ctx.statusCode).toBe(401);
    expect(ctx.body).toEqual({ error: 'Invalid token' });
  });
});
