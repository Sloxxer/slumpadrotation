"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  buildSegments,
  formatClock,
  getLiveState,
  personIndexAt,
  type LiveSchedule,
  type LiveState
} from "@/lib/live-rotation";
import { cn } from "@/lib/utils";

// Tavlan med zonkort som visas i resultatfönstret. Utbruten hit så att
// debugpanelen kan visa exakt samma vy med en virtuell klocka.

export type BoardAssignment = {
  id?: string;
  zoneIndex: number;
  zone: { name: string };
  person: { name: string };
};

const ROW_HEIGHT = 48;
const FILLER_COUNT = 24;
const ROLL_DURATION_MS = 1400;
const COLUMN_STAGGER_MS = 150;
const MOVE_DURATION_MS = 900;
const MOVE_STAGGER_MS = 70;

function NameReel({
  finalName,
  pool,
  animate,
  delayMs
}: {
  finalName: string;
  pool: string[];
  animate: boolean;
  delayMs: number;
}) {
  const shouldRoll = animate && pool.length > 0;

  // Rullen av slumpade namn byggs först i webbläsaren – slumpas den redan vid
  // serverrenderingen blir namnen olika på server och klient (hydreringsfel).
  const [reel, setReel] = useState<string[] | null>(null);
  const [rolling, setRolling] = useState(false);

  useEffect(() => {
    if (!shouldRoll) return;
    const fillers = Array.from(
      { length: FILLER_COUNT },
      () => pool[Math.floor(Math.random() * pool.length)] ?? finalName
    );
    setReel([...fillers, finalName]);
    setRolling(false);
    // Liten fördröjning så att utgångsläget (translateY 0) hinner målas innan
    // transitionen startar – annars hoppar rullen direkt till slutet.
    const id = window.setTimeout(() => setRolling(true), 40);
    return () => window.clearTimeout(id);
  }, [shouldRoll, finalName, pool]);

  const names = shouldRoll && reel ? reel : [finalName];
  const translateY = rolling ? -(names.length - 1) * ROW_HEIGHT : 0;

  return (
    <div
      className="mt-4 overflow-hidden"
      // Dolt tills rullen är byggd så att slutnamnet inte syns innan den börjar snurra.
      style={{ height: ROW_HEIGHT, opacity: shouldRoll && !reel ? 0 : 1 }}
    >
      <div
        style={{
          transform: `translateY(${translateY}px)`,
          transition:
            shouldRoll && rolling
              ? `transform ${ROLL_DURATION_MS}ms cubic-bezier(0.16, 1, 0.3, 1) ${delayMs}ms`
              : "none"
        }}
      >
        {names.map((name, index) => (
          <div
            key={`${index}-${name}`}
            className="flex items-center justify-center px-1"
            style={{ height: ROW_HEIGHT }}
          >
            <span className="truncate text-2xl font-medium leading-tight text-ink">{name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// Vid ett zonbyte glider förra personen ut åt höger (mot nästa zon) medan den
// som kommer från zonen före glider in från vänster – som ett löpband.
function MovingName({ name, previousName, delayMs }: { name: string; previousName: string; delayMs: number }) {
  return (
    // Båda namnen ligger i samma rutnätscell så att rutan blir lika bred som det
    // längsta namnet (som slot-rullen) och inget klipps när de glider.
    <div className="mt-4 grid overflow-hidden" style={{ height: ROW_HEIGHT }}>
      <div
        className="zone-name-in flex items-center justify-center px-1 [grid-area:1/1]"
        style={{ animationDuration: `${MOVE_DURATION_MS}ms`, animationDelay: `${delayMs + 120}ms` }}
      >
        <span className="whitespace-nowrap text-2xl font-medium leading-tight text-ink">{name}</span>
      </div>
      <div
        aria-hidden
        className="zone-name-out flex items-center justify-center px-1 [grid-area:1/1]"
        style={{ animationDuration: `${MOVE_DURATION_MS}ms`, animationDelay: `${delayMs}ms` }}
      >
        <span className="whitespace-nowrap text-2xl font-medium leading-tight text-ink">{previousName}</span>
      </div>
    </div>
  );
}

export function formatCountdown(ms: number) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mmss = `${String(minutes).padStart(hours > 0 ? 2 : 1, "0")}:${String(seconds).padStart(2, "0")}`;
  return hours > 0 ? `${hours}:${mmss}` : mmss;
}

// Var i schemat rotationen är vid tidpunkten `now` (null = okänt ännu).
export function useLiveState(liveSchedule: LiveSchedule | null, now: number | null) {
  const segments = useMemo(() => (liveSchedule ? buildSegments(liveSchedule) : []), [liveSchedule]);
  const liveState = liveSchedule && now !== null ? getLiveState(liveSchedule, segments, now) : null;
  return { segments, liveState };
}

export function LiveStatus({ state, now, schedule }: { state: LiveState; now: number; schedule: LiveSchedule }) {
  const nextBreak = schedule.breaks.find((item) => item.startAt > now);

  let headline: string;
  let detail: string | null = null;
  let countdownTo: number | null = null;

  if (state.phase === "before") {
    headline = `Rotationen startar kl ${formatClock(state.next.startAt)}`;
    countdownTo = state.next.startAt;
  } else if (state.phase === "break") {
    headline = `${state.segment.label} till kl ${formatClock(state.segment.endAt)}`;
    detail = "Zonerna nedan gäller efter rasten.";
    countdownTo = state.segment.endAt;
  } else if (state.phase === "work") {
    countdownTo = state.segment.endAt;
    if (!state.next) {
      headline = `Skiftet slutar kl ${formatClock(state.segment.endAt)}`;
    } else if (state.next.kind === "break") {
      headline = `${state.next.label} kl ${formatClock(state.next.startAt)}`;
    } else {
      headline = `Nästa byte kl ${formatClock(state.next.startAt)}`;
    }
  } else {
    headline = "Skiftet är slut";
  }

  const scheduleLabel =
    schedule.mode === "schedule"
      ? `${schedule.scheduleName} ${formatClock(schedule.startAt)}–${formatClock(schedule.endAt)}`
      : `Byte var ${schedule.intervalMin}:e minut${schedule.fallback ? " (inget schema passade tiden)" : ""}`;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-4 rounded-[1.75rem] px-5 py-4",
        state.phase === "break"
          ? "bg-amber-100 text-amber-950 dark:bg-amber-950/50 dark:text-amber-200"
          : "bg-teal/10 text-ink dark:bg-teal/20"
      )}
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-70">Live • {scheduleLabel}</p>
        <p className="mt-1 text-2xl font-semibold md:text-3xl">{headline}</p>
        {detail ? <p className="mt-1 text-sm opacity-80">{detail}</p> : null}
        {state.phase !== "break" && state.phase !== "ended" && nextBreak && state.next?.kind !== "break" ? (
          <p className="mt-1 text-sm opacity-70">
            Nästa rast: {nextBreak.label} kl {formatClock(nextBreak.startAt)}
          </p>
        ) : null}
      </div>
      {countdownTo !== null ? (
        <p className="text-4xl font-semibold tabular-nums md:text-5xl" aria-label="Tid kvar">
          {formatCountdown(countdownTo - now)}
        </p>
      ) : null}
    </div>
  );
}

export function RotationBoard({
  assignments,
  step,
  dimmed = false,
  showNext = false,
  animate = true,
  revealKey = "",
  unassignedPeople = [],
  status
}: {
  assignments: BoardAssignment[];
  // Antal byten sedan start. null = okänt ännu (t.ex. före första klocktick).
  step: number | null;
  dimmed?: boolean;
  showNext?: boolean;
  // Slot-animation när tavlan visas första gången.
  animate?: boolean;
  // Byt värde för att spela upp slot-animationen igen från början.
  revealKey?: string | number;
  unassignedPeople?: Array<{ id: string; name: string }>;
  status?: ReactNode;
}) {
  const orderedAssignments = useMemo(
    () => [...assignments].sort((left, right) => left.zoneIndex - right.zoneIndex),
    [assignments]
  );
  const pool = useMemo(() => orderedAssignments.map((assignment) => assignment.person.name), [orderedAssignments]);
  const zoneCount = orderedAssignments.length;
  const currentStep = step ?? 0;

  // Första visningen använder slot-animationen (själva slumpen). Vid varje byte
  // därefter glider namnen i stället vidare till nästa zon.
  const moveRef = useRef<{ step: number | null; previous: number | null; revealKey: string | number }>({
    step: null,
    previous: null,
    revealKey
  });
  if (moveRef.current.revealKey !== revealKey) {
    moveRef.current = { step: null, previous: null, revealKey };
  }
  if (step !== null) {
    if (moveRef.current.step === null) moveRef.current = { ...moveRef.current, step, previous: null };
    else if (moveRef.current.step !== step) moveRef.current = { ...moveRef.current, step, previous: moveRef.current.step };
  }
  const previousStep = moveRef.current.previous;

  return (
    <>
      {status}

      <div className="rounded-[1.75rem] border border-stone-200 bg-stone-50 p-5 dark:border-[#334155] dark:bg-[#0f172a] md:p-6">
        <div className="w-full">
          <div
            className="grid w-full gap-4 md:gap-5"
            style={{ gridTemplateColumns: `repeat(${zoneCount}, minmax(0, 1fr))` }}
          >
            {orderedAssignments.map((assignment, index) => {
              const current = orderedAssignments[personIndexAt(index, currentStep, zoneCount)];
              const next = orderedAssignments[personIndexAt(index, currentStep + 1, zoneCount)];

              return (
                <div
                  key={assignment.id ?? `${assignment.zoneIndex}-${assignment.zone.name}`}
                  className={cn(
                    "relative flex min-w-0 flex-col items-center justify-center rounded-[1.75rem] border border-stone-200 bg-white px-5 py-8 text-center transition-opacity dark:border-[#334155] dark:bg-[#1e293b]",
                    dimmed && "opacity-70"
                  )}
                  style={{ minHeight: 180 }}
                >
                  {previousStep !== null ? (
                    <span
                      key={`pulse-${currentStep}`}
                      aria-hidden
                      className="zone-card-pulse pointer-events-none absolute inset-0 rounded-[1.75rem]"
                      style={{ animationDelay: `${index * MOVE_STAGGER_MS}ms` }}
                    />
                  ) : null}
                  <p className="text-xl font-semibold leading-tight text-ink">{assignment.zone.name}</p>
                  {previousStep !== null ? (
                    <MovingName
                      key={`${revealKey}-${index}-${currentStep}`}
                      name={current.person.name}
                      previousName={orderedAssignments[personIndexAt(index, previousStep, zoneCount)].person.name}
                      delayMs={index * MOVE_STAGGER_MS}
                    />
                  ) : (
                    <NameReel
                      key={`${revealKey}-${index}-${currentStep}`}
                      finalName={current.person.name}
                      pool={pool}
                      animate={animate}
                      delayMs={index * COLUMN_STAGGER_MS}
                    />
                  )}
                  {showNext && zoneCount > 1 ? (
                    <p className="mt-2 truncate text-sm text-stone-500">Nästa: {next.person.name}</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {unassignedPeople.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Utanför rotation</p>
          <div className="flex flex-wrap gap-2">
            {unassignedPeople.map((person) => (
              <span
                key={person.id}
                className="rounded-2xl border border-stone-200 bg-stone-50 px-4 py-2 text-sm font-medium text-stone-600 dark:border-[#334155] dark:bg-[#0f172a] dark:text-stone-400"
              >
                {person.name}
              </span>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
