import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {HelmetProvider} from 'react-helmet-async';
import {I18nextProvider} from 'react-i18next';
import {MotionConfig} from 'motion/react';
import App from './App.tsx';
import {AnimeErrorBoundary} from './components/AnimeErrorBoundary';
import './index.css';
import i18n, { i18nReady, countryLanguage } from './i18n';
import { initNativeShell } from './lib/nativeShell';
import { initErrorReporting } from './lib/errorReporting';

let rendered = false;
const mount = () => {
  if (rendered) return;
  rendered = true;
  createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <HelmetProvider>
        {/* reducedMotion="user": OS genelindeki prefers-reduced-motion tercihi
            motion transform/layout animasyonlarını kapatır (opacity kalır).
            CSS animasyonları index.css'teki reduced-motion bloğuna tâbi;
            bu sarmalayıcı JS katmanını kapatır. Dönüşümle GEOMETRİYE dayanan
            (örn. sheet'in y:'100%' açılışı) desenler tercih açıksa anında
            belirir — kabul edilebilir trade-off, bkz. design/03 raporu. */}
        <MotionConfig reducedMotion="user">
          {/* Tüm uygulamayı saran güvenlik ağı: Layout veya provider çökse bile beyaz ekran yerine hata kartı gösterir. */}
          <AnimeErrorBoundary fallbackTitle={i18n.t('error_boundary_fallback_title')}>
            <App />
          </AnimeErrorBoundary>
        </MotionConfig>
      </HelmetProvider>
    </I18nextProvider>
  </StrictMode>,
);
};
// Locale bundle('lar) inmeden ilk render yapma — ham anahtarlar flaş etmesin.
// Blok olursa yine de render edilir (beyaz ekran yerine kaçış).
i18nReady.then(mount, mount);

// Bölgeye göre dil tespiti ilk boyamayı bloklamaz: arka planda çalışır,
// sonuç farklıysa i18n.changeLanguage ile dil güncellenir.
void countryLanguage;

// Google Fonts CSS'i ilk boyamadan sonra etkinleştir (media="print" → "all").
// Inline `onload` yerine burada yapılıyor: Vercel'deki CSP Report-Only
// politikası inline event handler'ları ihlal olarak raporluyor ve bu,
// Lighthouse "inspector-issues" denetimiyle Best Practices puanını düşürüyor.
const activateNonBlockingFonts = () => {
  const link = document.querySelector<HTMLLinkElement>('link[data-fonts-nonblocking]');
  if (link) link.media = 'all';
};
requestAnimationFrame(() => requestAnimationFrame(activateNonBlockingFonts));

// Native kabuk açılış ayarları (web'de no-op).
void initNativeShell();

// Hata raporlama: DSN yoksa no-op; varsa SDK dinamik yüklenir ve global
// hata dinleyicileri hemen devreye girer.
void initErrorReporting();

// PWA: yalnızca web production build'de service worker kaydet
// (dev'de HMR'ı, native WebView'da ise gereksiz önbelleği bozmamak için).
const isNativeShell = typeof window !== 'undefined' && Boolean((window as any).Capacitor?.isNativePlatform?.());
if ('serviceWorker' in navigator && import.meta.env.PROD && !isNativeShell) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((error) => console.warn('Service worker registration failed:', error));
  });
}

