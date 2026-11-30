"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode
} from "react";
import { garlandSvg, treeSvg } from "@/lib/holiday-art";
import {
  countdownText,
  holidayStateAt,
  stockholmDate,
  type HolidaySettings,
  type HolidayState
} from "@/lib/holiday";
import { cn } from "@/lib/utils";

// Julpynt för hela sidan. Datumet räknas i webbläsaren (svensk tid) och
// uppdateras varje minut, så en skärm som står på i flera dagar byter nivå själv.

type PreviewDate = { month: number; day: number };

type HolidayContextValue = {
  settings: HolidaySettings;
  // null tills sidan är monterad (undviker skillnad mellan server och klient).
  state: HolidayState | null;
  preview: PreviewDate | null;
  setPreview: (preview: PreviewDate | null) => void;
  // Klockan (uppdateras varje minut) och när snön började lägga sig i den här fliken.
  now: number | null;
  snowSince: number | null;
  setSnowSince: (since: number) => void;
};

const HolidayContext = createContext<HolidayContextValue | null>(null);
const PREVIEW_KEY = "holiday-preview";
const SNOW_SINCE_KEY = "holiday-snow-since";

export function useHoliday() {
  return useContext(HolidayContext);
}

export function HolidayProvider({ settings, children }: { settings: HolidaySettings; children: ReactNode }) {
  const [now, setNow] = useState<number | null>(null);
  const [preview, setPreviewState] = useState<PreviewDate | null>(null);
  const [snowSince, setSnowSinceState] = useState<number | null>(null);

  useEffect(() => {
    const mountedAt = Date.now();
    setNow(mountedAt);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    // Förhandsvisningen (från debugpanelen) och snötäcket följer med mellan sidor
    // och omladdningar i samma flik; en ny flik börjar om utan snö.
    let since = mountedAt;
    try {
      const saved = window.sessionStorage.getItem(PREVIEW_KEY);
      if (saved) setPreviewState(JSON.parse(saved) as PreviewDate);
      const savedSince = Number(window.sessionStorage.getItem(SNOW_SINCE_KEY));
      if (Number.isFinite(savedSince) && savedSince > 0 && savedSince <= mountedAt) since = savedSince;
      else window.sessionStorage.setItem(SNOW_SINCE_KEY, String(mountedAt));
    } catch {
      // sessionStorage kan vara blockerat – då gäller värdena bara den här sidan.
    }
    setSnowSinceState(since);
    return () => window.clearInterval(interval);
  }, []);

  const setSnowSince = (since: number) => {
    setSnowSinceState(since);
    setNow(Date.now());
    try {
      window.sessionStorage.setItem(SNOW_SINCE_KEY, String(since));
    } catch {
      // Ignorera – värdet gäller då bara den här sidan.
    }
  };

  const setPreview = (next: PreviewDate | null) => {
    setPreviewState(next);
    try {
      if (next) window.sessionStorage.setItem(PREVIEW_KEY, JSON.stringify(next));
      else window.sessionStorage.removeItem(PREVIEW_KEY);
    } catch {
      // Ignorera – förhandsvisningen gäller då bara den här sidan.
    }
  };

  const state = useMemo(() => {
    if (now === null) return null;
    const today = stockholmDate(now);
    return preview
      ? holidayStateAt(settings, { year: today.year, ...preview }, true)
      : holidayStateAt(settings, today);
  }, [now, preview, settings]);

  return (
    <HolidayContext.Provider value={{ settings, state, preview, setPreview, now, snowSince, setSnowSince }}>
      {children}
    </HolidayContext.Provider>
  );
}

function useActiveHoliday() {
  const holiday = useHoliday();
  return holiday?.state?.active ? { ...holiday, state: holiday.state } : null;
}

// Snö i bakgrunden: negativt z-index lägger den under allt innehåll utan att
// innehållet behöver en egen staplingskontext (som skulle hamna under granen och
// klippa resultatfönstrets z-index). Positionerna är fasta per flinga.

// Flingor per miljon pixlar skärmyta för nivå 1–4. Antalet följer skärmens
// storlek så att det snöar lika tätt på en stor skärm som på en laptop.
const SNOW_DENSITY = [0, 40, 70, 105, 150];
const SNOW_MIN = [0, 20, 32, 46, 64];
// Tak per nivå så att nivåerna skiljer sig även på mycket stora skärmar, och ett
// absolut tak så att mycket snö inte belastar en skärm som står på hela dagen.
const SNOW_MAX = [0, 160, 270, 390, 560];
const SNOW_ABSOLUTE_MAX = 700;

function useViewportArea() {
  const [area, setArea] = useState<number | null>(null);

  useEffect(() => {
    let timeout: number | undefined;
    const measure = () => setArea(window.innerWidth * window.innerHeight);
    const onResize = () => {
      window.clearTimeout(timeout);
      timeout = window.setTimeout(measure, 200);
    };
    measure();
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  return area;
}

// `percent` är mängden från adminpanelen (100 = standard).
function Snow({ level, percent }: { level: number; percent: number }) {
  const area = useViewportArea();
  const factor = Math.max(0, percent) / 100;
  const count =
    area === null
      ? 0
      : Math.min(
          SNOW_ABSOLUTE_MAX,
          Math.round(
            factor *
              Math.min(SNOW_MAX[level] ?? 0, Math.max(SNOW_MIN[level] ?? 0, ((SNOW_DENSITY[level] ?? 0) * area) / 1_000_000))
          )
        );

  const flakes = useMemo(() => {
    let seed = 99;
    const next = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    return Array.from({ length: count }, () => ({
      size: 2.5 + next() * 4.5,
      left: next() * 100,
      duration: 9 + next() * 12,
      delay: -next() * 21,
      drift: next() * 60 - 30
    }));
  }, [count]);

  return (
    <div aria-hidden className="holiday-snow pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {flakes.map((flake, index) => (
        <span
          key={index}
          // Ljust läge: vit flinga med tunn blågrå kant så att den syns mot sandbakgrunden.
          className="holiday-flake absolute -top-3 rounded-full bg-white shadow-[0_0_0_1px_rgba(120,148,168,0.5)] dark:bg-white/85 dark:shadow-none"
          style={
            {
              left: `${flake.left}%`,
              width: flake.size,
              height: flake.size,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              "--holiday-drift": `${flake.drift}px`
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

// Snötäcke som växer längst ned ju längre sidan står öppen: snabbt i början och
// sedan allt långsammare (≈ hälften efter 30 min, nästan fullt efter 2 h).
// Maxhöjden beror på nivån och anges i procent av skärmhöjden, så att täcket
// ser lika högt ut på stora och små skärmar. Ligger bakom innehållet, men granen
// står framför.
const DRIFT_MAX_VH = [0, 3.8, 5.5, 7.5, 9.8];
const DRIFT_ABSOLUTE_MAX_VH = 30;
const DRIFT_TIME_CONSTANT_MS = 45 * 60_000;

export function snowDriftFraction(elapsedMs: number) {
  return 1 - Math.exp(-Math.max(0, elapsedMs) / DRIFT_TIME_CONSTANT_MS);
}

// Kuperad överkant, samma form varje gång (viewBox 0 0 1000 100).
function driftPath(seed: number, base: number, amplitude: number) {
  let state = seed;
  const next = () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
  const waves = Array.from({ length: 4 }, (_, index) => ({
    frequency: (index + 1) * (1.5 + next() * 1.5),
    phase: next() * Math.PI * 2,
    weight: 1 / (index + 1)
  }));
  const total = waves.reduce((sum, wave) => sum + wave.weight, 0);
  let path = "M0 100";
  for (let x = 0; x <= 1000; x += 10) {
    const t = x / 1000;
    const noise = waves.reduce((sum, wave) => sum + wave.weight * Math.sin(t * Math.PI * 2 * wave.frequency + wave.phase), 0) / total;
    path += ` L${x} ${(base - noise * amplitude).toFixed(1)}`;
  }
  return `${path} L1000 100 Z`;
}

// `percent` är mängden från adminpanelen (100 = standard).
function SnowDrift({ level, now, since, percent }: { level: number; now: number; since: number; percent: number }) {
  const maxVh = Math.min(DRIFT_ABSOLUTE_MAX_VH, ((DRIFT_MAX_VH[level] ?? 0) * Math.max(0, percent)) / 100);
  const height = `${(maxVh * snowDriftFraction(now - since)).toFixed(2)}vh`;
  const back = useMemo(() => driftPath(11, 30, 22), []);
  const front = useMemo(() => driftPath(23, 44, 26), []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 bottom-0 -z-10 transition-[height] duration-[3000ms] ease-out"
      style={{ height }}
    >
      <svg className="h-full w-full" viewBox="0 0 1000 100" preserveAspectRatio="none">
        {/* Ljust läge: blågrå skugga bakom och tydlig kant så att vit snö syns mot sandbakgrunden. */}
        <path d={back} className="fill-[#c7d5e0] dark:fill-[#94a3b8]/45" />
        <path
          d={front}
          className="fill-white stroke-[#9fb3c3] dark:fill-[#e2e8f0]/85 dark:stroke-transparent"
          strokeWidth={1.5}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
    </div>
  );
}

// Snö, snötäcke, gran och förhandsvisningsbanner. Ligger i rotlayouten.
export function HolidayLayer() {
  const holiday = useHoliday();
  const active = useActiveHoliday();
  const level = active?.state.level ?? null;
  const treeMarkup = useMemo(() => (level ? treeSvg(level) : ""), [level]);

  return (
    <>
      {active?.settings.snow && active.settings.snowfallPercent > 0 ? (
        <Snow level={active.state.level} percent={active.settings.snowfallPercent} />
      ) : null}
      {active?.settings.snow && active.settings.snowDriftPercent > 0 && active.now !== null && active.snowSince !== null ? (
        <SnowDrift
          level={active.state.level}
          now={active.now}
          since={active.snowSince}
          percent={active.settings.snowDriftPercent}
        />
      ) : null}
      {active?.settings.tree ? (
        <svg
          aria-hidden
          // Storleken följer skärmen (≈11 % av bredden, högst ≈ en tredjedel av höjden)
          // inom 9–20rem, så att granen inte ser liten ut på stora skärmar.
          className="pointer-events-none fixed bottom-0 right-20 z-30 hidden md:block"
          style={{ width: "clamp(9rem, min(11vw, 24vh), 20rem)" }}
          viewBox="0 -8 160 228"
          dangerouslySetInnerHTML={{ __html: treeMarkup }}
        />
      ) : null}
      {holiday?.preview ? (
        <div className="fixed left-1/2 top-3 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-900 shadow-panel dark:border-amber-900/60 dark:bg-amber-950/80 dark:text-amber-200">
          Förhandsvisar julpynt: {holiday.preview.day}/{holiday.preview.month}
          <button
            type="button"
            onClick={() => holiday.setPreview(null)}
            className="font-semibold underline hover:no-underline"
          >
            Avsluta
          </button>
        </div>
      ) : null}
    </>
  );
}

// Barrgirlang runt sidhuvudet. Läggs inuti ett element med `position: relative`
// och följer dess storlek och hörnradie.
export function HeaderGarland({ radius = 32 }: { radius?: number }) {
  const active = useActiveHoliday();
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const enabled = Boolean(active?.settings.garland);

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!enabled || !parent) return;
    const measure = () => setSize({ width: parent.offsetWidth, height: parent.offsetHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [enabled]);

  const level = active?.state.level ?? 1;
  const markup = useMemo(
    () => (size ? garlandSvg(size.width, size.height, radius, level) : ""),
    [size, radius, level]
  );

  if (!enabled) return null;
  const pad = 18;
  return (
    <svg
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute z-10 overflow-visible"
      style={{ left: -pad, top: -pad }}
      width={size ? size.width + pad * 2 : 0}
      height={size ? size.height + pad * 2 : 0}
      viewBox={size ? `${-pad} ${-pad} ${size.width + pad * 2} ${size.height + pad * 2}` : undefined}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function HolidayCountdown({ className }: { className?: string }) {
  const active = useActiveHoliday();
  if (!active?.settings.countdown) return null;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-teal/10 px-3 py-1 text-xs font-semibold text-teal dark:bg-teal/20",
        className
      )}
    >
      {countdownText(active.state.daysToEve)}
    </span>
  );
}
