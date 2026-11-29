"use client";

import { useState } from "react";
import { generateRotation, type GeneratedRotation, type PreviousRotation } from "@/lib/rotation";
import { Panel } from "@/components/cards";

type SimPerson = { id: string; name: string; active?: boolean };
type SimZone = { id: string; name: string; orderIndex: number; active?: boolean };
type SimGroup = { id: string; name: string; people: SimPerson[] };
type SimDepartment = {
  id: string;
  name: string;
  zones: SimZone[];
  groups: SimGroup[];
};

type PersonStat = {
  name: string;
  assigned: number;
  zoneRepetitions: number;
  neighborRepetitions: number;
  benched: number;
  benchedTwiceInRow: number;
  zoneDistribution: Record<string, number>;
};

type SimulationResult = {
  iterations: number;
  tempZoneCount: number;
  personStats: Record<string, PersonStat>;
  zones: SimZone[];
  scoreStats: { min: number; max: number; avg: number; zeroCount: number };
};

function toPreviousRotation(result: GeneratedRotation): PreviousRotation {
  return {
    assignments: result.assignments.map((a) => ({
      personId: a.personId,
      zoneIndex: a.zoneIndex,
      zone: { id: a.zoneId, name: a.zoneName }
    })),
    benchedPersonIds: result.benched.map((person) => person.personId)
  };
}

// Alla tillfälliga tredjeman-zoner samlas i en kolumn i zonfördelningen.
const TEMP_ZONE_KEY = "temp";

function runSimulation(
  group: SimGroup,
  people: SimPerson[],
  selectedZones: SimZone[],
  tempZoneCount: number,
  iterations: number
): SimulationResult {
  // Zonerna numreras om i vald ordning; tillfälliga tredjeman läggs sist.
  const zones = selectedZones.map((zone, index) => ({ ...zone, orderIndex: index + 1 }));
  const reportZones: SimZone[] =
    tempZoneCount > 0
      ? [...zones, { id: TEMP_ZONE_KEY, name: `Tillfällig tredjeman (${tempZoneCount})`, orderIndex: zones.length + 1 }]
      : zones;

  const personStats: Record<string, PersonStat> = {};
  for (const person of people) {
    personStats[person.id] = {
      name: person.name,
      assigned: 0,
      zoneRepetitions: 0,
      neighborRepetitions: 0,
      benched: 0,
      benchedTwiceInRow: 0,
      zoneDistribution: Object.fromEntries(reportZones.map((z) => [z.id, 0]))
    };
  }

  const scores = { min: Infinity, max: 0, total: 0, zeroCount: 0 };
  let history: PreviousRotation[] = [];
  let previousBenched = new Set<string>();

  for (let i = 0; i < iterations; i++) {
    // Tillfälliga zoner får nytt id varje gång – precis som i verkligheten.
    const tempZones = Array.from({ length: tempZoneCount }, (_, index) => ({
      id: `sim-temp-${i}-${index}`,
      name: "Tredjeman",
      orderIndex: zones.length + index + 1
    }));
    const result = generateRotation({
      group,
      zones: [...zones, ...tempZones],
      people,
      previousRotations: history,
      iterations: 20
    });

    scores.min = Math.min(scores.min, result.score);
    scores.max = Math.max(scores.max, result.score);
    scores.total += result.score;
    if (result.score === 0) scores.zeroCount++;

    for (const a of result.assignments) {
      const stat = personStats[a.personId];
      if (!stat) continue;
      stat.assigned++;
      const key = a.zoneId.startsWith("sim-temp-") ? TEMP_ZONE_KEY : a.zoneId;
      stat.zoneDistribution[key] = (stat.zoneDistribution[key] ?? 0) + 1;
      if (a.repeatedZone) stat.zoneRepetitions++;
      if (a.repeatedFrontNeighbor) stat.neighborRepetitions++;
    }

    for (const person of result.benched) {
      const stat = personStats[person.personId];
      if (!stat) continue;
      stat.benched++;
      if (previousBenched.has(person.personId)) stat.benchedTwiceInRow++;
    }
    previousBenched = new Set(result.benched.map((person) => person.personId));

    // Samma historik som i verkligheten: de tre senaste rotationerna.
    history = [toPreviousRotation(result), ...history].slice(0, 3);
  }

  return {
    iterations,
    tempZoneCount,
    personStats,
    zones: reportZones,
    scoreStats: {
      min: scores.min === Infinity ? 0 : scores.min,
      max: scores.max,
      avg: Math.round((scores.total / iterations) * 10) / 10,
      zeroCount: scores.zeroCount
    }
  };
}

function pct(value: number, total: number) {
  if (total === 0) return "–";
  return `${Math.round((value / total) * 100)}%`;
}

function ScoreCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-sand p-4">
      <p className="text-xs uppercase tracking-[0.18em] text-stone-500 dark:text-stone-400">{label}</p>
      <p className="mt-2 text-3xl font-semibold text-ink">{value}</p>
      {sub && <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">{sub}</p>}
    </div>
  );
}

function ResultsPanel({ result }: { result: SimulationResult }) {
  const people = Object.entries(result.personStats).sort((a, b) =>
    a[1].name.localeCompare(b[1].name, "sv-SE")
  );
  const { zones, scoreStats, iterations } = result;
  const hasBench = people.some(([, stat]) => stat.benched > 0);

  // compute max zone count for heatmap intensity
  const allCounts = people.flatMap(([, stat]) => Object.values(stat.zoneDistribution));
  const maxCount = Math.max(...allCounts, 1);

  return (
    <div className="space-y-6">
      {/* Score summary */}
      <Panel>
        <h2 className="mb-4 text-base font-semibold text-ink">Poängstatistik</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <ScoreCard
            label="Snittpoäng"
            value={String(scoreStats.avg)}
            sub="lägre = bättre"
          />
          <ScoreCard
            label="Bästa rotation"
            value={String(scoreStats.min)}
            sub="lägsta poäng"
          />
          <ScoreCard
            label="Sämsta rotation"
            value={String(scoreStats.max)}
            sub="högsta poäng"
          />
          <ScoreCard
            label="Perfekta (0p)"
            value={pct(scoreStats.zeroCount, iterations)}
            sub={`${scoreStats.zeroCount} av ${iterations}`}
          />
        </div>
      </Panel>

      {/* Per-person repetition stats */}
      <Panel>
        <h2 className="mb-1 text-base font-semibold text-ink">Upprepningar per person</h2>
        <p className="mb-4 text-xs text-stone-500 dark:text-stone-400">
          Procentandel av rotationerna där personen hamnade i samma zon eller bakom samma granne som i någon av de tre
          senaste rotationerna. Zoner med samma namn (t.ex. Tredjeman) räknas som samma zon.
          {hasBench && <> &quot;Utanför&quot; visar hur ofta personen stod utanför rotationen.</>}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs font-semibold uppercase tracking-[0.14em] text-stone-500 dark:border-[#334155] dark:text-stone-400">
                <th className="pb-2 pr-4">Person</th>
                <th className="pb-2 pr-4 text-right">Upprepad zon</th>
                <th className="pb-2 pr-4 text-right">Samma granne</th>
                {hasBench && (
                  <>
                    <th className="pb-2 pr-4 text-right">Utanför</th>
                    <th className="pb-2 text-right">Utanför 2 ggr i rad</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {people.map(([id, stat]) => (
                <tr
                  key={id}
                  className="border-b border-stone-100 last:border-0 dark:border-[#334155]/50"
                >
                  <td className="py-2 pr-4 font-medium text-ink">{stat.name}</td>
                  <td className="py-2 pr-4 text-right tabular-nums text-stone-600 dark:text-stone-300">
                    {pct(stat.zoneRepetitions, stat.assigned)}
                    <span className="ml-1 text-xs text-stone-400 dark:text-stone-500">
                      ({stat.zoneRepetitions})
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-right tabular-nums text-stone-600 dark:text-stone-300">
                    {pct(stat.neighborRepetitions, stat.assigned)}
                    <span className="ml-1 text-xs text-stone-400 dark:text-stone-500">
                      ({stat.neighborRepetitions})
                    </span>
                  </td>
                  {hasBench && (
                    <>
                      <td className="py-2 pr-4 text-right tabular-nums text-stone-600 dark:text-stone-300">
                        {pct(stat.benched, iterations)}
                        <span className="ml-1 text-xs text-stone-400 dark:text-stone-500">({stat.benched})</span>
                      </td>
                      <td className="py-2 text-right tabular-nums text-stone-600 dark:text-stone-300">
                        {stat.benchedTwiceInRow}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Zone distribution heatmap */}
      <Panel>
        <h2 className="mb-1 text-base font-semibold text-ink">Zonfördelning</h2>
        <p className="mb-4 text-xs text-stone-500 dark:text-stone-400">
          Antal gånger varje person tilldelades respektive zon under simuleringen. Mörkare färg = fler tilldelningar.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs font-semibold uppercase tracking-[0.14em] text-stone-500 dark:border-[#334155] dark:text-stone-400">
                <th className="pb-2 pr-3 font-semibold">Person</th>
                {zones.map((zone) => (
                  <th key={zone.id} className="pb-2 pr-2 text-center font-semibold">
                    {zone.orderIndex}. {zone.name}
                  </th>
                ))}
                <th className="pb-2 pl-2 text-right font-semibold">Totalt</th>
              </tr>
            </thead>
            <tbody>
              {people.map(([id, stat]) => {
                // Antal zonplatser per rotation (den samlade kolumnen för
                // tillfälliga tredjeman kan stå för flera platser).
                const slots = zones.length - (result.tempZoneCount > 0 ? 1 : 0) + result.tempZoneCount;
                return (
                  <tr
                    key={id}
                    className="border-b border-stone-100 last:border-0 dark:border-[#334155]/50"
                  >
                    <td className="py-1.5 pr-3 font-medium text-ink">{stat.name}</td>
                    {zones.map((zone) => {
                      const count = stat.zoneDistribution[zone.id] ?? 0;
                      const intensity = maxCount > 0 ? count / maxCount : 0;
                      const ideal = (stat.assigned / slots) * (zone.id === TEMP_ZONE_KEY ? result.tempZoneCount : 1);
                      const deviation = ideal > 0 ? (count - ideal) / ideal : 0;
                      return (
                        <td
                          key={zone.id}
                          className="py-1.5 pr-2 text-center tabular-nums"
                          style={{
                            backgroundColor: `rgb(var(--color-teal) / ${intensity * 0.35})`,
                            color: deviation < -0.4 ? "rgb(var(--color-accent))" : "inherit"
                          }}
                          title={`${stat.name} i ${zone.name}: ${count} ggr (idealt ${Math.round(ideal)})`}
                        >
                          {count}
                        </td>
                      );
                    })}
                    <td className="py-1.5 pl-2 text-right tabular-nums text-stone-500 dark:text-stone-400">
                      {stat.assigned}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-stone-400 dark:text-stone-500">
          Tal markerade i orange avviker mer än 40% under det förväntade snittet.
        </p>
      </Panel>
    </div>
  );
}

const chip = (selected: boolean) =>
  `rounded-xl border px-3 py-1.5 text-sm ${
    selected
      ? "border-teal bg-teal/10 font-semibold text-ink"
      : "border-stone-300 text-stone-500 line-through decoration-stone-400/60 dark:border-[#475569]"
  }`;

// Förval: avdelningens aktiva zoner och skiftets aktiva personer. Valen här
// gäller bara simuleringen och ändrar ingenting i avdelningen.
function defaultZoneIds(dept: SimDepartment | undefined) {
  return (dept?.zones ?? []).filter((zone) => zone.active !== false).map((zone) => zone.id);
}

function defaultPersonIds(group: SimGroup | null | undefined) {
  return (group?.people ?? []).filter((person) => person.active !== false).map((person) => person.id);
}

export function RotationSimulator({ departments }: { departments: SimDepartment[] }) {
  const [deptId, setDeptId] = useState(departments[0]?.id ?? "");
  const [groupId, setGroupId] = useState<string>("");
  const [iterations, setIterations] = useState(100);
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dept = departments.find((d) => d.id === deptId) ?? departments[0];
  const group = dept?.groups.find((g) => g.id === groupId) ?? dept?.groups[0] ?? null;

  const [zoneIds, setZoneIds] = useState<string[]>(() => defaultZoneIds(dept));
  const [personIds, setPersonIds] = useState<string[]>(() => defaultPersonIds(group));
  const [tempZones, setTempZones] = useState(0);

  const selectedZones = (dept?.zones ?? []).filter((zone) => zoneIds.includes(zone.id));
  const selectedPeople = (group?.people ?? []).filter((person) => personIds.includes(person.id));
  const zoneCount = selectedZones.length + tempZones;

  function handleDeptChange(newDeptId: string) {
    const nextDept = departments.find((d) => d.id === newDeptId);
    setDeptId(newDeptId);
    setGroupId("");
    setZoneIds(defaultZoneIds(nextDept));
    setPersonIds(defaultPersonIds(nextDept?.groups[0]));
    setResult(null);
    setError(null);
  }

  function handleGroupChange(newGroupId: string) {
    setGroupId(newGroupId);
    setPersonIds(defaultPersonIds(dept?.groups.find((g) => g.id === newGroupId)));
    setResult(null);
  }

  function toggle(list: string[], id: string) {
    return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
  }

  function handleRun() {
    if (!dept || !group) return;
    if (zoneCount === 0) {
      setError("Välj minst en zon.");
      return;
    }
    if (selectedPeople.length < zoneCount) {
      setError(`Det behövs minst ${zoneCount} personer för att fylla zonerna (${selectedPeople.length} valda).`);
      return;
    }
    setError(null);
    setRunning(true);
    setResult(null);

    // Vänta en stund så att "Simulerar…" hinner visas innan beräkningen blockerar.
    setTimeout(() => {
      try {
        setResult(runSimulation(group, selectedPeople, selectedZones, tempZones, iterations));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Simuleringen misslyckades.");
      } finally {
        setRunning(false);
      }
    }, 30);
  }

  const canRun = !!dept && !!group && zoneCount > 0 && selectedPeople.length >= zoneCount;

  return (
    <div className="space-y-5">
      <Panel className="space-y-5">
        <div>
          <h2 className="text-base font-semibold text-ink">Inställningar</h2>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
            Simuleringen kör rotationsalgoritmen upprepat i sekvens, precis som det sker i verkligheten. Zoner och
            personer nedan gäller bara simuleringen – avdelningens aktiva zoner och personer ändras inte.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <label className="text-sm font-medium text-ink">Avdelning</label>
            <select value={deptId} onChange={(e) => handleDeptChange(e.target.value)}>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-ink">Skift</label>
            <select value={groupId || group?.id || ""} onChange={(e) => handleGroupChange(e.target.value)}>
              {dept?.groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.people.length} personer)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-ink">Antal simuleringar</label>
            <select
              value={iterations}
              onChange={(e) => {
                setIterations(Number(e.target.value));
                setResult(null);
              }}
            >
              {[50, 100, 250, 500, 1000].map((n) => (
                <option key={n} value={n}>
                  {n} rotationer
                </option>
              ))}
            </select>
          </div>
        </div>

        {dept ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">
                Zoner i simuleringen ({selectedZones.length} av {dept.zones.length})
              </p>
              <button
                type="button"
                className="text-sm font-medium text-teal hover:underline"
                onClick={() => {
                  setZoneIds(defaultZoneIds(dept));
                  setResult(null);
                }}
              >
                Återställ till aktiva
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {dept.zones.map((zone) => (
                <button
                  key={zone.id}
                  type="button"
                  aria-pressed={zoneIds.includes(zone.id)}
                  className={chip(zoneIds.includes(zone.id))}
                  title={zone.active === false ? "Inaktiv i avdelningen" : undefined}
                  onClick={() => {
                    setZoneIds((current) => toggle(current, zone.id));
                    setResult(null);
                  }}
                >
                  {zone.orderIndex}. {zone.name}
                  {zone.active === false ? " (inaktiv)" : ""}
                </button>
              ))}
            </div>
            <label className="flex w-fit items-center gap-2 text-sm text-ink">
              Tillfälliga tredjeman (läggs sist)
              <input
                type="number"
                min={0}
                max={5}
                value={tempZones}
                className="w-20"
                onChange={(e) => {
                  setTempZones(Math.max(0, Math.min(5, Number(e.target.value) || 0)));
                  setResult(null);
                }}
              />
            </label>
          </div>
        ) : null}

        {group ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-ink">
                Personer i simuleringen ({selectedPeople.length} av {group.people.length})
              </p>
              <button
                type="button"
                className="text-sm font-medium text-teal hover:underline"
                onClick={() => {
                  setPersonIds(defaultPersonIds(group));
                  setResult(null);
                }}
              >
                Återställ till aktiva
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {group.people.map((person) => (
                <button
                  key={person.id}
                  type="button"
                  aria-pressed={personIds.includes(person.id)}
                  className={chip(personIds.includes(person.id))}
                  onClick={() => {
                    setPersonIds((current) => toggle(current, person.id));
                    setResult(null);
                  }}
                >
                  {person.name}
                  {person.active === false ? " (inaktiv)" : ""}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {dept && group && (
          <div className="flex flex-wrap gap-3 rounded-2xl bg-sand px-4 py-3 text-sm text-stone-600 dark:text-stone-300">
            <span>{zoneCount} zoner</span>
            <span>·</span>
            <span>{selectedPeople.length} personer</span>
            {selectedPeople.length > zoneCount && (
              <>
                <span>·</span>
                <span>{selectedPeople.length - zoneCount} person(er) utanför per rotation</span>
              </>
            )}
            {selectedPeople.length < zoneCount && (
              <>
                <span>·</span>
                <span className="text-red-600 dark:text-red-400">
                  {zoneCount - selectedPeople.length} person(er) för lite
                </span>
              </>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-400">
            {error}
          </p>
        )}

        <button
          onClick={handleRun}
          disabled={!canRun || running}
          className="rounded-2xl bg-ink px-6 py-3 text-sm font-semibold text-white transition hover:bg-teal disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal dark:hover:bg-[#3d9298]"
        >
          {running ? `Simulerar ${iterations} rotationer…` : "Kör simulering"}
        </button>
      </Panel>

      {result && <ResultsPanel result={result} />}
    </div>
  );
}
