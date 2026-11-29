"use client";

import { useMemo, useState } from "react";
import { RotationBoard } from "@/components/rotation-board";
import type { DebugDepartment } from "@/components/debug/live-debugger";
import { cn } from "@/lib/utils";

const button =
  "rounded-2xl border border-stone-300 px-3 py-2 text-sm font-semibold hover:border-teal hover:text-teal disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#475569] dark:text-stone-200";
const primaryButton =
  "rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal dark:bg-teal dark:hover:bg-[#3d9298]";

// Spela upp tavlans animationer för hand: slumpen, byten och rast.
export function AnimationPlayground({ departments }: { departments: DebugDepartment[] }) {
  const [departmentId, setDepartmentId] = useState(departments[0]?.id ?? "");
  const department = departments.find((item) => item.id === departmentId) ?? departments[0];
  const [step, setStep] = useState(0);
  const [revealKey, setRevealKey] = useState(0);
  const [onBreak, setOnBreak] = useState(false);
  const [showNext, setShowNext] = useState(true);

  // Aktiva zoner, fyllda med personer från avdelningens första skift (eller exempelnamn).
  const assignments = useMemo(() => {
    const zones = (department?.zones ?? []).filter((zone) => zone.active).sort((a, b) => a.orderIndex - b.orderIndex);
    const names = department?.groups.flatMap((group) => group.people.map((person) => person.name)) ?? [];
    return zones.map((zone, index) => ({
      id: zone.id,
      zoneIndex: index + 1,
      zone: { name: zone.name },
      person: { name: names[index] ?? `Person ${index + 1}` }
    }));
  }, [department]);

  if (!department || assignments.length === 0) {
    return <p className="text-sm text-stone-500">Det finns ingen avdelning med aktiva zoner att visa.</p>;
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 p-4 dark:border-[#334155]">
        <select
          value={department.id}
          aria-label="Avdelning"
          className="w-auto"
          onChange={(event) => {
            setDepartmentId(event.target.value);
            setStep(0);
            setRevealKey((key) => key + 1);
          }}
        >
          {departments.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={primaryButton}
          onClick={() => {
            setStep(0);
            setRevealKey((key) => key + 1);
          }}
        >
          Spela slumpanimation
        </button>
        <button type="button" className={primaryButton} onClick={() => setStep((current) => current + 1)}>
          Nästa byte ▶
        </button>
        <button type="button" className={button} onClick={() => setStep((current) => current + 3)}>
          Hoppa 3 byten
        </button>
        <button
          type="button"
          aria-pressed={onBreak}
          className={cn(button, onBreak && "border-amber-400 text-amber-700 dark:text-amber-400")}
          onClick={() => setOnBreak((current) => !current)}
        >
          Rast {onBreak ? "på" : "av"}
        </button>
        <button
          type="button"
          aria-pressed={showNext}
          className={button}
          onClick={() => setShowNext((current) => !current)}
        >
          &quot;Nästa:&quot; {showNext ? "visas" : "dold"}
        </button>
        <span className="text-sm text-stone-500">Steg {step}</span>
      </section>

      <RotationBoard
        key={revealKey}
        revealKey={revealKey}
        assignments={assignments}
        step={step}
        dimmed={onBreak}
        showNext={showNext && !onBreak}
        status={
          onBreak ? (
            <div className="rounded-[1.75rem] bg-amber-100 px-5 py-4 text-2xl font-semibold text-amber-950 dark:bg-amber-950/50 dark:text-amber-200">
              Rast (förhandsvisning)
            </div>
          ) : null
        }
      />
    </div>
  );
}
