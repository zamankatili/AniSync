import { describe, expect, it } from 'vitest';
import {
  formatCountryName,
  normalizeCountryCode,
  normalizeRegionCode,
  parseGeoHeaders,
  summarizeVisitCountries,
} from './visitGeo';

describe('visitGeo', () => {
  it('normalizes country codes and rejects unknowns', () => {
    expect(normalizeCountryCode('tr')).toBe('TR');
    expect(normalizeCountryCode(' US ')).toBe('US');
    expect(normalizeCountryCode('XX')).toBeNull();
    expect(normalizeCountryCode('TUR')).toBeNull();
    expect(normalizeCountryCode('T1')).toBeNull();
    expect(normalizeCountryCode(34)).toBeNull();
    expect(normalizeCountryCode(undefined)).toBeNull();
  });

  it('normalizes region codes within bounds', () => {
    expect(normalizeRegionCode('34')).toBe('34');
    expect(normalizeRegionCode('us-ca')).toBe('US-CA');
    expect(normalizeRegionCode('çok uzun bir bölge adı')).toBeNull();
    expect(normalizeRegionCode('')).toBeNull();
  });

  it('parses Vercel geo headers; region requires a country', () => {
    expect(
      parseGeoHeaders({
        'x-vercel-ip-country': 'tr',
        'x-vercel-ip-country-region': '34',
      }),
    ).toEqual({ country: 'TR', region: '34' });

    expect(parseGeoHeaders({ 'x-vercel-ip-country-region': '34' })).toEqual({
      country: null,
      region: null,
    });

    expect(parseGeoHeaders({ 'x-vercel-ip-country': ['DE', 'TR'] })).toEqual({
      country: 'DE',
      region: null,
    });

    expect(parseGeoHeaders(undefined)).toEqual({ country: null, region: null });
    expect(parseGeoHeaders({})).toEqual({ country: null, region: null });
  });

  it('summarizes countries with unknowns last', () => {
    const summary = summarizeVisitCountries([
      { country: 'TR' },
      { country: 'tr' },
      { country: 'DE' },
      { country: undefined },
      {},
      { country: 'XX' },
      { country: 'DE' },
      { country: 'DE' },
    ]);
    expect(summary).toEqual([
      { code: 'DE', count: 3 },
      { code: 'TR', count: 2 },
      { code: null, count: 3 },
    ]);
  });

  it('formats country names with Intl and falls back to the code', () => {
    expect(formatCountryName('TR', 'tr')).toBe('Türkiye');
    expect(formatCountryName('JP', 'en')).toBe('Japan');
    expect(formatCountryName('ZZ', 'en')).toBe('ZZ');
    expect(formatCountryName(null, 'en')).toBe('');
  });
});
