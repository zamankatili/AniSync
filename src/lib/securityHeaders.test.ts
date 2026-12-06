import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface HeaderRule {
  source: string;
  headers: Array<{ key: string; value: string }>;
}

const vercel = JSON.parse(readFileSync(resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
  headers?: HeaderRule[];
};

const globalRule = (vercel.headers ?? []).find((rule) => rule.source === '/(.*)');
const header = (key: string): string | undefined =>
  globalRule?.headers.find((entry) => entry.key.toLowerCase() === key.toLowerCase())?.value;

/**
 * Güvenlik başlıkları tek yerde (vercel.json) yaşar; bu test onların sessizce
 * silinmesini engeller. `Cross-Origin-Embedder-Policy` bilinçli olarak yok:
 * YouTube iframe'leri (Voice Duel, İkonik Sahneler, Watch Party) COEP ile
 * yüklenmez. `Cross-Origin-Opener-Policy` ise Google popup girişini bozmamak
 * için `same-origin-allow-popups` olmalı.
 */
describe('security headers (vercel.json)', () => {
  it('defines one global header rule for every path', () => {
    expect(globalRule, 'missing "/(.*)" header rule').toBeTruthy();
  });

  it('enforces HSTS for at least six months', () => {
    const hsts = header('Strict-Transport-Security');
    expect(hsts).toBeTruthy();
    const maxAge = Number(/max-age=(\d+)/.exec(hsts!)?.[1] ?? 0);
    expect(maxAge).toBeGreaterThanOrEqual(15_552_000);
  });

  it('blocks MIME sniffing and framing', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff');
    expect(header('X-Frame-Options')).toBe('SAMEORIGIN');
  });

  it('sets a privacy-preserving referrer policy', () => {
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
  });

  it('denies powerful device permissions the app never uses', () => {
    const policy = header('Permissions-Policy') ?? '';
    for (const feature of ['camera', 'microphone', 'payment', 'usb']) {
      expect(policy, `Permissions-Policy must disable ${feature}`).toContain(`${feature}=()`);
    }
    // Geolocation yalnızca kendi kökenimize açık: hava durumu panelindeki
    // açık "Konumumu kullan" düğmesi dışında konum istenmez (Bölüm 09).
    expect(policy).toContain('geolocation=(self)');
  });

  it('keeps Google sign-in popups working (COOP) and YouTube embeds loading (no COEP)', () => {
    expect(header('Cross-Origin-Opener-Policy')).toBe('same-origin-allow-popups');
    expect(header('Cross-Origin-Embedder-Policy')).toBeUndefined();
  });

  it('keeps immutable caching for hashed assets', () => {
    const assets = (vercel.headers ?? []).find((rule) => rule.source === '/assets/(.*)');
    const cache = assets?.headers.find((entry) => entry.key === 'Cache-Control')?.value ?? '';
    expect(cache).toContain('immutable');
    expect(cache).toContain('max-age=31536000');
  });

  /**
   * CSP şu an Report-Only: ihlaller tarayıcı konsoluna raporlanır, hiçbir
   * şey engellenmez. Enforce'a geçiş, raporlar temizlendikten sonra ana
   * ajanın ayrı kararıyla olur; bu kilit politikanın köken listesini ve
   * "henüz enforce edilmiyor" aşamasını sabitler.
   *
   * `'unsafe-inline'` yalnız `style-src`'de var: React `style={{...}}`
   * prop'ları onlarca bileşende inline style üretiyor; nonce/hash bu
   * kalıpla pratik değil. Script tarafında inline/eval'e izin yok.
   * `img-src`'deki şema `https:` bilinçli gevşek: meme görselleri
   * (meme-api/Reddit) ve kullanıcı `memeUrl` alanları keyfi HTTPS
   * kökenlerinden gelir; spesifik partner CDN'leri ayrıca listelidir.
   */
  describe('Content-Security-Policy-Report-Only', () => {
    const csp = (): string => header('Content-Security-Policy-Report-Only') ?? '';
    const directive = (name: string): string[] => {
      const raw = csp()
        .split(';')
        .map((part) => part.trim())
        .find((part) => part === name || part.startsWith(`${name} `));
      return raw ? raw.split(/\s+/).slice(1) : [];
    };

    it('is present report-only and not yet enforcing', () => {
      expect(csp()).toContain("default-src 'self'");
      expect(header('Content-Security-Policy')).toBeUndefined();
    });

    it('locks down embedding, base, forms and objects', () => {
      expect(directive('base-uri')).toEqual(["'self'"]);
      expect(directive('object-src')).toEqual(["'none'"]);
      expect(directive('frame-ancestors')).toEqual(["'self'"]);
      expect(directive('form-action')).toEqual(["'self'"]);
    });

    it('allows only the real script origins, without inline or eval', () => {
      const scripts = directive('script-src');
      expect(scripts).toContain("'self'");
      expect(scripts).toContain('https://www.googletagmanager.com');
      expect(scripts).not.toContain("'unsafe-inline'");
      expect(scripts).not.toContain("'unsafe-eval'");
      expect(scripts).not.toContain('*');
    });

    it('permits inline styles only (React style props), with font CSS origin', () => {
      const styles = directive('style-src');
      expect(styles).toContain("'unsafe-inline'");
      expect(styles).toContain('https://fonts.googleapis.com');
      expect(directive('font-src')).toContain('https://fonts.gstatic.com');
    });

    it('allows YouTube embeds and Firebase/reCAPTCHA auth frames', () => {
      const frames = directive('frame-src');
      expect(frames).toContain('https://www.youtube.com');
      expect(frames).toContain('https://www.youtube-nocookie.com');
      expect(frames).toContain('https://*.firebaseapp.com');
    });

    it('covers Firebase, partner APIs, GA4 and Sentry in connect-src', () => {
      const connect = directive('connect-src');
      expect(connect).toContain('https://*.googleapis.com');
      expect(connect).toContain('wss://*.googleapis.com');
      expect(connect).toContain('https://graphql.anilist.co');
      expect(connect).toContain('https://api.jikan.moe');
      expect(connect).toContain('https://api.open-meteo.com');
      expect(connect).toContain('https://geocoding-api.open-meteo.com');
      expect(connect).toContain('https://*.ingest.sentry.io');
      expect(connect).toContain('https://www.google-analytics.com');
      expect(connect).toContain('https://meme-api.com');
      expect(connect).not.toContain('*');
    });

    it('allows data: images and blob: media from the real stream hosts', () => {
      const images = directive('img-src');
      expect(images).toContain('data:');
      expect(images).toContain('https://s4.anilist.co');
      expect(images).toContain('https://cdn.myanimelist.net');
      const media = directive('media-src');
      expect(media).toContain('blob:');
      expect(media).toContain('https://listen.moe');
      expect(media).toContain('https://audio-ssl.itunes.apple.com');
    });
  });
});
