import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  currentUser: null as { uid: string } | null,
}));

vi.mock('../firebase', () => ({
  auth: {
    get currentUser() {
      return mocks.currentUser;
    },
  },
  db: {},
}));

import {
  ConfessionAuthError,
  ConfessionValidationError,
  classifyConfessionError,
  confessionErrorKey,
  createConfessionNote,
  reportConfession,
} from './confessionsApi';

describe('confessionsApi hata sınıflandırma', () => {
  beforeEach(() => {
    mocks.currentUser = null;
  });

  it('bilinen hata kodlarını UI anahtarlarına eşler', () => {
    expect(classifyConfessionError(new ConfessionAuthError())).toBe('auth');
    expect(classifyConfessionError({ code: 'permission-denied' })).toBe('permission');
    expect(classifyConfessionError({ code: 'unavailable' })).toBe('offline');
    expect(classifyConfessionError({ code: 'deadline-exceeded' })).toBe('offline');
    expect(classifyConfessionError({ code: 'not-found' })).toBe('not_found');
    expect(classifyConfessionError({ code: 'aborted' })).toBe('conflict');
    expect(classifyConfessionError({ code: 'failed-precondition' })).toBe('conflict');
    expect(classifyConfessionError(new ConfessionValidationError('x'))).toBe('invalid');
    expect(classifyConfessionError(new Error('boom'))).toBe('unknown');
    expect(confessionErrorKey({ code: 'permission-denied' })).toBe('confession_error_permission');
    expect(confessionErrorKey('garip')).toBe('confession_error_unknown');
  });

  it('giriş yoksa yazma işlemleri ağa çıkmadan auth hatası verir', async () => {
    await expect(
      createConfessionNote({ text: 'gecerli bir itiraf', topic: 'secret', color: 'yellow' }),
    ).rejects.toBeInstanceOf(ConfessionAuthError);
    await expect(reportConfession('n1', 'spam')).rejects.toBeInstanceOf(ConfessionAuthError);
  });

  it('girişli kullanıcıda geçersiz uzunluk ve rapor sebebi ağa çıkmadan reddedilir', async () => {
    mocks.currentUser = { uid: 'alice' };
    await expect(
      createConfessionNote({ text: 'kisa', topic: 'secret', color: 'yellow' }),
    ).rejects.toBeInstanceOf(ConfessionValidationError);
    await expect(
      createConfessionNote({ text: 'x'.repeat(281), topic: 'secret', color: 'yellow' }),
    ).rejects.toBeInstanceOf(ConfessionValidationError);
    await expect(
      reportConfession('n1', 'invalid' as never),
    ).rejects.toBeInstanceOf(ConfessionValidationError);
  });
});
