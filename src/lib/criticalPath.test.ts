import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

/**
 * İlk boyama kritik yolu kilitleri (10 Aralık performans turu).
 *
 * Lighthouse ölçümü iki gizli geciktirici buldu: `/api/geo` yanıtı (1200 ms'ye
 * kadar) ilk render'dan önce bekleniyordu ve Google Fonts CSS'i render-blocking
 * idi (873 ms). Bu testler ikisinin geri gelmesini engeller.
 */
describe('ilk boyama kritik yolu', () => {
  const i18n = read('src/i18n.ts');
  const html = read('index.html');

  it('i18nReady bölge (geo) tespitini beklemez', () => {
    const start = i18n.indexOf('export const i18nReady');
    expect(start).toBeGreaterThanOrEqual(0);
    const end = i18n.indexOf('});', start);
    expect(end).toBeGreaterThan(start);
    expect(i18n.slice(start, end)).not.toContain('applyCountryLanguage');
  });

  it('bölge tespiti ayrı, arka planda çalışan bir promise olarak export edilir', () => {
    expect(i18n).toMatch(
      /export const countryLanguage\s*=\s*i18nReady\.then\(\(\)\s*=>\s*applyCountryLanguage\(\)\)/
    );
    expect(read('src/main.tsx')).toMatch(/void countryLanguage/);
  });

  it('Google Fonts CSS render-blocking değil', () => {
    // <noscript> içindeki yedek stylesheet JS'siz tarayıcı içindir; blocking sayılmaz.
    const withoutNoscript = html.replace(/<noscript>[\s\S]*?<\/noscript>/gi, '');
    const fontLinks = withoutNoscript.match(/<link[^>]*fonts\.googleapis\.com[^>]*>/g) ?? [];
    expect(fontLinks.length).toBeGreaterThan(0);

    const blocking = fontLinks.filter(
      (tag) => /rel="stylesheet"/.test(tag) && !/media="print"/.test(tag)
    );
    expect(blocking, 'Google Fonts stylesheet must load without blocking paint').toEqual([]);
    expect(fontLinks.some((tag) => /rel="preload"/.test(tag))).toBe(true);
    expect(fontLinks.some((tag) => /media="print"/.test(tag))).toBe(true);

    // CSP Report-Only politikası inline event handler'ları ihlal olarak
    // raporluyor (Lighthouse inspector-issues → BP düşüşü). Bu yüzden
    // media="all" geçişi inline onload ile değil, main.tsx'te yapılır.
    expect(fontLinks.some((tag) => /onload=/.test(tag))).toBe(false);
    const main = read('src/main.tsx');
    expect(main).toMatch(/data-fonts-nonblocking/);
    expect(main).toMatch(/link\.media\s*=\s*'all'/);
  });

  it('arka plan animasyonu her karede stil hesabı tetiklemez', () => {
    // Regresyon: `html, body { animation: subtleRgbGlow }` bir CSS değişkenini
    // (--theme-glow) değiştiriyordu; değişken background-image içinde
    // kullanıldığı için tarayıcı tüm sayfa arka planını saniyede 60 kez
    // yeniden hesaplıyordu (trace: kesintisiz 60/s UpdateLayoutTree,
    // Style & Layout 5,4 sn). Animasyon ve keyframes kaldırıldı.
    const css = read('src/index.css');
    expect(css).not.toMatch(/animation:\s*subtleRgbGlow/);
    expect(css).not.toMatch(/@keyframes\s+subtleRgbGlow/);
  });
});
