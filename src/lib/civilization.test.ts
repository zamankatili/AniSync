import { describe, expect, it } from 'vitest';
import {
  CIV_BY_ARCHETYPE,
  civilizationById,
  deriveCivilization,
  type CivilizationArchetype,
} from './civilization';

/**
 * Expeditions DNA kartındaki `CIV_BY_ARCHETYPE` ile bire bir aynı
 * ikon/renkler (sayfa kopyası lib'e taşınana dek bu testler eşitliği kilitler).
 */
const EXPEDITIONS_CIV_BY_ARCHETYPE: Record<string, { icon: string; color: string }> = {
  strategist: { icon: '🧠', color: '#3b82f6' },
  grit: { icon: '🔥', color: '#f97316' },
  antihero: { icon: '⚔️', color: '#8b5cf6' },
  sage: { icon: '🌌', color: '#14b8a6' },
};

describe('civilization — arketip → uygarlık eşlemesi', () => {
  const cases: Array<{
    archetype: CivilizationArchetype;
    civId: string;
    titleKey: string;
  }> = [
    { archetype: 'strategist', civId: 'library', titleKey: 'exp_civ_strategist_title' },
    { archetype: 'grit', civId: 'ember', titleKey: 'exp_civ_grit_title' },
    { archetype: 'antihero', civId: 'shadow', titleKey: 'exp_civ_antihero_title' },
    { archetype: 'sage', civId: 'star', titleKey: 'exp_civ_sage_title' },
  ];

  it.each(cases)('$archetype → $civId (ikon/renk Expeditions ile aynı)', ({ archetype, civId, titleKey }) => {
    const identity = deriveCivilization({ archetype });
    expect(identity).toMatchObject({
      civId,
      archetype,
      titleKey,
      icon: EXPEDITIONS_CIV_BY_ARCHETYPE[archetype].icon,
      color: EXPEDITIONS_CIV_BY_ARCHETYPE[archetype].color,
      dominantBranchKey: null,
      pacing: null,
    });
    expect(CIV_BY_ARCHETYPE[archetype]).toMatchObject({
      civId,
      titleKey,
      icon: EXPEDITIONS_CIV_BY_ARCHETYPE[archetype].icon,
      color: EXPEDITIONS_CIV_BY_ARCHETYPE[archetype].color,
    });
  });

  it('civId’ler kural desenine uyar: ^[a-z0-9-]+$ ve ≤40 karakter', () => {
    for (const { civId } of Object.values(CIV_BY_ARCHETYPE)) {
      expect(civId).toMatch(/^[a-z0-9-]+$/);
      expect(civId.length).toBeLessThanOrEqual(40);
    }
  });
});

describe('civilization — arketip belirleyicidir, baskın kol güçlendirir', () => {
  it('aynı arketipte baskın kol/tempo değişse de civId, unvan, ikon, renk değişmez', () => {
    const base = deriveCivilization({ archetype: 'strategist' });
    const withBranch = deriveCivilization({
      archetype: 'strategist',
      dominantBranchKey: 'genre:action:2',
      pacing: 'deep',
    });
    const withOtherBranch = deriveCivilization({
      archetype: 'strategist',
      dominantBranchKey: 'era:1990s:1',
      pacing: 'fast',
    });
    expect(withBranch).toMatchObject({
      civId: base?.civId,
      titleKey: base?.titleKey,
      icon: base?.icon,
      color: base?.color,
      dominantBranchKey: 'genre:action:2',
      pacing: 'deep',
    });
    expect(withOtherBranch).toMatchObject({
      civId: base?.civId,
      titleKey: base?.titleKey,
      icon: base?.icon,
      color: base?.color,
      dominantBranchKey: 'era:1990s:1',
      pacing: 'fast',
    });
  });

  it('baskın kol kırpılır; boş/uzun/metinsiz kol kimliği bozmaz, null olur', () => {
    expect(
      deriveCivilization({ archetype: 'grit', dominantBranchKey: ' action ' })?.dominantBranchKey,
    ).toBe('action');
    expect(
      deriveCivilization({ archetype: 'grit', dominantBranchKey: '   ' })?.dominantBranchKey,
    ).toBeNull();
    expect(
      deriveCivilization({ archetype: 'grit', dominantBranchKey: 'x'.repeat(65) })?.dominantBranchKey,
    ).toBeNull();
    expect(
      deriveCivilization({ archetype: 'grit', dominantBranchKey: 42 })?.dominantBranchKey,
    ).toBeNull();
  });

  it('tempo yalnız fast/deep/chill kabul edilir; gerisi null (kimlik yine de türetilir)', () => {
    expect(deriveCivilization({ archetype: 'sage', pacing: 'chill' })?.pacing).toBe('chill');
    expect(deriveCivilization({ archetype: 'sage', pacing: ' FAST ' })?.pacing).toBe('fast');
    expect(deriveCivilization({ archetype: 'sage', pacing: 'yavaş' })?.pacing).toBeNull();
    expect(deriveCivilization({ archetype: 'sage', pacing: 3 })?.pacing).toBeNull();
  });
});

describe('civilization — kanıt yoksa kimlik de yok (uydurma yok)', () => {
  it('eksik/bozuk arketipte null; baskın kol ve tempo tek başına kimlik üretmez', () => {
    expect(deriveCivilization({})).toBeNull();
    expect(deriveCivilization({ archetype: '' })).toBeNull();
    expect(deriveCivilization({ archetype: '   ' })).toBeNull();
    expect(deriveCivilization({ archetype: 'warrior' })).toBeNull();
    expect(deriveCivilization({ archetype: 42 })).toBeNull();
    expect(deriveCivilization({ archetype: null, dominantBranchKey: 'action', pacing: 'fast' })).toBeNull();
    expect(deriveCivilization({ dominantBranchKey: 'action' })).toBeNull();
    expect(deriveCivilization(null)).toBeNull();
    expect(deriveCivilization(undefined)).toBeNull();
  });

  it('arketip kırpılır ve küçük harfe iner (kayıt biçimi toleransı)', () => {
    expect(deriveCivilization({ archetype: ' Strategist ' })?.civId).toBe('library');
    expect(deriveCivilization({ archetype: 'SAGE' })?.civId).toBe('star');
  });
});

describe('civilizationById — ayna değeri → özet', () => {
  it('dört civId de özetine döner; civId arketip adı değildir', () => {
    expect(civilizationById('library')).toMatchObject({
      civId: 'library',
      archetype: 'strategist',
      icon: '🧠',
      color: '#3b82f6',
    });
    expect(civilizationById('ember')?.archetype).toBe('grit');
    expect(civilizationById('shadow')?.archetype).toBe('antihero');
    expect(civilizationById('star')?.archetype).toBe('sage');
    expect(civilizationById('strategist')).toBeNull();
  });

  it('bilinmeyen/bozuk değerde null (okuyucu rozet göstermez)', () => {
    expect(civilizationById('')).toBeNull();
    expect(civilizationById('  ')).toBeNull();
    expect(civilizationById('library ')).not.toBeNull();
    expect(civilizationById('LIBRARY')).not.toBeNull();
    expect(civilizationById('bilinmeyen-uygarlik')).toBeNull();
    expect(civilizationById('x'.repeat(41))).toBeNull();
    expect(civilizationById(42)).toBeNull();
    expect(civilizationById(null)).toBeNull();
    expect(civilizationById(undefined)).toBeNull();
    expect(civilizationById(['library'])).toBeNull();
  });

  it('deriveCivilization çıktısı civilizationById ile tur atar', () => {
    for (const archetype of ['strategist', 'grit', 'antihero', 'sage'] as const) {
      const identity = deriveCivilization({ archetype });
      expect(identity).not.toBeNull();
      expect(civilizationById(identity?.civId)).toMatchObject({
        civId: identity?.civId,
        archetype,
        titleKey: identity?.titleKey,
        icon: identity?.icon,
        color: identity?.color,
      });
    }
  });
});
