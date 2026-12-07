import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8');

const FLIP_START = '/* LIGHT-THEME-FLIP:START */';
const FLIP_END = '/* LIGHT-THEME-FLIP:END */';
const flipStart = css.indexOf(FLIP_START);
const flipEnd = css.indexOf(FLIP_END);
const flipSection =
  flipStart >= 0 && flipEnd > flipStart ? css.slice(flipStart + FLIP_START.length, flipEnd) : '';

interface CssRule {
  selector: string;
  body: string;
}

/** Yorumları atıp düz (iç içe olmayan) kural listesini çıkarır. */
const parseRules = (text: string): CssRule[] => {
  const uncommented = text.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...uncommented.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim().replace(/\s+/g, ' '),
    body: m[2].trim(),
  }));
};

const flipRules = parseRules(flipSection);

const findRule = (selectorFragment: string): CssRule | undefined =>
  flipRules.find((rule) => rule.selector.includes(selectorFragment));

/**
 * Açık tema utility-flip katmanı (index.css, LIGHT-THEME-FLIP bloğu):
 * "light" seçilince body zemini ve koyu utility'ler açık karşılıklarına
 * döner; koyu temada globalsız sızıntı olmaz, alfa yüzeyler (resim
 * overlay'leri) bilinçli olarak çevrilmez. Bu test kritik eşleşmelerin
 * sessizce silinmesini engeller (docs/design T1 düzeltmesi).
 */
describe('light theme utility-flip (index.css)', () => {
  it('locates the flip section between its markers', () => {
    expect(flipStart, 'FLIP:START marker missing').toBeGreaterThanOrEqual(0);
    expect(flipEnd, 'FLIP:END marker missing').toBeGreaterThan(flipStart);
    expect(flipRules.length).toBeGreaterThan(20);
  });

  it('scopes every flip rule under html[data-time-theme="light"] (no global leak)', () => {
    for (const rule of flipRules) {
      expect(rule.selector, `unscoped rule: ${rule.selector}`).toContain(
        'html[data-time-theme="light"]',
      );
    }
  });

  it('flips the body ground to the light surface with the dot texture', () => {
    const body = findRule('html[data-time-theme="light"] body');
    expect(body, 'missing light body rule').toBeTruthy();
    expect(body!.body).toContain('background-color: #f4f4f5 !important');
    expect(body!.body).toContain('color: #171717 !important');
    expect(body!.body).toContain('radial-gradient(#00000010 1px, transparent 1px) !important');
    expect(body!.body).toContain('color-scheme: light');
  });

  it('keeps color-scheme: light on html in light mode', () => {
    expect(css).toMatch(/html\[data-time-theme="light"\]\s*\{\s*color-scheme:\s*light;/);
  });

  it('flips dark surfaces to light surfaces', () => {
    const expectations: Array<[string, string]> = [
      ['.bg-black', 'background-color: #ffffff !important'],
      ['.bg-neutral-950', 'background-color: #fafafa !important'],
      ['.bg-neutral-900', 'background-color: #f4f4f5 !important'],
      ['.bg-neutral-800', 'background-color: #e7e5e4 !important'],
      ['.bg-neutral-700', 'background-color: #d4d4d8 !important'],
    ];
    for (const [selector, declaration] of expectations) {
      const rule = findRule(selector);
      expect(rule, `missing flip for ${selector}`).toBeTruthy();
      expect(rule!.selector).toContain('html[data-time-theme="light"]');
      expect(rule!.body).toContain(declaration);
    }
  });

  it('flips white and light-neutral text to AA-safe dark values', () => {
    const expectations: Array<[string, string]> = [
      ['.text-white', 'color: #171717 !important'],
      ['.text-neutral-100', 'color: #171717 !important'],
      ['.text-neutral-200', 'color: #27272a !important'],
      ['.text-neutral-300', 'color: #3f3f46 !important'],
      ['.text-neutral-400', 'color: #52525b !important'],
      ['.text-neutral-500', 'color: #666666 !important'],
    ];
    for (const [selector, declaration] of expectations) {
      const rule = flipRules.find((r) =>
        r.selector.split(',').some((part) => part.trim().endsWith(selector)),
      );
      expect(rule, `missing flip for ${selector}`).toBeTruthy();
      expect(rule!.body).toContain(declaration);
    }
  });

  it('flips white borders to dark borders, alpha-matched', () => {
    const plainRule = flipRules.find((r) => r.selector.endsWith('.border-white'));
    expect(plainRule, 'missing .border-white flip').toBeTruthy();
    expect(plainRule!.body).toContain('border-color: #171717 !important');

    const alphas: Array<[string, string]> = [
      ['.border-white\\/10', 'rgba(23, 23, 23, 0.1)'],
      ['.border-white\\/20', 'rgba(23, 23, 23, 0.2)'],
      ['.border-white\\/30', 'rgba(23, 23, 23, 0.3)'],
      ['.border-white\\/50', 'rgba(23, 23, 23, 0.5)'],
      ['.border-white\\/80', 'rgba(23, 23, 23, 0.8)'],
    ];
    for (const [selector, value] of alphas) {
      const rule = findRule(selector);
      expect(rule, `missing flip for ${selector}`).toBeTruthy();
      expect(rule!.body).toContain(`border-color: ${value} !important`);
    }

    expect(findRule('.border-neutral-800')!.body).toContain('border-color: #d4d4d8 !important');
    expect(findRule('.border-neutral-700')!.body).toContain('border-color: #a1a1aa !important');
  });

  it('turns white neo shadows dark, leaves the accent neo shadow untouched', () => {
    expect(findRule('.neo-shadow-white')!.body).toContain(
      'box-shadow: 4px 4px 0px 0px #171717 !important',
    );
    expect(findRule('.neo-shadow-2-white')!.body).toContain(
      'box-shadow: 2px 2px 0px 0px #171717 !important',
    );
    expect(findRule('.neo-surface-dark')!.body).toContain('background-color: #ffffff !important');
    expect(findRule('.neo-surface-dark')!.body).toContain('border-color: #171717 !important');

    // Taban .neo-shadow kuralı (accent'li) aynen durur; flip yalnızca
    // .neo-shadow-white'ı etkiler. Regex: tam CSS ayrıştırması @layer/@media
    // iç içeliğinde gürültülü önekler üretebilir, burada metin deseni yeter.
    expect(css).toMatch(/\.neo-shadow\s*\{[^}]*var\(--theme-accent/);
  });

  it('re-pairs hover:bg-white with a dark ground and white text', () => {
    const rule = findRule('.hover\\:bg-white:hover');
    expect(rule, 'missing hover:bg-white flip').toBeTruthy();
    expect(rule!.body).toContain('background-color: #171717 !important');
    expect(rule!.body).toContain('color: #ffffff !important');
  });

  it('flips hover neutral grounds and hover text/border utilities', () => {
    expect(findRule('.hover\\:bg-neutral-800:hover')!.body).toContain(
      'background-color: #e7e5e4 !important',
    );
    expect(findRule('.hover\\:text-white:hover')!.body).toContain('color: #171717 !important');
    expect(findRule('.hover\\:border-white:hover')!.body).toContain(
      'border-color: #171717 !important',
    );
    // hover:bg-black stays a dark hover ground, but text is forced white so
    // the flipped base text color cannot sit dark-on-dark.
    expect(findRule('.hover\\:bg-black:hover')!.body).toContain('color: #ffffff !important');
  });

  it('deliberately does NOT flip alpha surfaces (image overlays stay dark)', () => {
    expect(flipSection).not.toContain('bg-black\\/');
    expect(flipSection).not.toContain('bg-neutral-900\\/');
    expect(flipSection).not.toContain('bg-white\\/');
  });

  it('keeps the dark default body rule intact (zero effect on dark themes)', () => {
    expect(css).toMatch(/html, body \{[^}]*background-color: #050505/);
    expect(css).toMatch(/html, body \{[^}]*color: #fff/);
    expect(css).toMatch(/html, body \{[^}]*color-scheme: dark/);
  });

  it('has no unscoped .bg-black / .text-white flip outside the light attribute', () => {
    for (const rule of parseRules(css)) {
      if (/(^|[\s,.])\.(bg-black|text-white)(\s|[,{]|$)/.test(rule.selector)) {
        expect(rule.selector, `global leak: ${rule.selector}`).toContain(
          'html[data-time-theme="light"]',
        );
      }
    }
  });
});
