import { create } from 'zustand';

/**
 * Mevsimsel ambiyans tercihi.
 *
 * Üç mod var:
 * - `off`   : hiçbir katman yok.
 * - `calm`  : yalnızca sabit mevsim tonu (hareket yok, CPU ~0). **Varsayılan.**
 * - `full`  : sabit ton + yavaş parçacıklar.
 *
 * Neden varsayılan `calm`? İlk ziyaretçiye ne ses ne de hareket dayatmak
 * istemiyoruz. `calm` tek bir sabit degrade katmanıdır; pil ve dikkat maliyeti
 * yoktur ama mevsim hissi görünür kalır. `full` açık bir tercih gerektirir.
 *
 * Ses bu depoda tutulmaz: tüm uygulama tek bir genel ses tercihine
 * (`useSoundStore`) uyar. Böylece "ambiyansı kapatmadan sesi kapat" gibi ikinci
 * bir anahtar doğmaz ve geri bildirim çanı, hatırlatıcı, Life Sim ve ambiyans
 * aynı sözleşmeyi paylaşır.
 *
 * Yarımküre de kullanıcı tercihidir; konum izni **istenmez**.
 *
 * Hava durumu teması (Bölüm 09 §9.4): kalıcı zarf v2'dir —
 * `{"v":2,"mode":...,"hemisphere":...,"weatherEnabled":false,
 * "coastalContext":false,"bedEnabled":false}`. Üç hava alanı da varsayılan
 * **kapalı** (fail-closed) başlar; konum/koordinat bu zarfta **yer almaz**
 * (o ayrı `anisync_weather` anahtarının konusudur). Eski v1 kayıt (sürüm
 * alanı yok) alan bazlı taşınır: sağlam alan korunur, bozuk alan
 * varsayılanına döner. Bilinmeyen sürüm (`v > 2` veya bozuk `v`) tümüyle
 * varsayılanlara düşer — geleceğin alanları bugünün sürümünde yorumlanmaz.
 */

const STORAGE_KEY = 'anisync_ambience';

/** Kalıcı zarf sürümü. v1 = sürüm alanı olmayan eski `{mode, hemisphere}`. */
export const AMBIENCE_PREFERENCE_VERSION = 2;

export const AMBIENCE_MODES = ['off', 'calm', 'full'] as const;
export type AmbienceMode = (typeof AMBIENCE_MODES)[number];

export const AMBIENCE_HEMISPHERES = ['north', 'south'] as const;
export type AmbienceHemisphere = (typeof AMBIENCE_HEMISPHERES)[number];

export interface AmbiencePreference {
  mode: AmbienceMode;
  hemisphere: AmbienceHemisphere;
  /** Hava durumu etkisi (manuel şehir + tahmin). Varsayılan kapalı. */
  weatherEnabled: boolean;
  /** Kullanıcı bildirimli deniz-kenarı bağlamı. Varsayılan kapalı. */
  coastalContext: boolean;
  /** Yatak sesi opt-in'i (ayrı kapı). Varsayılan kapalı. */
  bedEnabled: boolean;
}

/** Kalıcı zarf biçimi (v2). Yazma sırası sözleşmeyi görünür kılar. */
export interface StoredAmbienceEnvelope extends AmbiencePreference {
  v: typeof AMBIENCE_PREFERENCE_VERSION;
}

export const DEFAULT_AMBIENCE: AmbiencePreference = {
  mode: 'calm',
  hemisphere: 'north',
  weatherEnabled: false,
  coastalContext: false,
  bedEnabled: false,
};

const isMode = (value: unknown): value is AmbienceMode =>
  typeof value === 'string' && (AMBIENCE_MODES as readonly string[]).includes(value);

const isHemisphere = (value: unknown): value is AmbienceHemisphere =>
  typeof value === 'string' && (AMBIENCE_HEMISPHERES as readonly string[]).includes(value);

/** Alan bazlı fail-closed: yalnızca birebir `true` açık sayılır. */
const resolveBooleanField = (value: unknown): boolean => value === true;

/**
 * localStorage'daki ham tercihi güvenli bir duruma çevirir.
 *
 * Saf fonksiyon. Bozuk JSON, bilinmeyen mod veya eksik alan → `calm`/`north`
 * ve kapalı hava alanları. Bilinmeyen bir değeri asla `full`'a yükseltmeyiz:
 * fail-closed, hareketin kapalı kalması yönündedir. Alanlar birbirinden
 * bağımsız çözülür: biri bozuksa yalnızca o alan varsayılana döner.
 *
 * Sürüm kuralı (09 §9.4.1): `v` yoksa kayıt v1 sayılır ve taşınır;
 * `v: 2` alan bazlı çözülür; `v > 2` veya bozuk `v` (sayı değil, kesirli,
 * <1) tümüyle varsayılanlara düşer.
 */
export const resolveStoredAmbience = (raw: string | null): AmbiencePreference => {
  if (!raw) return { ...DEFAULT_AMBIENCE };

  try {
    const parsed = JSON.parse(raw) as {
      v?: unknown;
      mode?: unknown;
      hemisphere?: unknown;
      weatherEnabled?: unknown;
      coastalContext?: unknown;
      bedEnabled?: unknown;
    } | null;

    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_AMBIENCE };

    // Sürüm: yoksa v1 taşıması; 2 ise v2; ötekisi bilinmeyen/bozuk → tam düşüş.
    const version = parsed.v;
    const knownVersion =
      version === undefined ||
      (typeof version === 'number' &&
        Number.isInteger(version) &&
        version >= 1 &&
        version <= AMBIENCE_PREFERENCE_VERSION);
    if (!knownVersion) return { ...DEFAULT_AMBIENCE };

    return {
      mode: isMode(parsed.mode) ? parsed.mode : DEFAULT_AMBIENCE.mode,
      hemisphere: isHemisphere(parsed.hemisphere)
        ? parsed.hemisphere
        : DEFAULT_AMBIENCE.hemisphere,
      weatherEnabled: resolveBooleanField(parsed.weatherEnabled),
      coastalContext: resolveBooleanField(parsed.coastalContext),
      bedEnabled: resolveBooleanField(parsed.bedEnabled),
    };
  } catch {
    return { ...DEFAULT_AMBIENCE };
  }
};

/** Tercihi v2 zarfına çevirir (kalıcı yazımın tek biçimi). */
export const toStoredAmbienceEnvelope = (
  preference: AmbiencePreference,
): StoredAmbienceEnvelope => ({
  v: AMBIENCE_PREFERENCE_VERSION,
  mode: preference.mode,
  hemisphere: preference.hemisphere,
  weatherEnabled: preference.weatherEnabled,
  coastalContext: preference.coastalContext,
  bedEnabled: preference.bedEnabled,
});

interface AmbienceState extends AmbiencePreference {
  setMode: (mode: AmbienceMode) => void;
  setHemisphere: (hemisphere: AmbienceHemisphere) => void;
  setWeatherEnabled: (weatherEnabled: boolean) => void;
  setCoastalContext: (coastalContext: boolean) => void;
  setBedEnabled: (bedEnabled: boolean) => void;
}

const loadInitial = (): AmbiencePreference => {
  if (typeof window === 'undefined') return { ...DEFAULT_AMBIENCE };
  try {
    return resolveStoredAmbience(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // Gizli mod / depolama kapalı: varsayılan sakin mod.
    return { ...DEFAULT_AMBIENCE };
  }
};

const persist = (preference: AmbiencePreference): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStoredAmbienceEnvelope(preference)));
  } catch {
    // Tercih kalıcı olmaz; oturum boyunca geçerli kalır.
  }
};

/** Mevcut durumdan tam tercih zarfını kurar (setter'lar alan düşürmez). */
const currentPreference = (get: () => AmbienceState): AmbiencePreference => {
  const state = get();
  return {
    mode: state.mode,
    hemisphere: state.hemisphere,
    weatherEnabled: state.weatherEnabled,
    coastalContext: state.coastalContext,
    bedEnabled: state.bedEnabled,
  };
};

const initial = loadInitial();

export const useAmbienceStore = create<AmbienceState>((set, get) => ({
  mode: initial.mode,
  hemisphere: initial.hemisphere,
  weatherEnabled: initial.weatherEnabled,
  coastalContext: initial.coastalContext,
  bedEnabled: initial.bedEnabled,
  setMode: (mode) => {
    if (!isMode(mode)) return;
    persist({ ...currentPreference(get), mode });
    set({ mode });
  },
  setHemisphere: (hemisphere) => {
    if (!isHemisphere(hemisphere)) return;
    persist({ ...currentPreference(get), hemisphere });
    set({ hemisphere });
  },
  setWeatherEnabled: (weatherEnabled) => {
    if (typeof weatherEnabled !== 'boolean') return;
    persist({ ...currentPreference(get), weatherEnabled });
    set({ weatherEnabled });
  },
  setCoastalContext: (coastalContext) => {
    if (typeof coastalContext !== 'boolean') return;
    persist({ ...currentPreference(get), coastalContext });
    set({ coastalContext });
  },
  setBedEnabled: (bedEnabled) => {
    if (typeof bedEnabled !== 'boolean') return;
    persist({ ...currentPreference(get), bedEnabled });
    set({ bedEnabled });
  },
}));
