// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  AMBIENCE_PREFERENCE_VERSION,
  DEFAULT_AMBIENCE,
  resolveStoredAmbience,
  toStoredAmbienceEnvelope,
  useAmbienceStore,
} from './useAmbienceStore';

/**
 * Tercih çözümleyici kilidi (v2 zarfı, 09 §9.4.1).
 *
 * Kural: bilinmeyen/bozuk bir kayıt asla `full` (hareketli) moda veya açık
 * hava alanına yükselmez. Varsayılan `calm` + kuzey + üç hava alanı kapalı.
 * Alanlar bağımsız çözülür; v1 kayıt taşınır, bilinmeyen sürüm tam düşer.
 */

const STORAGE_KEY = 'anisync_ambience';

describe('resolveStoredAmbience — v1 taşıma ve fail-closed varsayılanlar', () => {
  it('defaults to calm north with weather fields closed on a first visit', () => {
    expect(resolveStoredAmbience(null)).toEqual(DEFAULT_AMBIENCE);
    expect(DEFAULT_AMBIENCE).toEqual({
      mode: 'calm',
      hemisphere: 'north',
      weatherEnabled: false,
      coastalContext: false,
      bedEnabled: false,
    });
  });

  it('defaults for an empty string and broken JSON', () => {
    expect(resolveStoredAmbience('')).toEqual(DEFAULT_AMBIENCE);
    expect(resolveStoredAmbience('{not json')).toEqual(DEFAULT_AMBIENCE);
    expect(resolveStoredAmbience('null')).toEqual(DEFAULT_AMBIENCE);
    expect(resolveStoredAmbience('[1,2]')).toEqual(DEFAULT_AMBIENCE);
    expect(resolveStoredAmbience('"calm"')).toEqual(DEFAULT_AMBIENCE);
  });

  it('carries a v1 record (no version field) and closes new fields', () => {
    expect(resolveStoredAmbience('{"mode":"full","hemisphere":"south"}')).toEqual({
      mode: 'full',
      hemisphere: 'south',
      weatherEnabled: false,
      coastalContext: false,
      bedEnabled: false,
    });
  });

  it('honours an explicit off selection from v1', () => {
    expect(resolveStoredAmbience('{"mode":"off","hemisphere":"north"}')).toEqual({
      mode: 'off',
      hemisphere: 'north',
      weatherEnabled: false,
      coastalContext: false,
      bedEnabled: false,
    });
  });

  it('never upgrades an unknown mode to full', () => {
    expect(resolveStoredAmbience('{"mode":"party","hemisphere":"north"}').mode).toBe('calm');
    expect(resolveStoredAmbience('{"mode":true}').mode).toBe('calm');
  });

  it('falls back to the northern hemisphere for unknown values', () => {
    expect(resolveStoredAmbience('{"mode":"calm","hemisphere":"mars"}').hemisphere).toBe('north');
    expect(resolveStoredAmbience('{"mode":"calm","hemisphere":42}').hemisphere).toBe('north');
  });

  it('resolves fields independently: broken weather keeps a valid mode', () => {
    expect(
      resolveStoredAmbience(
        '{"v":2,"mode":"full","hemisphere":"south","weatherEnabled":"yes","coastalContext":true,"bedEnabled":false}',
      ),
    ).toEqual({
      mode: 'full',
      hemisphere: 'south',
      weatherEnabled: false,
      coastalContext: true,
      bedEnabled: false,
    });
  });

  it('only exact true opens a boolean field', () => {
    expect(
      resolveStoredAmbience(
        '{"v":2,"mode":"calm","hemisphere":"north","weatherEnabled":"true","coastalContext":1,"bedEnabled":true}',
      ),
    ).toEqual({
      mode: 'calm',
      hemisphere: 'north',
      weatherEnabled: false,
      coastalContext: false,
      bedEnabled: true,
    });
  });
});

describe('resolveStoredAmbience — sürüm zarfı (v2)', () => {
  it('honours a complete v2 record', () => {
    expect(
      resolveStoredAmbience(
        '{"v":2,"mode":"full","hemisphere":"south","weatherEnabled":true,"coastalContext":true,"bedEnabled":true}',
      ),
    ).toEqual({
      mode: 'full',
      hemisphere: 'south',
      weatherEnabled: true,
      coastalContext: true,
      bedEnabled: true,
    });
  });

  it('unknown future version (v:99) falls back entirely, never interprets fields', () => {
    expect(
      resolveStoredAmbience(
        '{"v":99,"mode":"full","hemisphere":"south","weatherEnabled":true,"coastalContext":true,"bedEnabled":true}',
      ),
    ).toEqual(DEFAULT_AMBIENCE);
  });

  it('corrupt version falls back entirely', () => {
    expect(resolveStoredAmbience('{"v":"2","mode":"full","hemisphere":"south"}')).toEqual(
      DEFAULT_AMBIENCE,
    );
    expect(resolveStoredAmbience('{"v":2.5,"mode":"full","hemisphere":"south"}')).toEqual(
      DEFAULT_AMBIENCE,
    );
    expect(resolveStoredAmbience('{"v":0,"mode":"full","hemisphere":"south"}')).toEqual(
      DEFAULT_AMBIENCE,
    );
    expect(resolveStoredAmbience('{"v":null,"mode":"full","hemisphere":"south"}')).toEqual(
      DEFAULT_AMBIENCE,
    );
  });

  it('v1 record with valid boolean fields carries them field-wise', () => {
    expect(
      resolveStoredAmbience(
        '{"mode":"calm","hemisphere":"north","weatherEnabled":true,"coastalContext":false,"bedEnabled":false}',
      ),
    ).toEqual({
      mode: 'calm',
      hemisphere: 'north',
      weatherEnabled: true,
      coastalContext: false,
      bedEnabled: false,
    });
  });

  it('envelope round-trips through the serializer', () => {
    const preference = {
      mode: 'full' as const,
      hemisphere: 'south' as const,
      weatherEnabled: true,
      coastalContext: false,
      bedEnabled: true,
    };
    const envelope = toStoredAmbienceEnvelope(preference);
    expect(envelope.v).toBe(AMBIENCE_PREFERENCE_VERSION);
    expect(AMBIENCE_PREFERENCE_VERSION).toBe(2);
    expect(resolveStoredAmbience(JSON.stringify(envelope))).toEqual(preference);
  });
});

describe('useAmbienceStore setters — v2 kalıcılığı', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useAmbienceStore.setState({ ...DEFAULT_AMBIENCE });
  });

  it('setWeatherEnabled persists the v2 envelope and survives a mode change', () => {
    const store = useAmbienceStore.getState();
    store.setWeatherEnabled(true);
    store.setMode('full');

    expect(useAmbienceStore.getState().weatherEnabled).toBe(true);
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    expect(stored).toEqual({
      v: 2,
      mode: 'full',
      hemisphere: 'north',
      weatherEnabled: true,
      coastalContext: false,
      bedEnabled: false,
    });
    expect(resolveStoredAmbience(window.localStorage.getItem(STORAGE_KEY))).toEqual({
      mode: 'full',
      hemisphere: 'north',
      weatherEnabled: true,
      coastalContext: false,
      bedEnabled: false,
    });
  });

  it('setCoastalContext / setBedEnabled follow the same pattern', () => {
    const store = useAmbienceStore.getState();
    store.setCoastalContext(true);
    store.setBedEnabled(true);

    const state = useAmbienceStore.getState();
    expect(state.coastalContext).toBe(true);
    expect(state.bedEnabled).toBe(true);

    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<
      string,
      unknown
    >;
    expect(stored.v).toBe(2);
    expect(stored.coastalContext).toBe(true);
    expect(stored.bedEnabled).toBe(true);
    expect(stored.mode).toBe('calm');
  });

  it('invalid runtime values are silent no-ops (state and storage unchanged)', () => {
    const store = useAmbienceStore.getState();
    store.setWeatherEnabled(true);
    const persistedBefore = window.localStorage.getItem(STORAGE_KEY);

    store.setWeatherEnabled('yes' as unknown as boolean);
    store.setCoastalContext(1 as unknown as boolean);
    store.setBedEnabled(null as unknown as boolean);
    store.setMode('party' as never);

    const state = useAmbienceStore.getState();
    expect(state.weatherEnabled).toBe(true);
    expect(state.coastalContext).toBe(false);
    expect(state.bedEnabled).toBe(false);
    expect(state.mode).toBe('calm');
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(persistedBefore);
  });
});
