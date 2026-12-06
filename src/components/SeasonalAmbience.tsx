import React, { useEffect, useRef } from 'react';
import { useSeasonalAmbience } from '../hooks/useSeasonalAmbience';
import { useAmbienceStore } from '../store/useAmbienceStore';
import { useWeatherStore } from '../store/useWeatherStore';
import type { AmbientParticle } from '../lib/ambience/season';
import { orchestrate, type EffectiveAmbience } from '../lib/ambience/orchestrate';
import {
  clamp01,
  weatherFreshnessOf,
  type WeatherCondition,
} from '../lib/weather';
import { useMediaQuery } from '../lib/useMediaQuery';

/**
 * Mevsimsel ambiyans katmanı (Faz 2: görsel efektler).
 *
 * İki parça:
 * 1. Sabit mevsim tonu — `calm` modda tek başına yeterli, CPU maliyeti yok.
 *    Sis (§08 §3.5) ve reduced-motion durgun karşılıkları (§08 §7.1) buraya
 *    ek CSS degrade olarak biner; canvas dışıdırlar.
 * 2. Parçacık tuvali — yalnızca `full` modda, hareket azaltma kapalıyken ve
 *    sekme görünürken. Tek birincil canvas efekti koşulur; yağmurun sıçrama
 *    halkaları rain bütçesinin içinden sayılır (08 §0/§2.2).
 *
 * Görsel istek orkestratörden (`EffectiveAmbience.visual`) gelir; bu bileşen
 * WeatherSnapshot'ı koşul kararında okumaz — yalnızca şiddet/rüzgâr
 * sayısallarını (orkestratör şemasında numeric intensity/windBasePxS
 * alanı bulunmadığından, 08 §2.1 VisualEffectRequest eşdeğeri olarak)
 * snapshot'tan türetir. Parçacık sayısı D2-1 düzeltmesiyle kilitlenir:
 * `clamp(round(base × density × kindFactor × qualityFactor), 14, 110)`.
 */

const TAU = Math.PI * 2;
const MAX_PARTICLES = 110;
const MIN_PARTICLES = 14;

type Rng = () => number;
const mathRng: Rng = () => Math.random();

type VisualKind = AmbientParticle | 'rain' | 'fog' | 'none';

const VISUAL_KINDS: readonly VisualKind[] = [
  'snow',
  'rain',
  'leaf',
  'petal',
  'firefly',
  'mote',
  'fog',
  'none',
];

/** GustState (08 §5.2). Hook sağlamıyorsa bileşenin kendi ref'i besler. */
interface GustStateLike {
  seq: number;
  startedAtPerfMs: number;
  durationMs: number;
  direction: 1 | -1;
  strengthPxS: number;
  source: string;
}

const NO_GUST: GustStateLike = {
  seq: 0,
  startedAtPerfMs: -Infinity,
  durationMs: 1600,
  direction: 1,
  strengthPxS: 95,
  source: 'none',
};

/** Saf zarf: başlangıçta 1, yarı sürede 0.5, süre sonunda 0; -Infinity → 0. */
const gustPowerAt = (state: GustStateLike, nowPerfMs: number): number => {
  if (!Number.isFinite(state.startedAtPerfMs)) return 0;
  if (!Number.isFinite(state.durationMs) || state.durationMs <= 0) return 0;
  const age = nowPerfMs - state.startedAtPerfMs;
  if (age < 0 || age >= state.durationMs) return 0;
  return 1 - age / state.durationMs;
};

const extractGustState = (value: unknown): GustStateLike | null => {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  const startedAtPerfMs = v.startedAtPerfMs;
  if (typeof startedAtPerfMs !== 'number') return null;
  if (!Number.isFinite(startedAtPerfMs) && startedAtPerfMs !== -Infinity) return null;
  const durationMs =
    typeof v.durationMs === 'number' && Number.isFinite(v.durationMs) && v.durationMs > 0
      ? v.durationMs
      : 1600;
  const strengthPxS =
    typeof v.strengthPxS === 'number' && Number.isFinite(v.strengthPxS) && v.strengthPxS > 0
      ? v.strengthPxS
      : 95;
  return {
    seq: typeof v.seq === 'number' && Number.isFinite(v.seq) ? v.seq : 0,
    startedAtPerfMs,
    durationMs,
    direction: v.direction === -1 ? -1 : 1,
    strengthPxS,
    source: typeof v.source === 'string' ? v.source : 'weather',
  };
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  len: number;
  angle: number;
  spin: number;
  alpha: number;
  sway: number;
  offset: number;
  /** Parallax derinliği 0..1 (snow, rain). */
  depth: number;
  /** Ters-yüz fazı (rad) ve hızı (rad/sn) (leaf, petal). */
  tumble: number;
  tumbleSpeed: number;
  /** Ateş böceği sürü kümesi. */
  clusterId: number;
  /** Nabız frekansı çarpanı 0.55..1.05 (firefly). */
  blinkFreq: number;
  /** Yağmur alfa kovası 0/1/2 (uzak/yakın). */
  bucket: number;
}

interface Splash {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface SpawnOptions {
  intensity: number;
  weatherDriving: boolean;
  speedFactor: number;
  sizeFactor: number;
  alphaFactor: number;
  clusterId: number;
  atTop?: boolean;
}

const randomBetween = (rng: Rng, min: number, max: number): number => min + rng() * (max - min);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Birleşik bütçe (08 §2.2, D2-1 düzeltmesi): kısılma hem tabanda hem
 * çarpım **sonrasında** uygulanır; gerçekleşen aralık 14..110'dır.
 */
const particleBudget = (
  width: number,
  height: number,
  density: number,
  kindFactor: number,
  qualityFactor: number,
): number => {
  const base = clamp((width * height) / 18_000, MIN_PARTICLES, MAX_PARTICLES);
  return clamp(Math.round(base * density * kindFactor * qualityFactor), MIN_PARTICLES, MAX_PARTICLES);
};

interface ClusterAnchor {
  fx: number;
  fy: number;
  phase: number;
  speed: number;
}

const clusterCountFor = (count: number): number => (count <= 24 ? 3 : count <= 36 ? 4 : 5);

const spawnParticle = (
  width: number,
  height: number,
  kind: Exclude<VisualKind, 'fog' | 'none'>,
  rng: Rng,
  opts: SpawnOptions,
): Particle => {
  const base: Particle = {
    x: rng() * width,
    y: opts.atTop ? -rng() * 30 : rng() * height,
    vx: 0,
    vy: 0,
    size: randomBetween(rng, 2, 4.5),
    len: 0,
    angle: rng() * TAU,
    spin: randomBetween(rng, -0.8, 0.8),
    alpha: 0.55,
    sway: randomBetween(rng, 0.4, 1.3),
    offset: rng() * TAU,
    depth: rng(),
    tumble: rng() * TAU,
    tumbleSpeed: 0,
    clusterId: opts.clusterId,
    blinkFreq: randomBetween(rng, 0.55, 1.05),
    bucket: 0,
  };

  switch (kind) {
    case 'snow': {
      // §3.1 derinlik korelasyonu: z = rng^1.5 (hava şiddetinde lapa oranı kayar).
      const exponent = opts.weatherDriving
        ? clamp(1.5 - (opts.intensity - 0.33) * 0.5, 1.15, 1.85)
        : 1.5;
      const z = Math.pow(rng(), exponent);
      base.depth = z;
      base.size = (1.1 + z * 3.9) * opts.sizeFactor;
      base.vy = (14 + z * 30 + (rng() - 0.5) * 7) * opts.speedFactor;
      base.vx = (rng() - 0.5) * 16 * (0.5 + z);
      base.alpha = clamp01((0.34 + z * 0.38) * opts.alphaFactor);
      base.spin = z >= 0.85 ? randomBetween(rng, -0.35, 0.35) : 0;
      break;
    }
    case 'rain': {
      const far = rng() < 0.4;
      base.vy = (far ? randomBetween(rng, 380, 520) : randomBetween(rng, 560, 820)) * opts.speedFactor;
      base.len = (far ? randomBetween(rng, 8, 14) : randomBetween(rng, 16, 26)) * opts.sizeFactor;
      base.depth = far ? rng() * 0.4 : 0.4 + rng() * 0.6;
      base.bucket = far ? 0 : rng() < 0.5 ? 1 : 2;
      base.size = base.len;
      base.alpha = [0.2, 0.38, 0.55][base.bucket] as number;
      break;
    }
    case 'petal':
      base.vy = randomBetween(rng, 12, 30) * opts.speedFactor;
      base.vx = randomBetween(rng, -14, 14);
      base.size = randomBetween(rng, 2.5, 5.5) * opts.sizeFactor;
      base.alpha = clamp01(randomBetween(rng, 0.35, 0.6) * opts.alphaFactor);
      base.tumbleSpeed = randomBetween(rng, 0.8, 2.2);
      break;
    case 'leaf':
      base.vy = randomBetween(rng, 18, 42) * opts.speedFactor;
      base.vx = randomBetween(rng, -20, 20);
      base.size = randomBetween(rng, 3.5, 7.0) * opts.sizeFactor;
      base.alpha = clamp01(randomBetween(rng, 0.35, 0.6) * opts.alphaFactor);
      base.tumbleSpeed = randomBetween(rng, 1.2, 3.2);
      break;
    case 'mote':
      base.vy = randomBetween(rng, -10, -3) * opts.speedFactor;
      base.vx = randomBetween(rng, -4, 4);
      base.size = randomBetween(rng, 1.2, 2.4) * opts.sizeFactor;
      base.alpha = clamp01(randomBetween(rng, 0.2, 0.4) * opts.alphaFactor);
      break;
    case 'firefly':
      base.vy = randomBetween(rng, -6, 6);
      base.vx = randomBetween(rng, -6, 6);
      base.size = randomBetween(rng, 1.6, 2.8) * opts.sizeFactor;
      base.alpha = clamp01(randomBetween(rng, 0.5, 0.9) * opts.alphaFactor);
      break;
  }

  return base;
};

interface StepEnv {
  windBasePxS: number;
  gustPower: number;
  gustDirection: 1 | -1;
  tumbleFactor: number;
}

/** firefly/rain dışındaki türlerin adımı (bunlar döngüde özel işlenir). */
const stepParticle = (
  particle: Particle,
  kind: Exclude<VisualKind, 'fog' | 'none' | 'firefly' | 'rain'>,
  width: number,
  height: number,
  dt: number,
  time: number,
  env: StepEnv,
  rng: Rng,
): void => {
  const gustPush = env.gustDirection * env.gustPower * 95;

  if (kind === 'snow') {
    const swayAmp = 7 + particle.depth * 15; // px/sn eşdeğeri (§3.1)
    const drift = Math.sin(time * 0.001 * particle.sway + particle.offset) * swayAmp;
    const windFactor = 0.35 + 0.45 * particle.depth;
    const gustFactor = 0.4 + 0.3 * particle.depth;
    particle.x += (particle.vx + env.windBasePxS * windFactor + gustPush * gustFactor + drift) * dt;
    particle.y += particle.vy * dt;
    particle.angle += particle.spin * dt;
  } else if (kind === 'leaf' || kind === 'petal') {
    // §3.3: bob + gust-bağımlı savrulma/spin/takla.
    const bob = particle.vy * (0.72 + 0.28 * Math.sin(time * 0.0013 * particle.sway + particle.offset * 1.7));
    const swayVel = Math.sin(time * 0.001 * particle.sway + particle.offset) * (10 + 14 * env.gustPower);
    particle.x += (particle.vx + env.windBasePxS * 0.9 + gustPush + swayVel) * dt;
    particle.y += bob * dt;
    particle.angle += (particle.spin * (1 + 1.5 * env.gustPower) + env.windBasePxS * 0.004) * dt;
    particle.tumble += particle.tumbleSpeed * dt * (1 + 1.5 * env.gustPower) * env.tumbleFactor;
  } else {
    // mote (§3.6: değişiklik yok; yalnızca sürekli rüzgâr terimi ×0.3)
    const drift = Math.sin(time * 0.001 * particle.sway + particle.offset) * 14 * dt;
    particle.x += (particle.vx + env.windBasePxS * 0.3 + gustPush) * dt + drift;
    particle.y += particle.vy * dt;
    particle.angle += particle.spin * dt;
  }

  if (particle.y > height + 12) {
    particle.y = -12;
    particle.x = rng() * width;
  } else if (particle.y < -12) {
    particle.y = height + 12;
    particle.x = rng() * width;
  }

  if (particle.x < -14) particle.x = width + 14;
  if (particle.x > width + 14) particle.x = -14;
};

const drawParticle = (
  ctx: CanvasRenderingContext2D,
  particle: Particle,
  kind: Exclude<VisualKind, 'fog' | 'none' | 'rain'>,
  color: string,
  time: number,
  simplified: boolean,
): void => {
  ctx.save();
  ctx.translate(particle.x, particle.y);
  ctx.rotate(particle.angle);
  ctx.fillStyle = color;

  if (kind === 'firefly') {
    // §3.4 nabız: yumuşak sinüsün kuvveti × yavaş ikinci ritim (senkronsuz).
    const base = Math.max(0, Math.sin(time * 0.0012 * particle.blinkFreq + particle.offset));
    const pulse = Math.pow(base, 1.5);
    const gate = 0.55 + 0.45 * Math.sin(time * 0.00013 + particle.offset * 3);
    const active = pulse * gate;
    if (!simplified) {
      ctx.globalAlpha = 0.05 + active * 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, particle.size * 3, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 0.28 + active * 0.62;
    ctx.beginPath();
    ctx.arc(0, 0, particle.size, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'snow' || kind === 'mote') {
    ctx.globalAlpha =
      particle.alpha * (0.75 + 0.25 * Math.sin(time * 0.001 + particle.offset));
    ctx.beginPath();
    ctx.arc(0, 0, particle.size, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  // leaf/petal (§3.3): asimetrik bezier yolu + ters-yüz taklası scaleX=cos(tumble).
  ctx.globalAlpha =
    particle.alpha * (0.8 + 0.2 * Math.sin(time * 0.0013 + particle.offset));
  const s = particle.size;
  const sx = simplified ? 1 : Math.cos(particle.tumble);
  ctx.scale(sx, 1);
  ctx.beginPath();
  ctx.moveTo(-s, 0);
  if (kind === 'petal') {
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.62, s, 0);
    ctx.quadraticCurveTo(-s * 0.1, s * 0.4, -s, 0);
  } else {
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.52, s, 0);
    ctx.quadraticCurveTo(-s * 0.2, s * 0.52, -s, 0);
  }
  ctx.fill();
  ctx.restore();
};

/** Yağmur: alfa kovalarına toplu stroke; parçacık başına save/rotate yok (§3.2). */
const RAIN_BUCKET_ALPHA = [0.2, 0.38, 0.55] as const;
const RAIN_BUCKET_WIDTH = [1, 1.25, 1.25] as const;

const drawRain = (
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  color: string,
  windX: number,
  alphaFactor: number,
): void => {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let bucket = 0; bucket < 3; bucket += 1) {
    ctx.globalAlpha = clamp01((RAIN_BUCKET_ALPHA[bucket] as number) * alphaFactor);
    ctx.lineWidth = RAIN_BUCKET_WIDTH[bucket] as number;
    ctx.beginPath();
    for (const p of particles) {
      if (p.bucket !== bucket) continue;
      // Eğim = rüzgâr/y düşey hız, ±0.45 (≈24°) kelepçeli.
      const ratio = clamp(windX / Math.max(1, p.vy), -0.45, 0.45);
      const dx = p.len * ratio;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + dx, p.y - p.len);
    }
    ctx.stroke();
  }
};

const drawSplashes = (ctx: CanvasRenderingContext2D, splashes: Splash[], color: string): void => {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (const s of splashes) {
    const t = clamp01(s.life / Math.max(0.001, s.maxLife));
    const rx = 2 + (8 - 2) * t;
    ctx.globalAlpha = 0.35 * (1 - t);
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, rx, rx * 0.38, 0, 0, TAU);
    ctx.stroke();
  }
};

/** rgba tintin alfası × çarpan (tintModifier, §9.2.2 degrade kaçanı). */
const scaleRgbaAlpha = (color: string, factor: number): string => {
  const match = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+)\s*)?\)$/.exec(color.trim());
  if (!match) return color;
  const alpha = clamp01((match[4] ? Number.parseFloat(match[4]) : 1) * factor);
  return `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha.toFixed(3)})`;
};

/** Sis CSS'i (08 §3.5): canvas dışı, tint div'ine ek katmanlar. */
const fogLayers = (intensity: number): string => {
  const a = clamp(0.045 + 0.055 * clamp01(intensity), 0.02, 0.1);
  const strong = Math.min(0.12, a * 1.3);
  const fog = `rgba(203, 213, 225, ${a.toFixed(3)})`;
  const fogStrong = `rgba(203, 213, 225, ${strong.toFixed(3)})`;
  return [
    `radial-gradient(ellipse 85% 42% at 18% 92%, ${fog} 0%, transparent 70%)`,
    `radial-gradient(ellipse 70% 38% at 78% 100%, ${fog} 0%, transparent 68%)`,
    `linear-gradient(180deg, transparent 52%, ${fogStrong} 100%)`,
  ].join(', ');
};

/** Reduced-motion durgun noktaları (§7.1): sabit konum dizileri. */
const SNOW_STATIC_DOTS: ReadonlyArray<readonly [number, number]> = [
  [12, 18], [28, 44], [44, 12], [57, 36], [69, 22], [81, 48], [90, 16], [20, 68], [52, 74], [76, 82],
];
const FIREFLY_STATIC_DOTS: ReadonlyArray<readonly [number, number]> = [
  [16, 30], [34, 62], [48, 24], [63, 55], [78, 36], [88, 70], [26, 84],
];

const staticDotLayers = (
  dots: ReadonlyArray<readonly [number, number]>,
  color: string,
  radiusPx: number,
): string =>
  dots
    .map(
      ([x, y]) =>
        `radial-gradient(circle at ${x}% ${y}%, ${color} 0px, ${color} ${radiusPx}px, transparent ${
          radiusPx + 1
        }px)`,
    )
    .join(', ');

/** Azaltılmış kalite kademeleri (§6.3): önce sayı, sonra DPR, son çare alt-efekt. */
const QUALITY_TIERS = [
  { factor: 1, dprCap: 2 },
  { factor: 0.7, dprCap: 2 },
  { factor: 0.45, dprCap: 2 },
  { factor: 0.45, dprCap: 1.5 },
  { factor: 0.3, dprCap: 1 },
] as const;

const PIXEL_CAP = 4_000_000;

export const SeasonalAmbience: React.FC = () => {
  const hookState = useSeasonalAmbience();
  const { profile, paused, reducedMotion, particlesActive } = hookState;
  const mode = useAmbienceStore((state) => state.mode);
  const weatherEnabled = useAmbienceStore((state) => state.weatherEnabled);
  const coastalContext = useAmbienceStore((state) => state.coastalContext);
  const bedEnabled = useAmbienceStore((state) => state.bedEnabled);
  const snapshot = useWeatherStore((state) => state.snapshot);
  const fetchedAtMs = useWeatherStore((state) => state.fetchedAtMs);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const reducedTransparency = useMediaQuery('(prefers-reduced-transparency: reduce)');

  /* --- Orkestrasyon girdisi ------------------------------------------ */
  // eslint-disable-next-line react-hooks/purity -- tazelik hesabı render anına gebedir; hook profili 60 sn'de bir yeniler
  const renderNowMs = Date.now();
  const freshness = weatherEnabled
    ? weatherFreshnessOf(snapshot, fetchedAtMs, renderNowMs)
    : 'none';
  const usableSnapshot = weatherEnabled && freshness !== 'none' ? snapshot : null;

  const orchPrefs = { mode, weatherEnabled, coastalContext, bedEnabled };
  const effective: EffectiveAmbience = orchestrate(profile, usableSnapshot, orchPrefs, renderNowMs);

  const visualKindRaw = (effective.visual?.particleKind ?? profile.particle) as string;
  const visualKind: VisualKind = (VISUAL_KINDS as readonly string[]).includes(visualKindRaw)
    ? (visualKindRaw as VisualKind)
    : profile.particle;
  const weatherCondition: WeatherCondition | null =
    effective.weatherCondition ?? usableSnapshot?.condition ?? null;
  const densityEffective = clamp(
    effective.visual?.densityEffective ?? profile.density,
    0.45,
    1.1,
  );
  const gustStrength = clamp01(
    effective.visual?.gustStrength ??
      (usableSnapshot ? usableSnapshot.intensity : 1),
  );
  const tintModifier = clamp01(effective.visual?.tintModifier ?? 1);

  // 08 §2.1 sayısalları: orkestratör bandı tek başına yetmez; şiddet snapshot'tan,
  // sürekli rüzgâr windIntensity'den türetilir (176 = 80 km/sa × 2.2 dönüşümü).
  const weatherDriving = Boolean(
    usableSnapshot &&
      ((weatherCondition !== null && weatherCondition !== 'clear') || visualKind === 'rain'),
  );
  const driveIntensity = weatherDriving && usableSnapshot ? clamp01(usableSnapshot.intensity) : 1;
  const windBasePxS = usableSnapshot
    ? clamp((usableSnapshot.windIntensity ?? 0) * 176, 0, 180)
    : 0;

  const windSeverity = clamp01(Math.abs(windBasePxS) / 160);
  let kindFactor = 1;
  if (weatherDriving) {
    if (visualKind === 'rain') kindFactor = 0.5 + 0.5 * driveIntensity;
    else if (visualKind === 'snow') kindFactor = 0.55 + 0.45 * driveIntensity;
    else if (visualKind === 'leaf' || visualKind === 'petal') kindFactor = 0.85 + 0.15 * windSeverity;
  }
  const speedFactor = weatherDriving
    ? visualKind === 'rain'
      ? 0.8 + 0.4 * driveIntensity
      : 0.85 + 0.3 * driveIntensity
    : 1;
  const sizeFactor = weatherDriving ? 0.9 + 0.2 * driveIntensity : 1;
  const alphaFactor = weatherDriving ? 0.8 + 0.2 * driveIntensity : 1;
  const tumbleFactor = weatherDriving
    ? 0.9 + 0.4 * driveIntensity
    : visualKind === 'leaf'
      ? 1.1
      : 1;

  const isFog = weatherCondition === 'fog' || visualKind === 'fog';
  const fogIntensity = usableSnapshot ? usableSnapshot.intensity : 0.5;
  const hasCanvasEffect =
    visualKind !== 'none' &&
    visualKind !== 'fog' &&
    !(weatherDriving && driveIntensity <= 0);

  /* --- GustState: hook'tan geleni kullan, yoksa kendi ref'inle besle -- */
  const hookAny = hookState as typeof hookState & { gustState?: unknown; gust?: unknown };
  const externalGust =
    extractGustState(hookAny.gustState) ?? extractGustState(hookAny.gust);
  const gustCounter = typeof hookAny.gust === 'number' ? hookAny.gust : null;

  const localGustRef = useRef<GustStateLike>(NO_GUST);
  const prevGustCounterRef = useRef<number | null>(null);
  const externalGustRef = useRef<GustStateLike | null>(null);

  useEffect(() => {
    externalGustRef.current = externalGust;
  }, [externalGust]);

  useEffect(() => {
    if (externalGust || gustCounter === null) return;
    // İlk değer kurulumda sayılmaz (§5.4 D2-5): açılış esintisi yok.
    if (prevGustCounterRef.current === null) {
      prevGustCounterRef.current = gustCounter;
      return;
    }
    if (gustCounter !== prevGustCounterRef.current) {
      prevGustCounterRef.current = gustCounter;
      localGustRef.current = {
        seq: gustCounter,
        startedAtPerfMs: performance.now(),
        durationMs: 1600,
        direction: 1,
        strengthPxS: 95,
        source: 'accent',
      };
    }
  }, [gustCounter, externalGust]);

  /* --- data-ambience QA özniteliği ------------------------------------ */
  const wxSuffix =
    weatherEnabled && usableSnapshot && freshness !== 'none'
      ? freshness === 'stale'
        ? '-wx-stale'
        : weatherCondition
          ? `-wx-${weatherCondition}`
          : ''
      : '';

  useEffect(() => {
    const root = document.documentElement;
    if (mode === 'off' || paused) {
      delete root.dataset.ambience;
      return;
    }
    root.dataset.ambience = `${profile.season}-${profile.phase}-${mode}${
      reducedMotion ? '-reduced' : ''
    }${wxSuffix}`;
    return () => {
      delete root.dataset.ambience;
    };
  }, [mode, paused, profile.season, profile.phase, reducedMotion, wxSuffix]);

  /* --- Canvas döngüsü -------------------------------------------------- */
  useEffect(() => {
    if (!particlesActive || !hasCanvasEffect) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const kind = visualKind as Exclude<VisualKind, 'fog' | 'none'>;
    const color = profile.palette.particle;
    const rng: Rng = mathRng;
    const spawnOpts: Omit<SpawnOptions, 'clusterId' | 'atTop'> = {
      intensity: driveIntensity,
      weatherDriving,
      speedFactor,
      sizeFactor,
      alphaFactor,
    };

    let width = 0;
    let height = 0;
    let particles: Particle[] = [];
    let splashes: Splash[] = [];
    let splashCap = 0;
    let clusterAnchors: ClusterAnchor[] = [];
    let clusterSignature = '';

    // Uyarlanır kalite (§6.4): kare süresi EMA'sı, kademe başına ≥3 sn soğuma.
    let qualityTier = 0;
    let drawEma = 0;
    let framesSinceEval = 0;
    let calmFrames = 0;
    let lastTierChangeMs = 0;

    const ensureClusters = (count: number) => {
      const clusterCount = clusterCountFor(count);
      const signature = `${kind}:${clusterCount}:${count}`;
      if (signature === clusterSignature && clusterAnchors.length === clusterCount) return;
      clusterSignature = signature;
      clusterAnchors = Array.from({ length: clusterCount }, () => ({
        fx: clamp(randomBetween(rng, 0.15, 0.85), 0.09, 0.91),
        fy: clamp(randomBetween(rng, 0.15, 0.85), 0.09, 0.91),
        phase: rng() * TAU,
        speed: randomBetween(rng, 0.7, 1.3),
      }));
      particles.forEach((p, index) => {
        p.clusterId = index % clusterCount;
      });
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const tier = QUALITY_TIERS[qualityTier] as (typeof QUALITY_TIERS)[number];
      const deviceDpr = window.devicePixelRatio || 1;
      const pixelCapDpr = width * height > 0 ? Math.sqrt(PIXEL_CAP / (width * height)) : tier.dprCap;
      const dpr = Math.max(1, Math.min(deviceDpr, tier.dprCap, pixelCapDpr));
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      let budget = particleBudget(width, height, densityEffective, kindFactor, tier.factor);
      if (kind === 'firefly') budget = Math.min(budget, 48);

      let primaryTarget = budget;
      if (kind === 'rain') {
        splashCap =
          qualityTier >= QUALITY_TIERS.length - 1
            ? 0
            : Math.min(32, Math.max(1, Math.round(budget * 0.28)));
        primaryTarget = Math.max(1, budget - splashCap);
      } else {
        splashCap = 0;
        splashes = [];
      }
      if (splashes.length > splashCap) splashes = splashes.slice(0, splashCap);

      if (kind === 'firefly') ensureClusters(primaryTarget);

      if (particles.length > primaryTarget) {
        particles = particles.slice(0, primaryTarget);
      }
      while (particles.length < primaryTarget) {
        const clusterId =
          kind === 'firefly'
            ? particles.length % Math.max(1, clusterAnchors.length)
            : 0;
        particles.push(spawnParticle(width, height, kind, rng, { ...spawnOpts, clusterId }));
      }
      if (kind === 'firefly') ensureClusters(primaryTarget);
    };

    resize();

    // §6.4: boyutlandırmada ~120 ms debounce.
    let resizeTimer = 0;
    const scheduleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 120);
    };
    window.addEventListener('resize', scheduleResize, { passive: true });
    window.addEventListener('orientationchange', scheduleResize, { passive: true });

    let frame = 0;
    let last = 0;

    const clusterCenter = (index: number, time: number): { cx: number; cy: number } => {
      const anchor = clusterAnchors[index % Math.max(1, clusterAnchors.length)] as ClusterAnchor;
      const wander = 0.09;
      return {
        cx: clamp(anchor.fx + Math.sin(time * 0.00021 * anchor.speed + anchor.phase) * wander, 0, 1) * width,
        cy: clamp(
          anchor.fy + Math.cos(time * 0.00018 * anchor.speed + anchor.phase * 1.7) * wander,
          0,
          1,
        ) * height,
      };
    };

    const render = (time: number) => {
      frame = window.requestAnimationFrame(render);

      if (document.hidden) {
        last = time;
        return;
      }

      const dt = last === 0 ? 0 : Math.min(0.05, (time - last) / 1000);
      last = time;
      const workStart = performance.now();

      const gustState = externalGustRef.current ?? localGustRef.current;
      const gustPower = gustPowerAt(gustState, performance.now());
      const gustDirection = gustState.direction;
      const windX = windBasePxS + gustDirection * gustState.strengthPxS * gustStrength * gustPower;
      const env: StepEnv = {
        windBasePxS,
        // gustStrength, darbe genliğini ölçekler (orkestratör [0,1] kararı).
        gustPower: gustPower * gustStrength,
        gustDirection,
        tumbleFactor,
      };
      const simplified = qualityTier >= QUALITY_TIERS.length - 1;

      ctx.clearRect(0, 0, width, height);

      if (kind === 'rain') {
        for (const particle of particles) {
          particle.y += particle.vy * dt;
          particle.x += windX * dt;
          if (particle.y > height - 6) {
            // Sıçrama halkası yalnızca alt şeritte doğar; havuz rain
            // bütçesinden sayılır, dolunca en eski halka geri kazanılır.
            if (splashCap > 0) {
              if (splashes.length >= splashCap) splashes.shift();
              splashes.push({
                x: particle.x,
                y: height - rng() * height * 0.06,
                life: 0,
                maxLife: 0.35,
              });
            }
            Object.assign(
              particle,
              spawnParticle(width, height, kind, rng, {
                ...spawnOpts,
                clusterId: particle.clusterId,
                atTop: true,
              }),
            );
          } else if (particle.x < -20) {
            particle.x = width + 20;
          } else if (particle.x > width + 20) {
            particle.x = -20;
          }
        }
        splashes = splashes.filter((s) => {
          s.life += dt;
          return s.life < s.maxLife;
        });
        drawRain(ctx, particles, color, windX, alphaFactor);
        drawSplashes(ctx, splashes, color);
      } else if (kind === 'firefly') {
        for (const particle of particles) {
          const { cx, cy } = clusterCenter(particle.clusterId, time);
          // §3.4 sürü: gezinti + küme çekimi + yumuşatma, hız ≤16 px/sn.
          const wanderX =
            Math.sin(time * 0.0011 * particle.sway + particle.offset) * 9 +
            Math.cos(time * 0.0007 * particle.blinkFreq + particle.offset * 2) * 6;
          const wanderY =
            Math.cos(time * 0.0009 * particle.sway + particle.offset * 1.3) * 9 +
            Math.sin(time * 0.0006 * particle.blinkFreq + particle.offset) * 6;
          let targetX =
            wanderX +
            (cx - particle.x) * 0.06 +
            windBasePxS * 0.15 +
            gustDirection * gustState.strengthPxS * 0.19 * gustStrength * gustPower;
          let targetY = wanderY + (cy - particle.y) * 0.06;
          // Yumuşak kenar dönüşü (ışınlanma yok).
          if (particle.x < 60) targetX += 12;
          else if (particle.x > width - 60) targetX -= 12;
          if (particle.y < 60) targetY += 12;
          else if (particle.y > height - 60) targetY -= 12;
          const k = Math.min(1, dt * 0.9);
          particle.vx += (targetX - particle.vx) * k;
          particle.vy += (targetY - particle.vy) * k;
          const speed = Math.hypot(particle.vx, particle.vy);
          if (speed > 16) {
            particle.vx = (particle.vx / speed) * 16;
            particle.vy = (particle.vy / speed) * 16;
          }
          particle.x = clamp(particle.x + particle.vx * dt, 0, width);
          particle.y = clamp(particle.y + particle.vy * dt, 0, height);
          particle.angle += particle.spin * dt * 0.2;
          drawParticle(ctx, particle, kind, color, time, simplified);
        }
      } else {
        for (const particle of particles) {
          stepParticle(particle, kind, width, height, dt, time, env, rng);
          drawParticle(ctx, particle, kind, color, time, simplified);
        }
      }
      ctx.globalAlpha = 1;

      // Uyarlanır kalite geri beslemesi (§6.4): iş süresi EMA'sı.
      const drawMs = performance.now() - workStart;
      drawEma = drawEma === 0 ? drawMs : drawEma * 0.9 + drawMs * 0.1;
      calmFrames = drawEma < 2.5 ? calmFrames + 1 : 0;
      framesSinceEval += 1;
      if (framesSinceEval >= 60) {
        framesSinceEval = 0;
        const nowPerf = performance.now();
        const cooledDown = nowPerf - lastTierChangeMs >= 3000;
        if (drawEma > 5 && cooledDown && qualityTier < QUALITY_TIERS.length - 1) {
          qualityTier += 1;
          lastTierChangeMs = nowPerf;
          calmFrames = 0;
          resize();
        } else if (calmFrames >= 600 && cooledDown && qualityTier > 0) {
          qualityTier -= 1;
          lastTierChangeMs = nowPerf;
          calmFrames = 0;
          resize();
        }
      }
    };

    frame = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', scheduleResize);
      window.removeEventListener('orientationchange', scheduleResize);
      particles = [];
      splashes = [];
      ctx.clearRect(0, 0, width, height);
    };
  }, [
    particlesActive,
    hasCanvasEffect,
    visualKind,
    profile.palette.particle,
    densityEffective,
    kindFactor,
    weatherDriving,
    driveIntensity,
    speedFactor,
    sizeFactor,
    alphaFactor,
    tumbleFactor,
    windBasePxS,
    gustStrength,
  ]);

  /* --- Durgun karşılıklar + sis (CSS, canvas dışı) ---------------------- */
  const tintFactor = tintModifier * (reducedTransparency ? 1.6 : 1);
  const tintColor = scaleRgbaAlpha(profile.palette.tint, tintFactor);
  const tintLayers = reducedTransparency
    ? `radial-gradient(ellipse at 50% -8%, ${tintColor} 0%, transparent 62%)`
    : `radial-gradient(ellipse at 50% -8%, ${tintColor} 0%, transparent 62%), radial-gradient(ellipse at 50% 108%, ${tintColor} 0%, transparent 55%)`;

  let staticLayers = '';
  if (reducedMotion) {
    if (visualKind === 'rain') {
      const typicalVy = 650;
      const ratio = clamp(windBasePxS / typicalVy, -0.45, 0.45);
      const angleDeg = Math.round(105 - (Math.atan(ratio) * 180) / Math.PI);
      staticLayers = `repeating-linear-gradient(${angleDeg}deg, rgba(203, 213, 225, 0.35) 0px, rgba(203, 213, 225, 0.35) 1px, transparent 1px, transparent 14px)`;
    } else if (visualKind === 'snow' && mode === 'full') {
      staticLayers = staticDotLayers(SNOW_STATIC_DOTS, 'rgba(226, 232, 240, 0.45)', 2);
    } else if (visualKind === 'firefly' && mode === 'full') {
      staticLayers = staticDotLayers(FIREFLY_STATIC_DOTS, 'rgba(190, 242, 100, 0.35)', 3);
    }
    // leaf/petal/mote: yalnızca tint (§7.1). fog'un durgun karşılığı CSS'in kendisi.
  }

  const backgroundImage = [
    tintLayers,
    staticLayers,
    isFog ? fogLayers(fogIntensity) : '',
  ]
    .filter(Boolean)
    .join(', ');

  if (mode === 'off' || paused) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute inset-0 [@media(forced-colors:active)]:hidden"
        style={{ backgroundImage }}
      />
      {particlesActive && hasCanvasEffect && (
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full opacity-80" />
      )}
    </div>
  );
};
