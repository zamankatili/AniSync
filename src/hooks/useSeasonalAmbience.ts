import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import {
  getAmbienceProfile,
  isAmbiencePausedRoute,
  type AmbienceProfile,
} from '../lib/ambience/season';
import {
  advanceAccentClock,
  createAccentClock,
  msUntilAccent,
  resumeAccentClock,
  type AccentClock,
} from '../lib/ambience/schedule';
import { orchestrate, type EffectiveAmbience } from '../lib/ambience/orchestrate';
import {
  playAccent,
  startBed,
  stopAmbientAudio,
  stopBed,
  type BedKind,
  type ExtendedAccent,
} from '../lib/ambience/audio';
import { useAmbienceStore } from '../store/useAmbienceStore';
import { useWeatherStore } from '../store/useWeatherStore';
import { useSoundStore } from '../store/useSoundStore';
import { useMediaQuery } from '../lib/useMediaQuery';

export interface SeasonalAmbienceState {
  profile: AmbienceProfile;
  /**
   * Hava ezmesi uygulanmış etkin ambiyans (09 §9.2.2). Görsel katman
   * parçacık/yoğunluk/ton kararlarını buradan okur; hava yokken takvim
   * varsayılanıyla bire bir aynıdır.
   */
  effective: EffectiveAmbience;
  paused: boolean;
  reducedMotion: boolean;
  /** Parçacık tuvali çizilmeli mi? */
  particlesActive: boolean;
  /** Doğa vurguları çalınabilir mi? (genel ses + kullanıcı etkileşimi) */
  audioActive: boolean;
  /** Her vurguda artar; tuval bunu kısa bir "esinti" darbesine çevirir. */
  gust: number;
}

const prefersReducedMotionQuery = '(prefers-reduced-motion: reduce)';

const readVisibility = (): boolean =>
  typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';

const readUserActivation = (): boolean => {
  if (activationSeen) return true;
  if (typeof navigator === 'undefined') return false;
  const activation = (
    navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } }
  ).userActivation;
  return activation?.hasBeenActive === true;
};

/**
 * İlk kullanıcı işaretini abone olarak izler. `navigator.userActivation`
 * desteklenmese bile (Firefox/Safari) ilk pointer/key olayı sesi açar; böylece
 * ambiyans sesi tarayıcıya göre sessizce kaybolmaz.
 */
let activationSeen = false;

const subscribeUserActivation = (onChange: () => void): (() => void) => {
  if (typeof window === 'undefined') return () => undefined;
  const mark = () => {
    activationSeen = true;
    onChange();
  };
  window.addEventListener('pointerdown', mark, { passive: true });
  window.addEventListener('keydown', mark);
  return () => {
    window.removeEventListener('pointerdown', mark);
    window.removeEventListener('keydown', mark);
  };
};

/**
 * Mevsimsel ambiyansın tek orkestratörü.
 *
 * Sorumluluklar:
 * - Dakikada bir mevsim/faz profilini tazelemek (yerel saat; ağ yok).
 * - Sekme görünür değilken ve duraklatılan rotalarda **her şeyi** durdurmak.
 * - Parçacık ve ses için tek bir vurgu saati işletmek (çift ses olmasın).
 * - Genel ses tercihi kapalıysa hiç ses çalmamak; kullanıcı etkileşimi
 *   olmadan AudioContext açmamak.
 * - Takvim profilini hava anlık görüntüsüyle saf `orchestrate()` üzerinden
 *   birleştirmek; saat atışı, koşula göre genişletilmiş vurguyu
 *   (`rainfront`/`waveswell`) ya da takvim vurgusunu çalar (Bölüm 07/09).
 * - Yatak sesi üç kapıyla başlar: `bedEnabled` tercihi + `audioActive`
 *   (genel ses/etkileşim/görünürlük/rota) + taze hava sahnesi; motor
 *   tarafında seviye/context kapıları fail-closed'dur.
 *
 * `prefers-reduced-motion` yalnızca parçacıkları kapatır; ses bir hareket
 * değildir ve zaten genel ses tercihine bağlıdır.
 *
 * Vurgu saati semantiği (Bölüm 03 E.1 Seçenek B — D3-1): saat gizlenmede
 * atılmaz, `clockRef`'te korunur. Görünürlük dönüşünde `resumeAccentClock`
 * telafisi çalışır: süresi dolmuşsa en çok **bir** vurgu çalınır ve saat
 * ileri sıçratılır; dolmamışsa kalan süreye devam edilir. Öbür kapı
 * geçişleri (vurgu/mod/ses/rota değişimi) eski davranıştaki gibi saati
 * sıfırlayıp tam aralığı başlatır.
 */
export const useSeasonalAmbience = (): SeasonalAmbienceState => {
  const location = useLocation();
  const mode = useAmbienceStore((state) => state.mode);
  const hemisphere = useAmbienceStore((state) => state.hemisphere);
  const weatherEnabled = useAmbienceStore((state) => state.weatherEnabled);
  const coastalContext = useAmbienceStore((state) => state.coastalContext);
  const bedEnabled = useAmbienceStore((state) => state.bedEnabled);
  const soundEnabled = useSoundStore((state) => state.enabled);
  const weatherSnapshot = useWeatherStore((state) => state.snapshot);
  const weatherCityLabel = useWeatherStore((state) => state.cityLabel);

  const reducedMotion = useMediaQuery(prefersReducedMotionQuery);
  const [visible, setVisible] = useState(readVisibility);
  const audioUnlocked = useSyncExternalStore(
    subscribeUserActivation,
    readUserActivation,
    () => false,
  );
  const [now, setNow] = useState(() => new Date());
  const [gust, setGust] = useState(0);

  // Vurgu saati effect dışında korunur (D3-1/B): gizlenmede atılmaz,
  // dönüşte telafi edilir. `pendingVisibilityResume` bayrağı, dönüşün
  // effect'e "telafi çalıştır" demesidir; effect her koşuda tüketir.
  const clockRef = useRef<AccentClock | null>(null);
  const pendingVisibilityResumeRef = useRef(false);

  // Profil dakikada bir tazelenir. Sekmeye geri dönüldüğünde de hemen
  // güncellenir; aksi hâlde saatler sonra eski faz (örn. gece) görünebilirdi.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const interval = window.setInterval(tick, 60_000);

    const onVisible = () => {
      const nowVisible = readVisibility();
      // Gizlenmede eski bayrağı temizle; görünür olunca telafiyi işaretle.
      pendingVisibilityResumeRef.current = nowVisible;
      setVisible(nowVisible);
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Genel ses sonradan açıldıysa kullanıcı etkileşimini bekle. İlk işaretleme
  // veya tuş basımı AudioContext'i açmaya yeter; bu izleme yukarıdaki
  // `useSyncExternalStore` aboneliğinde yapılır.

  const profile = getAmbienceProfile(now, hemisphere);

  // Hava anlık görüntüsü kapalıyken orkestratöre verilmez (fail-closed);
  // açıkken kullanılabilir snapshot (bayatlık orkestratörde çözülür).
  const effective = orchestrate({
    profile,
    weather: weatherEnabled ? weatherSnapshot : null,
    now: now.getTime(),
    mode,
    weatherEnabled,
    coastalContext,
    bedEnabled,
  });

  // Hava tazeleme: 60 sn'lik profil tikinde çağrılır; depo 45 dk TTL'i
  // kendisi korur (taze ise ağa gitmez).
  useEffect(() => {
    if (weatherEnabled && weatherCityLabel) {
      void useWeatherStore.getState().refresh();
    }
  }, [weatherEnabled, weatherCityLabel, now]);

  const paused = isAmbiencePausedRoute(location.pathname);
  const particlesActive = mode === 'full' && !reducedMotion && !paused && visible;
  const audioActive = mode !== 'off' && !paused && visible && soundEnabled && audioUnlocked;

  // Ses saati etkin vurgu adayını kullanır; hava yokken bu profil vurgusudur.
  const accent = effective.audio.accent ?? profile.accent;

  // Genişletilmiş vurgu seçimi (Bölüm 07/09): tek saat korunur — koşul
  // güncellenince anında ses üretilmez, bir sonraki atışta görünür.
  const accentToPlay: ExtendedAccent =
    effective.weatherFreshness === 'fresh' &&
    (effective.weatherCondition === 'rain' || effective.weatherCondition === 'storm')
      ? 'rainfront'
      : effective.weatherFreshness === 'fresh' &&
          coastalContext &&
          (effective.weatherCondition === 'clear' || effective.weatherCondition === 'wind')
        ? 'waveswell'
        : accent;

  useEffect(() => {
    // Bayrak her koşuda tüketilir: görünürlük dönüşünde kurulamayan tüketici
    // varsa bayat telafi işareti sonraki kapı açılışında çalma üretmez.
    const resumedFromHidden = pendingVisibilityResumeRef.current;
    pendingVisibilityResumeRef.current = false;

    // Duraklatılan rota / kapalı mod: saat sıfırlanır (eski davranış).
    if (paused || mode === 'off') {
      clockRef.current = null;
      return;
    }

    // Ne parçacık ne ses tüketecekse zamanlayıcı kurulmaz. Saat **korunur**
    // (özellikle gizli sekmede ileri atılmaz — D3-1/B).
    if (!particlesActive && !audioActive) return;

    const startedAt = Date.now();
    let clock: AccentClock;

    if (resumedFromHidden && clockRef.current) {
      // Görünürlük dönüşü telafisi: süresi dolmuşsa en çok bir vurgu.
      const resumed = resumeAccentClock(clockRef.current, accent, startedAt);
      clock = resumed.clock;
      if (resumed.dueAccent) {
        if (!document.hidden && useSoundStore.getState().enabled) {
          playAccent(accentToPlay);
        }
        setGust((value) => value + 1);
      }
    } else {
      // İlk kurulum ve öbür kapı geçişleri: tam aralık baştan başlar.
      clock = createAccentClock(accent, startedAt);
    }
    clockRef.current = clock;

    let timer = 0;

    const schedule = () => {
      timer = window.setTimeout(() => {
        const firedAt = Date.now();

        // Zamanlayıcı uyandığında koşullar değişmiş olabilir (rota, sekme,
        // ses). Ses için son kontrolü burada yapıyoruz.
        if (!document.hidden && useSoundStore.getState().enabled) {
          playAccent(accentToPlay);
        }
        setGust((value) => value + 1);

        clock = advanceAccentClock(clock, accent, firedAt);
        clockRef.current = clock;
        schedule();
      }, Math.max(5_000, msUntilAccent(clock, Date.now())));
    };

    schedule();

    return () => {
      window.clearTimeout(timer);
      stopAmbientAudio();
    };
  }, [accent, accentToPlay, particlesActive, audioActive, visible, mode, paused]);

  // Yatak sahnesi: yalnız taze hava + bed tercihi + audioActive kapılarıyla
  // başlar; koşullar değişince motor sahneyi yumuşak geçişle değiştirir,
  // kapılar kapanınca idempotent stopBed() ile durur. Karda/siste ve
  // iç kesim açık havada yatak yoktur (Bölüm 07 eşleme tablosu).
  const bedKind: BedKind | null = (() => {
    if (!bedEnabled || !audioActive || effective.weatherFreshness !== 'fresh') return null;
    const condition = effective.weatherCondition;
    if (condition === 'rain' || condition === 'storm') return 'rain';
    if (condition === 'wind') return coastalContext ? 'sea' : 'wind';
    if (condition === 'clear' && coastalContext) return 'sea';
    return null;
  })();
  const bedIntensity = effective.intensityBand === 'weak' ? 1 : effective.intensityBand === 'strong' ? 3 : 2;

  useEffect(() => {
    if (!bedKind) {
      stopBed();
      return;
    }
    startBed(bedKind, { intensity: bedIntensity });
  }, [bedKind, bedIntensity]);

  useEffect(
    () => () => {
      stopBed({ forced: true });
    },
    [],
  );

  return {
    profile,
    effective,
    paused,
    reducedMotion,
    particlesActive,
    audioActive,
    gust,
  };
}
