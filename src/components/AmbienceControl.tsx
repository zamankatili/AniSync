import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Bird,
  Check,
  ChevronDown,
  Clock,
  CloudSun,
  Flower2,
  Leaf,
  LocateFixed,
  MapPin,
  Moon,
  Search,
  Snowflake,
  Sun,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useAppTranslation } from '../hooks/useAppTranslation';
import { useAmbienceStore, type AmbienceMode } from '../store/useAmbienceStore';
import { useWeatherStore } from '../store/useWeatherStore';
import { useSoundStore } from '../store/useSoundStore';
import {
  getAmbienceProfile,
  isAmbiencePausedRoute,
  phaseLabelKey,
  seasonLabelKey,
  type AmbienceProfile,
  type AmbientAccent,
  type Season,
} from '../lib/ambience/season';
import { orchestrate } from '../lib/ambience/orchestrate';
import { accentCadenceMinutes } from '../lib/ambience/schedule';
import { useMediaQuery } from '../lib/useMediaQuery';
import { getSoundContext, playUiTap } from '../lib/gentleAudio';
import { stopAmbientAudio } from '../lib/ambience/audio';
import {
  roundCoordinate,
  searchCities,
  weatherFreshnessOf,
  WEATHER_PROVIDER,
  type WeatherFreshness,
  type WeatherPlaceCandidate,
  type WeatherSnapshot,
} from '../lib/weather';

/**
 * Mevsimsel ambiyans kontrolü.
 *
 * İki yerleşim:
 * - `popover`: masaüstü üst çubukta ikon düğmesi + panel.
 * - `inline` : mobil "Daha fazla" sayfasında doğrudan panel.
 *
 * Dürüstlük notları panelde açıkça yazar: hava açıkken rozet "Tahmini hava
 * durumu"na döner ve sağlayıcı + yaş gösterilir; hava kapalı/yokken mevcut
 * dekoratif dil sürer. Konum yalnızca kullanıcının açık seçimiyle (şehir
 * arama veya konum düğmesi) cihazda saklanır.
 */

type Translate = (key: string, options?: Record<string, unknown>) => string;

const SEASON_ICON: Record<Season, typeof Flower2> = {
  spring: Flower2,
  summer: Sun,
  autumn: Leaf,
  winter: Snowflake,
};

const ACCENT_ICON: Record<AmbientAccent, typeof Bird> = {
  birds: Bird,
  crickets: Moon,
  wind: Wind,
  hush: Snowflake,
};

const accentLabelKey = (accent: AmbientAccent): string => `ambience_accent_${accent}`;

const MODE_ORDER: AmbienceMode[] = ['off', 'calm', 'full'];

/** Açık/Kapalı ikili tercih grubu (yarımküre deseniyle aynı). */
const PrefToggle: React.FC<{
  t: Translate;
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}> = ({ t, label, value, onChange }) => (
  <div className="space-y-1.5">
    <p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">{label}</p>
    <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={label}>
      {([true, false] as const).map((candidate) => {
        const selected = candidate === value;
        return (
          <button
            key={String(candidate)}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(candidate)}
            className={cn(
              'flex min-h-[44px] items-center justify-center gap-1 border-2 px-2 py-1 text-[10px] font-black uppercase tracking-wide transition-colors',
              selected
                ? 'border-white bg-white text-black'
                : 'border-white/20 text-neutral-300 hover:border-white hover:text-white',
            )}
          >
            {selected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
            <span className="truncate">{candidate ? t('wxVis_on') : t('wxVis_off')}</span>
          </button>
        );
      })}
    </div>
  </div>
);

interface PanelProps {
  t: Translate;
  profile: AmbienceProfile;
  mode: AmbienceMode;
  soundEnabled: boolean;
  reducedMotion: boolean;
  paused: boolean;
  weatherEnabled: boolean;
  coastalContext: boolean;
  bedEnabled: boolean;
  cityLabel: string | null;
  snapshot: WeatherSnapshot | null;
  fetchedAtMs: number | null;
  weatherFreshness: WeatherFreshness;
  nowMs: number;
  /** Orkestratörden etkin vurgu (hava ezmesi uygulanmış; yoksa takvimdeki). */
  effectiveAccent: AmbientAccent;
  cadenceMinutes: number;
  onModeChange: (mode: AmbienceMode) => void;
  onHemisphereChange: (hemisphere: 'north' | 'south') => void;
  onToggleSound: () => void;
  onWeatherEnabledChange: (value: boolean) => void;
  onCoastalChange: (value: boolean) => void;
  onBedEnabledChange: (value: boolean) => void;
  onSearchCities: (query: string) => Promise<WeatherPlaceCandidate[]>;
  onSelectPlace: (candidate: WeatherPlaceCandidate) => void;
  onRemoveLocation: () => void;
  onUseMyLocation: () => void;
}

const AmbiencePanel: React.FC<PanelProps> = ({
  t,
  profile,
  mode,
  soundEnabled,
  reducedMotion,
  paused,
  weatherEnabled,
  coastalContext,
  bedEnabled,
  cityLabel,
  snapshot,
  fetchedAtMs,
  weatherFreshness,
  nowMs,
  effectiveAccent,
  cadenceMinutes,
  onModeChange,
  onHemisphereChange,
  onToggleSound,
  onWeatherEnabledChange,
  onCoastalChange,
  onBedEnabledChange,
  onSearchCities,
  onSelectPlace,
  onRemoveLocation,
  onUseMyLocation,
}) => {
  const SeasonIcon = SEASON_ICON[profile.season];
  const AccentIcon = ACCENT_ICON[effectiveAccent];
  const accentColor = profile.palette.accent;
  const modeDescription =
    mode === 'off'
      ? t('ambience_mode_off_desc')
      : mode === 'calm'
        ? t('ambience_mode_calm_desc')
        : t('ambience_mode_full_desc');

  const weatherActive = weatherEnabled && snapshot !== null && weatherFreshness !== 'none';

  const ageLabel = useMemo(() => {
    if (!snapshot || fetchedAtMs === null) return '';
    const ageMs = Math.max(0, nowMs - fetchedAtMs);
    if (ageMs >= 60 * 60_000) {
      return t('wxVis_age_hours', { hours: Math.max(1, Math.floor(ageMs / (60 * 60_000))) });
    }
    return t('wxVis_age_minutes', { minutes: Math.max(1, Math.floor(ageMs / 60_000)) });
  }, [t, snapshot, fetchedAtMs, nowMs]);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WeatherPlaceCandidate[] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchSeqRef = useRef(0);

  const handleSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    const seq = ++searchSeqRef.current;
    if (!trimmed) {
      setResults([]);
      return;
    }
    setSearching(true);
    const found = await onSearchCities(trimmed);
    if (searchSeqRef.current !== seq) return;
    setResults(found);
    setSearching(false);
  };

  const handleSelect = (candidate: WeatherPlaceCandidate) => {
    setResults(null);
    setQuery('');
    onSelectPlace(candidate);
  };

  const toggleButtonClass = (selected: boolean): string =>
    cn(
      'flex min-h-[44px] items-center justify-center gap-1 border-2 px-2 py-1 text-[10px] font-black uppercase tracking-wide transition-colors',
      selected
        ? 'border-white bg-white text-black'
        : 'border-white/20 text-neutral-300 hover:border-white hover:text-white',
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2 border-b-2 border-white/15 pb-2">
        <h3 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-white">
          <SeasonIcon size={16} style={{ color: accentColor }} aria-hidden="true" />
          <span>{t('ambience_title')}</span>
        </h3>
        <span className="shrink-0 border border-white/25 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-widest text-neutral-400">
          {weatherActive ? t('wxVis_badge_estimated') : t('ambience_badge')}
        </span>
      </div>

      <p className="text-[10px] font-bold uppercase leading-snug text-neutral-400">
        {weatherActive ? t('wxVis_active_note') : t('ambience_subtitle')}
      </p>

      <div className="flex items-center gap-2.5 border-2 border-white/15 bg-neutral-950 p-2">
        <span
          className="h-9 w-9 shrink-0 border-2 border-white/25"
          style={{ backgroundColor: accentColor }}
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-[11px] font-black uppercase leading-tight text-white">
            {t('ambience_now', {
              season: t(seasonLabelKey(profile.season)),
              phase: t(phaseLabelKey(profile.phase)),
            })}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[9px] font-bold uppercase text-neutral-500">
            <AccentIcon size={11} aria-hidden="true" />
            <span className="truncate">{t(accentLabelKey(effectiveAccent))}</span>
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">
          {t('ambience_mode_label')}
        </p>
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={t('ambience_mode_label')}>
          {MODE_ORDER.map((candidate) => {
            const selected = candidate === mode;
            return (
              <button
                key={candidate}
                type="button"
                aria-pressed={selected}
                onClick={() => onModeChange(candidate)}
                className={toggleButtonClass(selected)}
              >
                {selected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                <span className="truncate">{t(`ambience_mode_${candidate}`)}</span>
              </button>
            );
          })}
        </div>
        <p className="text-[9px] font-bold uppercase leading-snug text-neutral-500">
          {modeDescription}
        </p>
      </div>

      <div className="space-y-1.5">
        <p className="text-[9px] font-black uppercase tracking-widest text-neutral-500">
          {t('ambience_hemisphere')}
        </p>
        <div
          className="grid grid-cols-2 gap-1.5"
          role="group"
          aria-label={t('ambience_hemisphere')}
        >
          {(['north', 'south'] as const).map((candidate) => {
            const selected = candidate === profile.hemisphere;
            return (
              <button
                key={candidate}
                type="button"
                aria-pressed={selected}
                onClick={() => onHemisphereChange(candidate)}
                className={toggleButtonClass(selected)}
              >
                {t(`ambience_hemisphere_${candidate}`)}
              </button>
            );
          })}
        </div>
        <p className="text-[9px] font-bold uppercase leading-snug text-neutral-500">
          {t('ambience_hemisphere_note')}
        </p>
      </div>

      <div className="space-y-1.5">
        <PrefToggle
          t={t}
          label={t('wxVis_coastal_label')}
          value={coastalContext}
          onChange={onCoastalChange}
        />
        <p className="text-[9px] font-bold uppercase leading-snug text-neutral-500">
          {t('wxVis_coastal_note')}
        </p>
      </div>

      <div className="space-y-2 border-2 border-white/15 p-2">
        <div className="flex items-start gap-2">
          <CloudSun size={15} className="mt-0.5 shrink-0 text-sky-300" aria-hidden="true" />
          <div className="min-w-0 space-y-0.5">
            <p className="text-[10px] font-black uppercase text-white">
              {t('wxVis_section_title')}
            </p>
            <p className="text-[9px] font-bold uppercase leading-snug text-neutral-500">
              {t('wxVis_weather_toggle_note')}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={t('wxVis_section_title')}>
          {([true, false] as const).map((candidate) => {
            const selected = candidate === weatherEnabled;
            return (
              <button
                key={String(candidate)}
                type="button"
                aria-pressed={selected}
                onClick={() => onWeatherEnabledChange(candidate)}
                className={toggleButtonClass(selected)}
              >
                {selected && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                <span className="truncate">{candidate ? t('wxVis_on') : t('wxVis_off')}</span>
              </button>
            );
          })}
        </div>

        {cityLabel && (
          <div className="space-y-1.5">
            <p className="flex min-h-[44px] items-center gap-1.5 border border-white/15 px-2 py-1 text-[10px] font-black uppercase leading-snug text-neutral-200">
              <MapPin size={13} className="shrink-0 text-sky-300" aria-hidden="true" />
              <span className="min-w-0">{t('wxVis_selected_location', { place: cityLabel })}</span>
            </p>
            <button
              type="button"
              onClick={onRemoveLocation}
              className="min-h-[44px] w-full border-2 border-rose-400/70 px-2 text-[10px] font-black uppercase tracking-wide text-rose-200 transition-colors hover:border-rose-300 hover:bg-rose-400 hover:text-black"
            >
              {t('wxVis_remove_location')}
            </button>
          </div>
        )}

        {!weatherEnabled && cityLabel && (
          <p className="text-[9px] font-bold uppercase leading-snug text-neutral-500">
            {t('wxVis_weather_off_note')}
          </p>
        )}

        {weatherEnabled && (
          <>
            <form onSubmit={handleSearch} className="flex gap-1.5">
              <input
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setResults(null);
                }}
                aria-label={t('wxVis_search_label')}
                placeholder={t('wxVis_search_placeholder')}
                className="min-h-[44px] min-w-0 flex-1 border-2 border-white/20 bg-neutral-950 px-2 text-[11px] font-bold uppercase text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
              />
              <button
                type="submit"
                className="flex min-h-[44px] shrink-0 items-center gap-1 border-2 border-white bg-white px-2.5 text-[10px] font-black uppercase tracking-wide text-black transition-colors hover:bg-neutral-200"
              >
                <Search size={13} aria-hidden="true" />
                {t('wxVis_search_button')}
              </button>
            </form>

            <button
              type="button"
              onClick={onUseMyLocation}
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 border-2 border-white/25 px-2 text-[10px] font-black uppercase tracking-wide text-neutral-200 transition-colors hover:border-white hover:bg-white hover:text-black"
            >
              <LocateFixed size={14} aria-hidden="true" />
              {t('wxVis_use_location')}
            </button>

            {searching && (
              <p aria-live="polite" className="text-[9px] font-bold uppercase text-neutral-400">
                {t('wxVis_loading')}
              </p>
            )}

            {results !== null && results.length > 0 && (
              <div
                role="listbox"
                aria-label={t('wxVis_search_label')}
                className="space-y-1.5"
              >
                {results.map((candidate) => (
                  <button
                    key={`${candidate.label}-${candidate.latitude}-${candidate.longitude}`}
                    type="button"
                    role="option"
                    aria-selected={false}
                    onClick={() => handleSelect(candidate)}
                    className="flex min-h-[44px] w-full items-center border-2 border-white/20 px-2 py-1 text-left text-[10px] font-black uppercase leading-snug text-neutral-200 transition-colors hover:border-white hover:bg-white hover:text-black"
                  >
                    <span className="truncate">{candidate.label}</span>
                  </button>
                ))}
              </div>
            )}

            {results !== null && results.length === 0 && !searching && (
              <p className="text-[9px] font-bold uppercase leading-snug text-neutral-400">
                {t('wxVis_search_empty')}
              </p>
            )}

            {weatherActive && snapshot && (
              <div className="space-y-1 border-t border-white/15 pt-1.5">
                <p className="flex items-start gap-1.5 text-[10px] font-black uppercase leading-snug text-white">
                  <CloudSun size={13} className="mt-0.5 shrink-0 text-sky-300" aria-hidden="true" />
                  <span>
                    {weatherFreshness === 'stale'
                      ? t('wxVis_line_stale', {
                          place: cityLabel ?? snapshot.placeLabel,
                          condition: t(`wxVis_condition_${snapshot.condition}`),
                          age: ageLabel,
                        })
                      : t('wxVis_line', {
                          place: cityLabel ?? snapshot.placeLabel,
                          condition: t(`wxVis_condition_${snapshot.condition}`),
                          age: ageLabel,
                        })}
                  </span>
                </p>
                <p className="text-[9px] font-bold uppercase text-neutral-500">
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-neutral-600 underline-offset-2 hover:text-neutral-300"
                  >
                    {t('wxVis_provider', { provider: WEATHER_PROVIDER })}
                  </a>
                </p>
              </div>
            )}

            {!weatherActive && cityLabel && (
              <p className="text-[9px] font-bold uppercase leading-snug text-amber-200/90">
                {t('wxVis_unavailable')}
              </p>
            )}
          </>
        )}
      </div>

      <div className="space-y-1.5 border-2 border-white/15 p-2">
        <div className="flex items-start gap-2">
          {soundEnabled ? (
            <Volume2 size={15} className="mt-0.5 shrink-0 text-amber-400" aria-hidden="true" />
          ) : (
            <VolumeX size={15} className="mt-0.5 shrink-0 text-neutral-500" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase text-white">
              {soundEnabled ? t('ambience_sound_on') : t('ambience_sound_off')}
            </p>
            <p className="mt-0.5 text-[9px] font-bold uppercase leading-snug text-neutral-500">
              {t('ambience_sound_note')}
            </p>
          </div>
        </div>
        {!soundEnabled && (
          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[44px] w-full border-2 border-amber-400 bg-amber-400 px-2 text-[10px] font-black uppercase tracking-wide text-black transition-colors hover:bg-amber-300"
          >
            {t('ambience_sound_enable')}
          </button>
        )}
        {soundEnabled && (
          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[44px] w-full border-2 border-white/25 px-2 text-[10px] font-black uppercase tracking-wide text-neutral-200 transition-colors hover:border-white hover:bg-white hover:text-black"
          >
            {t('ambience_sound_disable')}
          </button>
        )}
        <div className="border-t border-white/10 pt-2">
          <PrefToggle
            t={t}
            label={t('wxVis_bed_label')}
            value={bedEnabled}
            onChange={onBedEnabledChange}
          />
          <p className="mt-1.5 text-[9px] font-bold uppercase leading-snug text-neutral-500">
            {t('wxVis_bed_note')}
          </p>
        </div>
      </div>

      {/* D4-2: sıklık satırı off/paused iken yanıltıcı; koşullu göster. */}
      {mode !== 'off' && !paused && (
        <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase text-neutral-500">
          <Clock size={11} aria-hidden="true" />
          <span>
            {t('ambience_cadence_label')} ·{' '}
            {t('ambience_cadence_value', {
              minutes: cadenceMinutes,
            })}
          </span>
        </div>
      )}

      <div className="space-y-1">
        {reducedMotion && (
          <p className="border-l-2 border-amber-400 pl-2 text-[9px] font-bold uppercase leading-snug text-amber-200/90">
            {t('ambience_reduced_motion')}
          </p>
        )}
        {paused && (
          <p className="border-l-2 border-rose-400 pl-2 text-[9px] font-bold uppercase leading-snug text-rose-200/90">
            {t('ambience_paused_route')}
          </p>
        )}
        <p className="border-l-2 border-white/20 pl-2 text-[9px] font-bold uppercase leading-snug text-neutral-500">
          {weatherActive ? t('wxVis_note') : t('ambience_decorative_note')}
        </p>
      </div>
    </div>
  );
};

interface AmbienceControlProps {
  variant?: 'popover' | 'inline';
}

export const AmbienceControl: React.FC<AmbienceControlProps> = ({ variant = 'popover' }) => {
  const { t, currentLang } = useAppTranslation();
  const location = useLocation();
  const mode = useAmbienceStore((state) => state.mode);
  const hemisphere = useAmbienceStore((state) => state.hemisphere);
  const setMode = useAmbienceStore((state) => state.setMode);
  const setHemisphere = useAmbienceStore((state) => state.setHemisphere);
  const weatherEnabled = useAmbienceStore((state) => state.weatherEnabled);
  const coastalContext = useAmbienceStore((state) => state.coastalContext);
  const bedEnabled = useAmbienceStore((state) => state.bedEnabled);
  const setWeatherEnabled = useAmbienceStore((state) => state.setWeatherEnabled);
  const setCoastalContext = useAmbienceStore((state) => state.setCoastalContext);
  const setBedEnabled = useAmbienceStore((state) => state.setBedEnabled);
  const cityLabel = useWeatherStore((state) => state.cityLabel);
  const snapshot = useWeatherStore((state) => state.snapshot);
  const fetchedAtMs = useWeatherStore((state) => state.fetchedAtMs);
  const selectPlace = useWeatherStore((state) => state.selectPlace);
  const clearLocation = useWeatherStore((state) => state.clearLocation);
  const soundEnabled = useSoundStore((state) => state.enabled);
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const [openPath, setOpenPath] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  // Popover, açıldığı rotaya bağlıdır: rota değişince kendiliğinden kapanır
  // (effect içinde setState gerekmez).
  const open = openPath === location.pathname;

  const profile = useMemo(() => getAmbienceProfile(now, hemisphere), [now, hemisphere]);
  const paused = isAmbiencePausedRoute(location.pathname);
  const nowMs = now.getTime();
  const weatherFreshness = useMemo(
    () => weatherFreshnessOf(snapshot, fetchedAtMs, nowMs),
    [snapshot, fetchedAtMs, nowMs],
  );
  // Panel, etkin vurguyu/kadansı orkestratörden okur (09 §9.4.3): hava
  // ezmesi varsa "Şu an" kartı ve sıklık satırı onu gösterir.
  const effective = orchestrate(
    profile,
    weatherEnabled ? snapshot : null,
    { mode, weatherEnabled, coastalContext, bedEnabled },
    nowMs,
  );
  const effectiveAccent = effective.audio.accent ?? profile.accent;
  const cadenceMinutes =
    effective.audio.cadenceMinutes ?? accentCadenceMinutes(effectiveAccent);

  // Panel açıkken mevsim/faz bilgisi bayatlamasın.
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (variant !== 'popover' || !open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpenPath(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenPath(null);
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [variant, open]);

  const handleModeChange = (next: AmbienceMode) => {
    setMode(next);
    playUiTap();
  };

  const handleHemisphereChange = (next: 'north' | 'south') => {
    setHemisphere(next);
    playUiTap();
  };

  const handleToggleSound = () => {
    const current = useSoundStore.getState().enabled;
    useSoundStore.getState().setEnabled(!current);
    if (current) {
      stopAmbientAudio();
      return;
    }
    // Açma bir kullanıcı işaretidir: context'i burada başlat ve tek bir nazik
    // onay tonu çal.
    getSoundContext();
    playUiTap();
  };

  const handlePrefChange =
    (setter: (value: boolean) => void) => (value: boolean) => {
      setter(value);
      playUiTap();
    };

  const handleSearchCities = (query: string): Promise<WeatherPlaceCandidate[]> =>
    searchCities(query, { language: currentLang });

  const handleSelectPlace = (candidate: WeatherPlaceCandidate) => {
    // Hava kapalıysa seçim yalnızca saklanır; çekme paneldeki açık anahtarına bağlıdır.
    void selectPlace(candidate);
    playUiTap();
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const label = `${roundCoordinate(position.coords.latitude).toFixed(2)}, ${roundCoordinate(
          position.coords.longitude,
        ).toFixed(2)}`;
        void selectPlace({
          label,
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        });
        playUiTap();
      },
      () => {
        // Reddedildi / politika engelledi: sessiz düşüş, elle arama sürer.
      },
      { timeout: 8000, maximumAge: 60_000 },
    );
  };

  const panel = (
    <AmbiencePanel
      t={t}
      profile={profile}
      mode={mode}
      soundEnabled={soundEnabled}
      reducedMotion={reducedMotion}
      paused={paused}
      weatherEnabled={weatherEnabled}
      coastalContext={coastalContext}
      bedEnabled={bedEnabled}
      cityLabel={cityLabel}
      snapshot={snapshot}
      fetchedAtMs={fetchedAtMs}
      weatherFreshness={weatherFreshness}
      nowMs={nowMs}
      effectiveAccent={effectiveAccent}
      cadenceMinutes={cadenceMinutes}
      onModeChange={handleModeChange}
      onHemisphereChange={handleHemisphereChange}
      onToggleSound={handleToggleSound}
      onWeatherEnabledChange={handlePrefChange(setWeatherEnabled)}
      onCoastalChange={handlePrefChange(setCoastalContext)}
      onBedEnabledChange={handlePrefChange(setBedEnabled)}
      onSearchCities={handleSearchCities}
      onSelectPlace={handleSelectPlace}
      onRemoveLocation={() => clearLocation()}
      onUseMyLocation={handleUseMyLocation}
    />
  );

  if (variant === 'inline') {
    return (
      <section
        aria-label={t('ambience_title')}
        className="border-2 border-white/15 bg-black p-3"
      >
        {panel}
      </section>
    );
  }

  const TriggerIcon = SEASON_ICON[profile.season];

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => setOpenPath(open ? null : location.pathname)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={t('ambience_open')}
        title={t('ambience_title')}
        className="touch-target h-10 gap-1.5 border-2 bg-black px-2.5 transition-colors hover:bg-neutral-900 md:h-12"
        style={{ borderColor: profile.palette.accent }}
      >
        <TriggerIcon size={18} strokeWidth={2.5} aria-hidden="true" />
        <span className="hidden text-[10px] font-black uppercase text-white xl:inline">
          {t(seasonLabelKey(profile.season))}
        </span>
        <ChevronDown
          size={13}
          aria-hidden="true"
          className={cn('text-neutral-400 transition-transform', open && 'rotate-180')}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('ambience_title')}
          className="absolute right-0 top-full z-[9999] mt-2 max-h-[calc(100dvh-2rem)] w-[21rem] max-w-[calc(100vw-1rem)] overflow-y-auto border-4 border-white bg-black p-3.5 shadow-2xl neo-shadow-white"
          style={{ borderColor: profile.palette.accent }}
        >
          {panel}
        </div>
      )}
    </div>
  );
};
