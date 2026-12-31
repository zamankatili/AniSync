import { describe, expect, it } from 'vitest';
import {
  isErrorReportingConfigured,
  scrubEvent,
  SENTRY_DSN,
  captureError,
  captureMessage,
} from './errorReporting';

describe('errorReporting', () => {
  it('is disabled when no DSN is configured', () => {
    expect(SENTRY_DSN).toBe('');
    expect(isErrorReportingConfigured()).toBe(false);
    // No-op çağrılar hata fırlatmamalı.
    expect(() => captureError(new Error('x'))).not.toThrow();
    expect(() => captureMessage('x')).not.toThrow();
  });

  it('removes user identity from events', () => {
    const cleaned = scrubEvent({
      user: { email: 'user@example.com', id: 'uid-1' },
      message: 'boom',
    });
    expect(cleaned.user).toBeUndefined();
    expect(cleaned.message).toBe('boom');
  });

  it('strips query strings and request bodies', () => {
    const cleaned = scrubEvent({
      request: {
        url: 'https://anisync-tau.vercel.app/api/translate?token=secret',
        data: { email: 'user@example.com' },
        cookies: 'session=abc',
      },
    });
    const request = cleaned.request as Record<string, unknown>;
    expect(request.url).toBe('https://anisync-tau.vercel.app/api/translate');
    expect(request.data).toBeUndefined();
    expect(request.cookies).toBeUndefined();
  });

  it('sanitises breadcrumb URLs', () => {
    const cleaned = scrubEvent({
      breadcrumbs: [
        { message: 'navigate', data: { url: '/anime/16498?utm=x' } },
        { message: 'plain' },
      ],
    });
    const crumbs = cleaned.breadcrumbs as Array<Record<string, unknown>>;
    expect((crumbs[0].data as Record<string, unknown>).url).toBe('/anime/16498');
    expect(crumbs[1]).toEqual({ message: 'plain' });
  });

  it('masks emails, bearer tokens and URL queries in messages and exceptions (G-23)', () => {
    const cleaned = scrubEvent({
      message: 'login failed for user@example.com Bearer abc.def-123',
      logentry: { message: 'mail a@b.co', formatted: 'https://api.test/x?token=secret' },
      exception: {
        values: [
          { type: 'Error', value: 'contact me at foo.bar+tag@example.org' },
          { type: 'Other', value: 'safe message' },
        ],
      },
    });
    expect(cleaned.message).toBe('login failed for [email] Bearer [redacted]');
    const logentry = cleaned.logentry as Record<string, unknown>;
    expect(logentry.message).toBe('mail [email]');
    expect(logentry.formatted).toBe('https://api.test/x');
    const values = (cleaned.exception as { values: Array<Record<string, unknown>> }).values;
    expect(values[0].value).toBe('contact me at [email]');
    expect(values[1].value).toBe('safe message');
  });

  it('drops unknown extra keys, sensitive request headers and unknown breadcrumb data', () => {
    const cleaned = scrubEvent({
      request: {
        url: 'https://app.test/page?x=1',
        headers: { Authorization: 'Bearer secret' },
        query_string: 'token=secret',
      },
      extra: {
        surface: 'checkout',
        componentStack: 'in <App> at user@example.com',
        userEmail: 'leak@example.com',
        rawPayload: { password: 'x' },
      },
      breadcrumbs: [
        { message: 'mail user@example.com', data: { url: '/x?t=1', email: 'a@b.co', status_code: 500 } },
      ],
    });
    const request = cleaned.request as Record<string, unknown>;
    expect(request.headers).toBeUndefined();
    expect(request.query_string).toBeUndefined();
    const extra = cleaned.extra as Record<string, unknown>;
    expect(extra.surface).toBe('checkout');
    expect(extra.componentStack).toBe('in <App> at [email]');
    expect(extra.userEmail).toBeUndefined();
    expect(extra.rawPayload).toBeUndefined();
    const crumbs = cleaned.breadcrumbs as Array<Record<string, unknown>>;
    expect(crumbs[0].message).toBe('mail [email]');
    expect(crumbs[0].data).toEqual({ url: '/x', status_code: 500 });
  });
});
