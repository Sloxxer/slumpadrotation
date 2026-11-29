"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LiveStatus, RotationBoard, useLiveState, type BoardAssignment } from "@/components/rotation-board";
import {
  buildLiveSchedule,
  formatClock,
  formatDateTime,
  fromLocalInputValue,
  toLocalInputValue,
  type LiveMode,
  type LiveSchedule,
  type ScheduleInput
} from "@/lib/live-rotation";
import { generateRotation, type GeneratedRotation, type PreviousRotation } from "@/lib/rotation";
import { cn } from "@/lib/utils";

export type DebugDepartment = {
  id: string;
  name: string;
  liveMode: string;
  rotationIntervalMin: number;
  minPassMin: number;
  zones: Array<{ id: string; name: string; orderIndex: number; active: boolean }>;
  schedules: ScheduleInput[];
  groups: Array<{
    id: string;
    name: string;
    people: Array<{ id: string; name: string; active: boolean }>;
    recentRotations: PreviousRotation[];
  }>;
};

type VirtualRotation = {
  key: number;
  createdAt: number;
  generated: GeneratedRotation;
  assignments: BoardAssignment[];
  liveSchedule: LiveSchedule | null;
};

const SPEEDS = [1, 10, 60, 300] as const;

const button =
  "rounded-2xl border border-stone-300 px-3 py-2 text-sm font-semibold hover:border-teal hover:text-teal disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#475569] dark:text-stone-200";
const primaryButton =
  "rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal dark:hover:bg-[#3d9298]";

// Virtuell klocka: utgår från `base` vid den riktiga tidpunkten `realBase` och
// går `speed` gånger snabbare när den är igång.
function useVirtualClock() {
  const [clock, setClock] = useState<{ base: number; realBase: number; speed: number; running: boolean } | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    setClock({ base: Date.now(), realBase: Date.now(), speed: 1, running: true });
  }, []);

  useEffect(() => {
    if (!clock?.running) return;
    const interval = window.setInterval(() => setTick((tick) => tick + 1), 200);
    return () => window.clearInterval(interval);
  }, [clock?.running]);

  const now = clock ? (clock.running ? clock.base + (Date.now() - clock.realBase) * clock.speed : clock.base) : null;

  const setTime = useCallback(
    (time: number) => setClock((current) => (current ? { ...current, base: time, realBase: Date.now() } : current)),
    []
  );
  const update = useCallback(
    (patch: { speed?: number; running?: boolean }) =>
      setClock((current) => {
        if (!current) return current;
        const currentTime = current.running ? current.base + (Date.now() - current.realBase) * current.speed : current.base;
        return { ...current, ...patch, base: currentTime, realBase: Date.now() };
      }),
    []
  );

  return { now, speed: clock?.speed ?? 1, running: clock?.running ?? false, setTime, update };
}

function toPreviousRotation(generated: GeneratedRotation): PreviousRotation {
  return {
    assignments: generated.assignments.map((assignment) => ({
      personId: assignment.personId,
      zoneIndex: assignment.zoneIndex,
      zone: { id: assignment.zoneId, name: assignment.zoneName }
    })),
    benchedPersonIds: generated.benched.map((person) => person.personId)
  };
}

export function LiveDebugger({ departments }: { departments: DebugDepartment[] }) {
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const department = departments.find((item) => item.id === departmentId) ?? departments[0];
  const [groupId, setGroupId] = useState(department?.groups[0]?.id ?? "");
  const group = department?.groups.find((item) => item.id === groupId) ?? department?.groups[0];

  const [selectedPeople, setSelectedPeople] = useState<string[]>(
    () => group?.people.filter((person) => person.active).map((person) => person.id) ?? []
  );
  const [tempZones, setTempZones] = useState(0);
  const [mode, setMode] = useState<LiveMode>((department?.liveMode as LiveMode) ?? "off");
  const [intervalMin, setIntervalMin] = useState(department?.rotationIntervalMin ?? 20);
  const [minPassMin, setMinPassMin] = useState(department?.minPassMin ?? 5);
  const [error, setError] = useState<string | null>(null);

  // Virtuell historik per skift – börjar med skiftets tre senaste riktiga rotationer.
  const [histories, setHistories] = useState<Record<string, PreviousRotation[]>>({});
  const history = group ? (histories[group.id] ?? group.recentRotations) : [];

  const [rotation, setRotation] = useState<VirtualRotation | null>(null);
  const rotationCounter = useRef(0);
  const clock = useVirtualClock();
  const { segments, liveState } = useLiveState(rotation?.liveSchedule ?? null, clock.now);

  function chooseDepartment(id: string) {
    const next = departments.find((item) => item.id === id);
    setDepartmentId(id);
    setMode((next?.liveMode as LiveMode) ?? "off");
    setIntervalMin(next?.rotationIntervalMin ?? 20);
    setMinPassMin(next?.minPassMin ?? 5);
    chooseGroup(next?.groups[0]?.id ?? "", next);
  }

  function chooseGroup(id: string, inDepartment = department) {
    setGroupId(id);
    const next = inDepartment?.groups.find((item) => item.id === id);
    setSelectedPeople(next?.people.filter((person) => person.active).map((person) => person.id) ?? []);
    setRotation(null);
    setError(null);
  }

  const activeZones = useMemo(
    () => (department?.zones ?? []).filter((zone) => zone.active).sort((a, b) => a.orderIndex - b.orderIndex),
    [department]
  );
  const zoneCount = activeZones.length + tempZones;

  function createRotation() {
    if (!department || !group || clock.now === null) return;
    setError(null);

    const zones = [
      ...activeZones.map((zone, index) => ({ id: zone.id, name: zone.name, orderIndex: index + 1 })),
      ...Array.from({ length: tempZones }, (_, index) => ({
        id: `debug-temp-${rotationCounter.current}-${index}`,
        name: "Tredjeman",
        orderIndex: activeZones.length + index + 1
      }))
    ];
    const people = group.people.filter((person) => selectedPeople.includes(person.id));

    try {
      const generated = generateRotation({ group, zones, people, previousRotations: history.slice(0, 3), iterations: 60 });
      const liveSchedule = buildLiveSchedule({
        mode,
        intervalMin,
        minPassMin,
        schedules: department.schedules,
        now: clock.now
      });

      rotationCounter.current += 1;
      setRotation({
        key: rotationCounter.current,
        createdAt: clock.now,
        generated,
        liveSchedule,
        assignments: generated.assignments.map((assignment) => ({
          id: `${rotationCounter.current}-${assignment.zoneId}`,
          zoneIndex: assignment.zoneIndex,
          zone: { name: assignment.zoneName },
          person: { name: assignment.personName }
        }))
      });
      setHistories((current) => ({ ...current, [group.id]: [toPreviousRotation(generated), ...history].slice(0, 3) }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Kunde inte skapa rotationen.");
    }
  }

  function jumpBefore(kind: "work" | "break") {
    if (clock.now === null) return;
    const now = clock.now;
    const target = segments.find((segment) => segment.startAt > now + 3000 && segment.kind === kind);
    if (target) clock.setTime(target.startAt - 3000);
  }

  if (!department || !group) {
    return <p className="text-sm text-stone-500">Det finns inga avdelningar med skift att testa.</p>;
  }

  const benchedNames = rotation?.generated.benched ?? [];

  return (
    <div className="space-y-5">
      {/* Klocka */}
      <section className="space-y-3 rounded-2xl border border-stone-200 p-4 dark:border-[#334155]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500">Virtuell tid (svensk tid)</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-ink" suppressHydrationWarning>
              {clock.now !== null ? formatDateTime(clock.now) : "–"}
            </p>
          </div>
          <input
            type="datetime-local"
            aria-label="Sätt virtuell tid"
            className="w-auto"
            value={clock.now !== null ? toLocalInputValue(clock.now) : ""}
            onChange={(event) => {
              const time = fromLocalInputValue(event.target.value);
              if (time !== null) clock.setTime(time);
            }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={primaryButton} onClick={() => clock.update({ running: !clock.running })}>
            {clock.running ? "⏸ Pausa" : "▶ Spela"}
          </button>
          <div className="flex overflow-hidden rounded-2xl border border-stone-300 dark:border-[#475569]">
            {SPEEDS.map((speed) => (
              <button
                key={speed}
                type="button"
                onClick={() => clock.update({ speed })}
                className={cn(
                  "px-3 py-2 text-sm font-semibold",
                  clock.speed === speed ? "bg-teal text-white" : "hover:text-teal dark:text-stone-200"
                )}
              >
                {speed}×
              </button>
            ))}
          </div>
          <button type="button" className={button} onClick={() => clock.now !== null && clock.setTime(clock.now + 60_000)}>
            +1 min
          </button>
          <button type="button" className={button} onClick={() => clock.now !== null && clock.setTime(clock.now + 600_000)}>
            +10 min
          </button>
          <button type="button" className={button} disabled={!rotation?.liveSchedule} onClick={() => jumpBefore("work")}>
            Strax före nästa byte
          </button>
          <button type="button" className={button} disabled={!rotation?.liveSchedule} onClick={() => jumpBefore("break")}>
            Strax före nästa rast
          </button>
          <button type="button" className={button} onClick={() => clock.setTime(Date.now())}>
            Riktig tid
          </button>
        </div>
      </section>

      {/* Inställningar för testrotationen */}
      <section className="space-y-4 rounded-2xl border border-stone-200 p-4 dark:border-[#334155]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-sm font-medium text-ink">
            Avdelning
            <select value={department.id} onChange={(event) => chooseDepartment(event.target.value)}>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-ink">
            Skift
            <select value={group.id} onChange={(event) => chooseGroup(event.target.value)}>
              {department.groups.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-ink">
            Live-läge (bara test)
            <select value={mode} onChange={(event) => setMode(event.target.value as LiveMode)}>
              <option value="off">Av</option>
              <option value="schedule">Enligt schema</option>
              <option value="continuous">Utan raster</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium text-ink">
            Byte var (min)
            <input type="number" min={1} max={240} value={intervalMin} onChange={(event) => setIntervalMin(Number(event.target.value) || 1)} />
          </label>
          <label className="space-y-1 text-sm font-medium text-ink">
            Minsta pass (min)
            <input type="number" min={0} max={60} value={minPassMin} onChange={(event) => setMinPassMin(Number(event.target.value) || 0)} />
          </label>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-ink">
            Personer på plats ({selectedPeople.length}) • {zoneCount} zoner
            {selectedPeople.length > zoneCount ? ` • ${selectedPeople.length - zoneCount} hamnar utanför` : ""}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {group.people.map((person) => {
              const selected = selectedPeople.includes(person.id);
              return (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    setSelectedPeople((current) =>
                      selected ? current.filter((id) => id !== person.id) : [...current, person.id]
                    )
                  }
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-sm",
                    selected
                      ? "border-teal bg-teal/10 font-semibold text-ink"
                      : "border-stone-300 text-stone-500 dark:border-[#475569]"
                  )}
                >
                  {person.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            Tillfälliga tredjeman
            <input
              type="number"
              min={0}
              max={5}
              value={tempZones}
              onChange={(event) => setTempZones(Math.max(0, Math.min(5, Number(event.target.value) || 0)))}
              className="w-20"
            />
          </label>
          <button
            type="button"
            className={primaryButton}
            onClick={createRotation}
            disabled={clock.now === null || selectedPeople.length < zoneCount || zoneCount === 0}
          >
            Skapa rotation vid virtuell tid
          </button>
          <span className="text-sm text-stone-500">
            Virtuell historik: {history.length} rotationer{" "}
            <button
              type="button"
              className="font-medium text-teal hover:underline"
              onClick={() => setHistories((current) => ({ ...current, [group.id]: group.recentRotations }))}
            >
              Återställ till riktig historik
            </button>
          </span>
        </div>
        {selectedPeople.length < zoneCount ? (
          <p className="text-sm text-red-600 dark:text-red-400">Välj minst {zoneCount} personer för att fylla alla zoner.</p>
        ) : null}
        {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
        <p className="text-xs text-stone-500">
          Inget sparas: rotationen räknas fram i webbläsaren med samma algoritm som på riktigt, och historik och
          inställningar i databasen påverkas inte.
        </p>
      </section>

      {/* Tavlan – samma vy som i resultatfönstret */}
      {rotation ? (
        <div className="space-y-5">
          <RotationBoard
            key={rotation.key}
            revealKey={rotation.key}
            assignments={rotation.assignments}
            step={rotation.liveSchedule ? (liveState?.step ?? null) : 0}
            dimmed={liveState?.phase === "break"}
            showNext={liveState?.phase === "work" && liveState.next !== null}
            unassignedPeople={benchedNames.map((person) => ({ id: person.personId, name: person.personName }))}
            status={
              rotation.liveSchedule && liveState && clock.now !== null ? (
                <LiveStatus state={liveState} now={clock.now} schedule={rotation.liveSchedule} />
              ) : null
            }
          />

          {/* Debuginfo */}
          <section className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-2xl border border-stone-200 p-4 text-sm dark:border-[#334155]">
              <h3 className="font-semibold text-ink">Schema</h3>
              <p className="text-stone-600 dark:text-stone-300">
                Skapad {formatDateTime(rotation.createdAt)} •{" "}
                {!rotation.liveSchedule
                  ? "Live-läge av"
                  : rotation.liveSchedule.mode === "schedule"
                    ? `Schema: ${rotation.liveSchedule.scheduleName} ${formatClock(rotation.liveSchedule.startAt)}–${formatClock(rotation.liveSchedule.endAt)}`
                    : `Utan raster, byte var ${rotation.liveSchedule.intervalMin}:e minut${rotation.liveSchedule.fallback ? " (inget schema passade tiden)" : ""}`}
                {liveState ? ` • Steg ${liveState.step} (${liveState.phase})` : ""}
              </p>
              {rotation.liveSchedule ? (
                <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                  {segments.map((segment) => {
                    const current = clock.now !== null && clock.now >= segment.startAt && clock.now < segment.endAt;
                    const minutes = Math.round((segment.endAt - segment.startAt) / 60_000);
                    return (
                      <button
                        key={segment.startAt}
                        type="button"
                        title="Hoppa hit (3 s före)"
                        onClick={() => clock.setTime(segment.startAt - 3000)}
                        className={cn(
                          "rounded-lg px-2 py-1 text-xs tabular-nums",
                          current && "ring-2 ring-teal",
                          segment.kind === "break"
                            ? "bg-amber-100 font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-300"
                            : "bg-stone-100 text-stone-600 dark:bg-[#0f172a] dark:text-stone-300"
                        )}
                      >
                        {formatClock(segment.startAt)}
                        {segment.kind === "break"
                          ? ` ${segment.label} ${minutes} min`
                          : minutes !== rotation.liveSchedule!.intervalMin
                            ? ` (${minutes} min)`
                            : ""}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            <div className="space-y-3 rounded-2xl border border-stone-200 p-4 text-sm dark:border-[#334155]">
              <h3 className="font-semibold text-ink">
                Slumpen • poäng {rotation.generated.score} {rotation.generated.score === 0 ? "(perfekt)" : ""}
              </h3>
              <ul className="space-y-1 text-stone-600 dark:text-stone-300">
                {rotation.generated.assignments.map((assignment) => (
                  <li key={assignment.zoneId}>
                    <span className="font-medium text-ink">{assignment.zoneName}:</span> {assignment.personName}
                    {assignment.repeatedZone ? (
                      <span className="ml-2 text-amber-700 dark:text-amber-400">samma zon som nyligen</span>
                    ) : null}
                    {assignment.repeatedFrontNeighbor ? (
                      <span className="ml-2 text-amber-700 dark:text-amber-400">samma granne som nyligen</span>
                    ) : null}
                  </li>
                ))}
                {benchedNames.map((person) => (
                  <li key={person.personId}>
                    <span className="font-medium text-ink">Utanför:</span> {person.personName}
                    {person.previousBenchCount > 0 ? (
                      <span className="ml-2 text-amber-700 dark:text-amber-400">
                        stod utanför i {person.previousBenchCount} av de senaste rotationerna
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      ) : (
        <p className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500 dark:border-[#475569]">
          Ställ in tiden och tryck &quot;Skapa rotation vid virtuell tid&quot;.
        </p>
      )}
    </div>
  );
}
