"use client";

import { snowDriftFraction, useHoliday } from "@/components/holiday";
import { countdownText, holidayStateAt, stockholmDate } from "@/lib/holiday";

// Dagar som går att förhandsvisa: 1 dec – 6 jan.
const DATES = [
  ...Array.from({ length: 31 }, (_, index) => ({ month: 12, day: index + 1 })),
  ...Array.from({ length: 6 }, (_, index) => ({ month: 1, day: index + 1 }))
];

const button =
  "rounded-2xl border border-stone-300 px-3 py-2 text-sm font-semibold hover:border-teal hover:text-teal dark:border-[#475569] dark:text-stone-200";

export function HolidayPreview() {
  const holiday = useHoliday();
  if (!holiday) return null;

  const { settings, preview, setPreview, now, snowSince, setSnowSince } = holiday;
  const snowMinutes = now !== null && snowSince !== null ? Math.max(0, Math.round((now - snowSince) / 60_000)) : null;
  const index = preview ? Math.max(0, DATES.findIndex((date) => date.month === preview.month && date.day === preview.day)) : -1;
  const shown = preview;
  const year = stockholmDate(Date.now()).year;
  const state = shown ? holidayStateAt(settings, { year, ...shown }, true) : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-stone-500">Datum</span>
        <input
          type="range"
          min={0}
          max={DATES.length - 1}
          step={1}
          value={index >= 0 ? index : 20}
          aria-label="Förhandsvisa datum"
          onChange={(event) => setPreview(DATES[Number(event.target.value)])}
          className="min-w-[220px] flex-1"
        />
        <span className="min-w-[120px] text-sm font-semibold text-ink">
          {shown ? `${shown.day} ${shown.month === 12 ? "december" : "januari"}` : "Ingen förhandsvisning"}
        </span>
      </div>

      <div className="flex flex-wrap gap-2">
        {[1, settings.level2Day, settings.level3Day, settings.level4Day, 24].map((day, levelIndex) => (
          <button key={`${day}-${levelIndex}`} type="button" className={button} onClick={() => setPreview({ month: 12, day })}>
            {levelIndex === 4 ? "Julafton" : `Nivå ${levelIndex + 1}`} ({day} dec)
          </button>
        ))}
        <button type="button" className={button} onClick={() => setPreview({ month: 1, day: 2 })}>
          Efter jul (2 jan)
        </button>
        {preview ? (
          <button type="button" className={button} onClick={() => setPreview(null)}>
            Avsluta förhandsvisning
          </button>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-ink">
          Snötäcke{" "}
          <span className="font-normal text-stone-500">
            {snowMinutes !== null
              ? `– har legat i ${snowMinutes} min (${Math.round(snowDriftFraction(snowMinutes * 60_000) * 100)} % av maxhöjden)`
              : ""}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["Börja om", 0],
              ["Som efter 10 min", 10],
              ["Som efter 30 min", 30],
              ["Som efter 2 timmar", 120]
            ] as const
          ).map(([label, minutes]) => (
            <button key={label} type="button" className={button} onClick={() => setSnowSince(Date.now() - minutes * 60_000)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-stone-700 dark:text-stone-300">
        {state
          ? `Visar nivå ${state.level} • ${countdownText(state.daysToEve)}. Förhandsvisningen gäller alla sidor i den här fliken tills du avslutar den.`
          : "Välj ett datum för att se pyntet på hela sidan. Förhandsvisningen visar pyntet även om det är avstängt eller utanför perioden, men delar som är avstängda i adminpanelen (snö, girlang, gran, nedräkning) visas inte."}
      </p>
    </div>
  );
}
