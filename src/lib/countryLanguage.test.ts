import { describe, expect, it } from 'vitest';
import { languageForCountry } from './countryLanguage';

describe('languageForCountry', () => {
  it('maps primary locales by country', () => {
    expect(languageForCountry('TR')).toBe('tr');
    expect(languageForCountry('AZ')).toBe('tr');
    expect(languageForCountry('JP')).toBe('ja');
    expect(languageForCountry('FR')).toBe('fr');
    expect(languageForCountry('BE')).toBe('fr');
    expect(languageForCountry('LU')).toBe('fr');
  });

  it('defaults valid other countries to English', () => {
    expect(languageForCountry('US')).toBe('en');
    expect(languageForCountry('DE')).toBe('en');
    expect(languageForCountry('KR')).toBe('en');
    expect(languageForCountry('CN')).toBe('en');
  });

  it('uses region for Switzerland and Canada', () => {
    expect(languageForCountry('CH', 'GE')).toBe('fr');
    expect(languageForCountry('CH', 'ZH')).toBe('en');
    expect(languageForCountry('CA', 'QC')).toBe('fr');
    expect(languageForCountry('CA', 'ON')).toBe('en');
    expect(languageForCountry('CA')).toBe('en');
  });

  it('returns null for unknown or invalid input', () => {
    expect(languageForCountry(null)).toBeNull();
    expect(languageForCountry(undefined)).toBeNull();
    expect(languageForCountry('')).toBeNull();
    expect(languageForCountry('XX')).toBeNull();
    expect(languageForCountry('TUR')).toBeNull();
    expect(languageForCountry(34)).toBeNull();
  });

  it('normalizes case and whitespace', () => {
    expect(languageForCountry(' tr ')).toBe('tr');
    expect(languageForCountry('jp')).toBe('ja');
  });
});
