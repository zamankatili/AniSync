import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import tr from '../i18n/locales/tr';
import en from '../i18n/locales/en';
import ja from '../i18n/locales/ja';
import fr from '../i18n/locales/fr';

/**
 * Ana sayfa sekme şeridi + gönderi başlığı kilidi.
 *
 * 1) Sekmeler görsel olarak "seçili" görünüyordu ama ekran okuyucuya hiçbir şey
 *    söylemiyordu. `role="tablist"` + `role="tab"` + `aria-selected` bunu
 *    düzeltiyor; bu test geri dönüşü engeller.
 * 2) Gönderi başlığı Türkçe sabit metindi (`'Topluluk Gönderisi'`), yani
 *    EN/JA/FR arayüzünde de Türkçe görünüyordu. Artık `t('community_post')`.
 */
const home = readFileSync(resolve(process.cwd(), 'src/pages/Home.tsx'), 'utf8');

describe('Home — sekme erişilebilirliği', () => {
  it('declares a tablist container', () => {
    expect(home).toContain('role="tablist"');
  });

  it('marks every tab with role=tab and aria-selected', () => {
    // Yalnız kendi satırında duran JSX niteliği sayılır (yorum ve
    // querySelector içindeki metinler hariç).
    expect(home.match(/^\s*role="tab"$/gm)?.length).toBe(5);
    expect(home.match(/^\s*aria-selected=\{/gm)?.length).toBe(5);
  });

  it('keeps the feed tab selected by default and exposes activity tab', () => {
    expect(home).toContain("aria-selected={activeTab === 'feed'}");
    expect(home).toContain("home-tab-activity");
    expect(home).toContain("t('home_tab_activity')");
  });

  it('links every tab to the single tabpanel', () => {
    // Her sekme aynı paneli kontrol ediyor; panel de seçili sekmeyi işaret ediyor.
    expect(home.match(/aria-controls="home-tabpanel"/g)?.length).toBe(5);
    expect(home).toContain('role="tabpanel"');
    expect(home).toContain('id="home-tabpanel"');
    expect(home).toContain('aria-labelledby={`home-tab-${activeTab}`}');
  });

  it('uses roving tabIndex so only the selected tab is in the tab order', () => {
    // 5 sekme × birer koşullu tabIndex; hep aynı desen.
    const roving = home.match(/tabIndex=\{activeTab === '\w+' \? 0 : -1\}/g) || [];
    expect(roving.length).toBe(5);
  });

  it('supports Arrow/Home/End keyboard navigation', () => {
    expect(home).toContain('handleTabKeyDown');
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) {
      expect(home).toContain(`'${key}'`);
    }
    expect(home).toContain('onKeyDown={handleTabKeyDown}');
  });

  it('keeps mobile tap targets at 44px on the tab strip', () => {
    // Dilim sekme şeridinden panele kadar uzanır; mobil widget şeridi de
    // 44px hedeflere sahip olduğundan sayaç en az 5 (sekmeler) olmalı.
    const tabStrip = home.slice(home.indexOf('role="tablist"'), home.indexOf('role="tabpanel"'));
    expect(tabStrip.match(/min-h-\[44px\]/g)?.length).toBeGreaterThanOrEqual(5);
  });
});

describe('Home — yerelleştirilmiş gönderi başlığı', () => {
  it('uses the i18n key instead of a hardcoded Turkish title', () => {
    expect(home).toContain("title: t('community_post')");
    expect(home).not.toContain('Topluluk Gönderisi');
  });

  it('has the key in all four languages', () => {
    const bundles = { tr, en, ja, fr } as const;
    for (const [lang, bundle] of Object.entries(bundles)) {
      const value = (bundle as { translation: Record<string, string> }).translation['community_post'];
      expect(value, `missing community_post in ${lang}`).toBeTruthy();
      expect(value).not.toBe('community_post');
    }
  });
});

describe('Home — günün önerisi popup', () => {
  const modal = readFileSync(resolve(process.cwd(), 'src/components/DailyPickModal.tsx'), 'utf8');

  it('opens the dialog from a trigger and renders the modal', () => {
    expect(home).toContain('onClick={() => setIsDailyPickOpen(true)}');
    expect(home).toContain('<DailyPickModal');
    expect(home).toContain('aria-haspopup="dialog"');
  });

  it('does not auto-open the daily pick on first visit', () => {
    // Yalnız manuel tetik düğmesi açabilir; auto-open state'i ve günlük
    // "görüldü" işaretlemesi geri gelmemeli (lüzumsuz modal kaldırıldı).
    expect(home.match(/setIsDailyPickOpen\(true\)/g)?.length).toBe(1);
    expect(home).not.toContain('dailyPickAutoOpened');
    expect(home).not.toContain('anisync_daily_pick_seen_');
  });

  it('closes the dialog and restores focus to the trigger', () => {
    expect(home).toContain('dailyPickTriggerRef.current?.focus()');
  });

  it('is an accessible, dismissible dialog', () => {
    expect(modal).toContain('role="dialog"');
    expect(modal).toContain('aria-modal="true"');
    expect(modal).toContain("e.key === 'Escape'");
    expect(modal).toContain('min-h-[44px]');
  });

  it('localizes the discussion prefix in all four languages', () => {
    const bundles = { tr, en, ja, fr } as const;
    for (const [lang, bundle] of Object.entries(bundles)) {
      const value = (bundle as { translation: Record<string, string> }).translation['daily_pick_discussion_prefix'];
      expect(value, `missing daily_pick_discussion_prefix in ${lang}`).toContain('{{title}}');
    }
    expect(home).not.toContain('hakkında: ');
  });
});
