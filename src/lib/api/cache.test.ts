import { describe, expect, it, vi } from 'vitest';
import { dedupe } from './cache';

/**
 * `dedupe` sözleşmesi: aynı anahtar = tek üretim; sinyal çağıran
 * bazındadır — bir çağıranın iptali paylaşılan üretimi ve diğer
 * çağıranları öldürmez (eskiden ilk çağıranın sinyali paylaşımı
 * belirliyordu).
 */
describe('dedupe — sinyal davranışı', () => {
  it('eşzamanlı aynı anahtar istekleri tek üretimde birleştirir', async () => {
    let resolveProducer!: (value: string) => void;
    const producer = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveProducer = resolve;
        }),
    );

    const first = dedupe('test:coalesce', producer);
    const second = dedupe('test:coalesce', producer);
    expect(producer).toHaveBeenCalledTimes(1);

    resolveProducer('sonuç');
    await expect(first).resolves.toBe('sonuç');
    await expect(second).resolves.toBe('sonuç');
  });

  it('siniflerden biri iptal edince yalnızca o çağıran reddeder', async () => {
    let resolveProducer!: (value: string) => void;
    const producer = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveProducer = resolve;
        }),
    );
    const aborting = new AbortController();

    const cancelled = dedupe('test:abort-one', producer, aborting.signal);
    const surviving = dedupe('test:abort-one', producer);
    expect(producer).toHaveBeenCalledTimes(1);

    aborting.abort();
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' });

    resolveProducer('paylaşılan');
    await expect(surviving).resolves.toBe('paylaşılan');
  });

  it('önceden iptal edilmiş sinyalle üretimi hiç başlatmaz/katılmaz', async () => {
    const producer = vi.fn(async () => 'değer');
    const controller = new AbortController();
    controller.abort();

    await expect(dedupe('test:pre-aborted', producer, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(producer).not.toHaveBeenCalled();
  });

  it('üretim reddederse tüm çağıranlar aynı hatayı alır ve anahtar temizlenir', async () => {
    const failure = new Error('ağ hatası');
    const producer = vi.fn(async (): Promise<string> => {
      throw failure;
    });

    await expect(dedupe('test:failure', producer)).rejects.toBe(failure);

    // Anahtar temizlendi: sonraki çağrı üreticiyi yeniden koşar.
    producer.mockResolvedValueOnce('ikinci deneme');
    await expect(dedupe('test:failure', producer)).resolves.toBe('ikinci deneme');
  });
});
