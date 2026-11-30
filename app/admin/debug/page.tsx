import Link from "next/link";
import { Panel } from "@/components/cards";
import { AnimationPlayground } from "@/components/debug/animation-playground";
import { HolidayPreview } from "@/components/debug/holiday-preview";
import { LiveDebugger, type DebugDepartment } from "@/components/debug/live-debugger";
import { PageShell } from "@/components/page-shell";
import { RotationSimulator } from "@/components/rotation-simulator";
import { requireSiteAdminAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { cn, parseIdList } from "@/lib/utils";

type DebugTab = "live" | "animation" | "simulation" | "holiday";

const tabs: Array<{ key: DebugTab; label: string; description: string }> = [
  {
    key: "live",
    label: "Live-test med virtuell tid",
    description: "Skapa rotationer vid valfri tidpunkt och spola tiden för att testa scheman, raster och byten."
  },
  {
    key: "animation",
    label: "Animationer",
    description: "Spela upp slumpanimationen, zonbyten och rast för hand."
  },
  {
    key: "holiday",
    label: "Julpynt",
    description: "Förhandsvisa julpyntet för valfritt datum, på alla sidor, utan att ändra inställningarna."
  },
  {
    key: "simulation",
    label: "Simulering",
    description: "Kör algoritmen många gånger i rad och se hur jämnt zoner, grannar och platser utanför fördelas."
  }
];

// Debugpanel för siteadmin. Allt här läser bara från databasen – rotationerna
// räknas fram i webbläsaren och sparas aldrig.
export default async function AdminDebugPage({
  searchParams
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await requireSiteAdminAuth();
  const query = await searchParams;
  const tab: DebugTab =
    query.tab === "animation" || query.tab === "simulation" || query.tab === "holiday" ? query.tab : "live";

  const rows = await prisma.department.findMany({
    where: { archived: false },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      liveMode: true,
      rotationIntervalMin: true,
      minPassMin: true,
      zones: {
        where: { temporary: false },
        orderBy: { orderIndex: "asc" },
        select: { id: true, name: true, orderIndex: true, active: true }
      },
      schedules: {
        orderBy: { startMinute: "asc" },
        select: {
          name: true,
          startMinute: true,
          endMinute: true,
          daysMask: true,
          breaks: { select: { label: true, startMinute: true, durationMinutes: true } }
        }
      },
      groups: {
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          people: {
            where: { archived: false },
            orderBy: { name: "asc" },
            select: { id: true, name: true, active: true }
          },
          // Startpunkt för den virtuella historiken: skiftets tre senaste rotationer.
          rotations: {
            orderBy: { createdAt: "desc" },
            take: 3,
            select: {
              benchedPersonIds: true,
              assignments: {
                select: { personId: true, zoneIndex: true, zone: { select: { id: true, name: true } } }
              }
            }
          }
        }
      }
    }
  });

  const departments: DebugDepartment[] = rows.map(({ groups, ...department }) => ({
    ...department,
    groups: groups.map(({ rotations, ...group }) => ({
      ...group,
      recentRotations: rotations.map((rotation) => ({
        assignments: rotation.assignments,
        benchedPersonIds: parseIdList(rotation.benchedPersonIds)
      }))
    }))
  }));

  const active = tabs.find((item) => item.key === tab)!;

  return (
    <PageShell
      title="Debug"
      description="Testa rotationer, scheman och animationer utan att något sparas. Historik och inställningar påverkas inte."
      breadcrumbs={[{ href: "/admin", label: "Adminpanel" }, { label: "Debug" }]}
      action={
        <Link
          href="/admin"
          className="rounded-2xl border border-stone-300 px-4 py-3 text-sm font-semibold hover:border-teal hover:text-teal dark:border-[#475569] dark:text-stone-200"
        >
          Tillbaka till admin
        </Link>
      }
    >
      <nav className="flex flex-wrap gap-2 rounded-[2rem] border border-white/70 bg-white/85 p-3 shadow-panel backdrop-blur dark:border-white/10 dark:bg-[#1e293b]/85">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.key === "live" ? "/admin/debug" : `/admin/debug?tab=${item.key}`}
            aria-current={item.key === tab ? "page" : undefined}
            className={cn(
              "rounded-2xl px-4 py-2.5 text-sm font-semibold",
              item.key === tab
                ? "bg-ink text-white dark:bg-teal"
                : "text-stone-600 hover:bg-stone-100 hover:text-teal dark:text-stone-300 dark:hover:bg-[#0f172a]"
            )}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {departments.length === 0 ? (
        <Panel>
          <p className="text-sm text-stone-500">Inga aktiva avdelningar hittades.</p>
        </Panel>
      ) : tab === "simulation" ? (
        <RotationSimulator
          departments={departments.map((department) => ({
            id: department.id,
            name: department.name,
            // Alla zoner och personer skickas med; simuleringen förväljer de aktiva
            // men låter admin välja fritt utan att något sparas.
            zones: department.zones,
            groups: department.groups.map((group) => ({
              id: group.id,
              name: group.name,
              people: group.people
            }))
          }))}
        />
      ) : (
        <Panel className="space-y-5">
          <p className="text-sm text-stone-500">{active.description}</p>
          {tab === "live" ? (
            <LiveDebugger departments={departments} />
          ) : tab === "holiday" ? (
            <HolidayPreview />
          ) : (
            <AnimationPlayground departments={departments} />
          )}
        </Panel>
      )}
    </PageShell>
  );
}
