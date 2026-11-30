import Link from "next/link";
import {
  clearDepartmentRotationHistoryAction,
  createDepartmentAction,
  logoutSiteAdminAction,
  renameDepartmentAction,
  setDepartmentArchivedAction,
  unlockLoginAction,
  updateDepartmentPasswordWordAction,
  updateHolidaySettingsAction
} from "@/app/actions";
import { EmptyState, Panel } from "@/components/cards";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { PageShell } from "@/components/page-shell";
import { PeopleTransfer } from "@/components/people-transfer";
import { StatusMessage } from "@/components/status-message";
import { SubmitButton } from "@/components/submit-button";
import { parseAdminLogMetadata } from "@/lib/admin";
import { requireSiteAdminAuth } from "@/lib/auth";
import { countdownText, holidayStateAt, stockholmDate } from "@/lib/holiday";
import { getHolidaySettings } from "@/lib/holiday-settings";
import { prisma } from "@/lib/prisma";
import { cn, formatDate } from "@/lib/utils";

type AdminTab = "departments" | "transfer" | "locks" | "log" | "holiday" | "tools";

const MONTHS = ["januari", "februari", "mars", "april", "maj", "juni", "juli", "augusti", "september", "oktober", "november", "december"];

const primaryButton =
  "rounded-2xl bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal dark:bg-teal dark:hover:bg-[#3d9298]";
const secondaryButton =
  "rounded-2xl border border-stone-300 px-4 py-2.5 text-sm font-semibold hover:border-teal hover:text-teal dark:border-[#475569] dark:text-stone-200";
const dangerButton =
  "rounded-2xl border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/30";

export default async function AdminPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; success?: string; tab?: string; dept?: string }>;
}) {
  const query = await searchParams;
  await requireSiteAdminAuth();

  const tab: AdminTab =
    query.tab === "transfer" ||
    query.tab === "locks" ||
    query.tab === "log" ||
    query.tab === "holiday" ||
    query.tab === "tools"
      ? query.tab
      : "departments";

  const [departments, logs, loginLocks, transferDepartments] = await Promise.all([
    prisma.department.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        zones: { where: { temporary: false, active: true }, select: { id: true } },
        groups: {
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            _count: { select: { people: { where: { archived: false } } } }
          }
        },
        _count: {
          select: {
            people: { where: { archived: false } },
            rotations: true
          }
        }
      }
    }),
    tab === "log"
      ? prisma.adminLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 50,
          include: { department: { select: { name: true } } }
        })
      : Promise.resolve([]),
    prisma.loginLock.findMany({
      where: {
        OR: [{ permanentlyLocked: true }, { lockedUntil: { gt: new Date() } }]
      },
      orderBy: { lastFailureAt: "desc" },
      include: { department: { select: { name: true } } }
    }),
    tab === "transfer"
      ? prisma.department.findMany({
          where: { archived: false },
          orderBy: { name: "asc" },
          select: {
            id: true,
            name: true,
            groups: {
              orderBy: { name: "asc" },
              select: {
                id: true,
                name: true,
                people: {
                  where: { archived: false },
                  orderBy: { name: "asc" },
                  select: { id: true, name: true, active: true }
                }
              }
            }
          }
        })
      : Promise.resolve([])
  ]);

  const activeDepartments = departments.filter((department) => !department.archived);
  const archivedDepartments = departments.filter((department) => department.archived);

  const tabs: Array<{ key: AdminTab; label: string; href: string }> = [
    { key: "departments", label: "Avdelningar", href: "/admin" },
    { key: "transfer", label: "Flytta personer", href: "/admin?tab=transfer" },
    {
      key: "locks",
      label: loginLocks.length > 0 ? `Spärrade inloggningar (${loginLocks.length})` : "Spärrade inloggningar",
      href: "/admin?tab=locks"
    },
    { key: "log", label: "Systemlogg", href: "/admin?tab=log" },
    { key: "holiday", label: "Julpynt", href: "/admin?tab=holiday" },
    { key: "tools", label: "Verktyg", href: "/admin?tab=tools" }
  ];

  function renderDepartment(department: (typeof departments)[number]) {
    const activeZoneCount = department.zones.length;
    const warnings = [
      ...(activeZoneCount === 0 ? ["Inga aktiva zoner"] : []),
      ...(department.groups.length === 0 ? ["Inga skift"] : []),
      ...department.groups
        .filter((group) => activeZoneCount > 0 && group._count.people < activeZoneCount)
        .map((group) => `${group.name}: ${group._count.people} personer, ${activeZoneCount} zoner`)
    ];

    return (
      <Panel key={department.id} className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{department.name}</h2>
              {department.archived ? (
                <span className="rounded-full bg-stone-200 px-2.5 py-0.5 text-xs font-semibold text-stone-600 dark:bg-[#334155] dark:text-stone-300">
                  Arkiverad
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-sm text-stone-500">
              {activeZoneCount} aktiva zoner • {department.groups.length} skift • {department._count.people} personer •{" "}
              {department._count.rotations} rotationer
            </p>
            {!department.archived && warnings.length > 0 ? (
              <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">Att åtgärda: {warnings.join(" • ")}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/departments/${department.id}`} className={primaryButton}>
              Öppna avdelning
            </Link>
            {!department.archived ? (
              <Link href={`/rotation/${department.id}`} className={secondaryButton}>
                Rotationssida
              </Link>
            ) : null}
          </div>
        </div>

        <details open={query.dept === department.id} className="rounded-2xl border border-stone-200 dark:border-[#334155]">
          <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold text-stone-600 hover:text-teal dark:text-stone-300">
            Inställningar
          </summary>

          <div className="space-y-5 border-t border-stone-200 p-4 dark:border-[#334155]">
            <div className="grid gap-4 lg:grid-cols-2">
              <form action={renameDepartmentAction} className="space-y-2">
                <input type="hidden" name="departmentId" value={department.id} />
                <label htmlFor={`name-${department.id}`} className="text-sm font-medium text-ink">
                  Namn
                </label>
                <div className="flex gap-2">
                  <input id={`name-${department.id}`} name="name" defaultValue={department.name} />
                  <SubmitButton label="Spara" pendingLabel="Sparar..." className={cn(secondaryButton, "shrink-0")} />
                </div>
              </form>

              <form action={updateDepartmentPasswordWordAction} className="space-y-2">
                <input type="hidden" name="departmentId" value={department.id} />
                <label htmlFor={`pw-${department.id}`} className="text-sm font-medium text-ink">
                  Nytt passwordWord
                </label>
                <div className="flex gap-2">
                  <input id={`pw-${department.id}`} name="passwordWord" placeholder="Lösenord = ord + serverminut" />
                  <SubmitButton label="Byt" pendingLabel="Sparar..." className={cn(secondaryButton, "shrink-0")} />
                </div>
              </form>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-ink">Exportera historik (CSV)</p>
              <div className="flex flex-wrap gap-2">
                <Link href={`/admin/export/rotations?departmentId=${department.id}`} className={secondaryButton}>
                  Alla skift
                </Link>
                {department.groups.map((group) => (
                  <Link
                    key={group.id}
                    href={`/admin/export/rotations?departmentId=${department.id}&groupId=${group.id}`}
                    className={secondaryButton}
                  >
                    {group.name}
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium text-ink">Rensa historik</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "Äldre än 2 månader", period: "2m" },
                  { label: "Äldre än 6 månader", period: "6m" },
                  { label: "Äldre än 1 år", period: "1y" },
                  { label: "All historik", period: "all" }
                ].map((option) => (
                  <form key={option.period} action={clearDepartmentRotationHistoryAction}>
                    <input type="hidden" name="departmentId" value={department.id} />
                    <input type="hidden" name="period" value={option.period} />
                    <ConfirmSubmitButton
                      label={option.label}
                      pendingLabel="Rensar..."
                      confirmMessage={`Rensa historik (${option.label.toLowerCase()}) för ${department.name}? Det går inte att ångra.`}
                      className={option.period === "all" ? dangerButton : secondaryButton}
                    />
                  </form>
                ))}
              </div>
            </div>

            <form action={setDepartmentArchivedAction} className="border-t border-stone-200 pt-4 dark:border-[#334155]">
              <input type="hidden" name="departmentId" value={department.id} />
              <input type="hidden" name="archived" value={department.archived ? "false" : "true"} />
              <ConfirmSubmitButton
                label={department.archived ? "Återaktivera avdelningen" : "Arkivera avdelningen"}
                confirmMessage={
                  department.archived
                    ? `Återaktivera ${department.name}? Den syns då igen på rotationssidan.`
                    : `Arkivera ${department.name}? Den döljs från rotationssidan men all data sparas.`
                }
                className={department.archived ? secondaryButton : dangerButton}
              />
            </form>
          </div>
        </details>
      </Panel>
    );
  }

  return (
    <PageShell
      title="Adminpanel"
      description="Hantera avdelningar, spärrade inloggningar och systemloggen."
      breadcrumbs={[{ href: "/departments", label: "Avdelningar" }, { label: "Adminpanel" }]}
      action={
        <form action={logoutSiteAdminAction}>
          <SubmitButton label="Logga ut" pendingLabel="Loggar ut..." className={secondaryButton} />
        </form>
      }
    >
      <nav className="flex flex-wrap gap-2 rounded-[2rem] border border-white/70 bg-white/85 p-3 shadow-panel backdrop-blur dark:border-white/10 dark:bg-[#1e293b]/85">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={item.href}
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

      <StatusMessage error={query.error} success={query.success} />

      {tab === "departments" ? (
        <div className="space-y-5">
          {loginLocks.length > 0 ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-300">
              {loginLocks.length === 1 ? "1 inloggning är spärrad." : `${loginLocks.length} inloggningar är spärrade.`}{" "}
              <Link href="/admin?tab=locks" className="font-semibold underline">
                Visa
              </Link>
            </div>
          ) : null}

          <Panel>
            <form action={createDepartmentAction} className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
              <div className="space-y-2">
                <label htmlFor="new-name" className="text-sm font-medium text-ink">
                  Ny avdelning
                </label>
                <input id="new-name" name="name" placeholder="Namn, t.ex. Akuten" />
              </div>
              <div className="space-y-2">
                <label htmlFor="new-passwordWord" className="text-sm font-medium text-ink">
                  PasswordWord
                </label>
                <input id="new-passwordWord" name="passwordWord" placeholder="T.ex. laser" />
              </div>
              <SubmitButton label="Skapa avdelning" pendingLabel="Skapar..." className={cn(primaryButton, "py-3")} />
            </form>
          </Panel>

          {activeDepartments.length === 0 ? (
            <EmptyState title="Inga aktiva avdelningar" description="Skapa en avdelning med formuläret ovan." />
          ) : (
            activeDepartments.map(renderDepartment)
          )}

          {archivedDepartments.length > 0 ? (
            <details open={archivedDepartments.some((department) => department.id === query.dept)}>
              <summary className="cursor-pointer select-none px-2 text-sm font-semibold text-stone-500 hover:text-teal">
                Arkiverade avdelningar ({archivedDepartments.length})
              </summary>
              <div className="mt-5 space-y-5">{archivedDepartments.map(renderDepartment)}</div>
            </details>
          ) : null}
        </div>
      ) : null}

      {tab === "transfer" ? (
        <Panel className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">Flytta eller kopiera personer</h2>
            <p className="mt-1 text-sm text-stone-500">
              Välj personer i ett skift och skicka dem till ett annat skift, i samma eller en annan avdelning.
            </p>
          </div>
          {transferDepartments.some((department) => department.groups.length > 0) ? (
            <PeopleTransfer departments={transferDepartments} />
          ) : (
            <p className="text-sm text-stone-500">Det finns inga skift att flytta personer från ännu.</p>
          )}
        </Panel>
      ) : null}

      {tab === "locks" ? (
        <Panel className="space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-ink">Spärrade inloggningar</h2>
            <p className="mt-1 text-sm text-stone-500">
              Spärrar räknas per avdelning och IP-adress: 4 felaktiga försök ger 10 minuters spärr, därefter 2 försök
              till innan inloggningen låses tills den låses upp här. Rotationssidan påverkas aldrig.
            </p>
          </div>
          {loginLocks.length === 0 ? (
            <p className="text-sm text-stone-500">Inga inloggningar är spärrade just nu.</p>
          ) : (
            <div className="space-y-3">
              {loginLocks.map((lock) => (
                <div
                  key={lock.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 p-4 text-sm dark:border-[#334155]"
                >
                  <div>
                    <p className="font-semibold text-ink">{lock.department?.name ?? "Siteadmin"}</p>
                    <p className="mt-1 text-stone-500">
                      IP {lock.ip} • {lock.failures} felaktiga försök •{" "}
                      {lock.permanentlyLocked ? "låst tills den låses upp" : `spärrad till ${formatDate(lock.lockedUntil!)}`}
                    </p>
                  </div>
                  <form action={unlockLoginAction}>
                    <input type="hidden" name="lockId" value={lock.id} />
                    <SubmitButton label="Lås upp" pendingLabel="Låser upp..." className={primaryButton} />
                  </form>
                </div>
              ))}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "log" ? (
        <Panel className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-ink">Systemlogg</h2>
            <span className="text-sm text-stone-500">Senaste 50 händelser</span>
          </div>
          {logs.length === 0 ? (
            <EmptyState
              title="Ingen logg ännu"
              description="När adminåtgärder, felaktiga inloggningar eller rotationer sker visas de här."
            />
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-[#334155]">
              {logs.map((log) => {
                const metadata = parseAdminLogMetadata(log.metadata);

                return (
                  <div key={log.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium text-ink">{log.message}</p>
                      <p className="mt-1 text-xs text-stone-500">
                        {log.department?.name ? `${log.department.name} • ` : ""}
                        {log.eventType}
                        {metadata
                          ? ` • ${Object.entries(metadata)
                              .map(([key, value]) => `${key}: ${String(value)}`)
                              .join(" • ")}`
                          : ""}
                      </p>
                    </div>
                    <span className="text-xs text-stone-500">{formatDate(log.createdAt)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Panel>
      ) : null}

      {tab === "holiday" ? <HolidaySettingsPanel /> : null}

      {tab === "tools" ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Panel className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Debug</h2>
            <p className="text-sm text-stone-500">
              Testa rotationer med virtuell tid och spola tiden, spela upp animationerna och simulera många rotationer i
              rad. Inget sparas och historiken påverkas inte.
            </p>
            <Link href="/admin/debug" className={cn(primaryButton, "inline-flex")}>
              Öppna debugpanelen
            </Link>
          </Panel>
          <Panel className="space-y-3">
            <h2 className="text-lg font-semibold text-ink">Exportera all historik</h2>
            <p className="text-sm text-stone-500">
              Alla rotationer för alla avdelningar som CSV. Export per avdelning finns under Inställningar på varje
              avdelning.
            </p>
            <Link href="/admin/export/rotations" className={cn(secondaryButton, "inline-flex")}>
              Ladda ner CSV
            </Link>
          </Panel>
        </div>
      ) : null}
    </PageShell>
  );
}

async function HolidaySettingsPanel() {
  const settings = await getHolidaySettings();
  const today = stockholmDate(Date.now());
  const state = holidayStateAt(settings, today);
  const checkbox = (name: keyof typeof settings, label: string, hint?: string) => (
    <label className="flex items-start gap-3 rounded-2xl border border-stone-200 p-3 text-sm dark:border-[#334155]">
      <input
        type="checkbox"
        name={name}
        defaultChecked={Boolean(settings[name])}
        className="mt-0.5 size-4 min-h-0 w-4 rounded border-stone-300 p-0"
      />
      <span>
        <span className="font-semibold text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block text-stone-500">{hint}</span> : null}
      </span>
    </label>
  );
  const dateFields = (prefix: "start" | "end", label: string) => (
    <div className="space-y-1">
      <p className="text-sm font-medium text-ink">{label}</p>
      <div className="flex gap-2">
        <input
          name={`${prefix}Day`}
          type="number"
          min={1}
          max={31}
          defaultValue={settings[`${prefix}Day`]}
          aria-label={`${label}, dag`}
          className="w-20"
        />
        <select name={`${prefix}Month`} defaultValue={settings[`${prefix}Month`]} aria-label={`${label}, månad`}>
          {MONTHS.map((month, index) => (
            <option key={month} value={index + 1}>
              {month}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <Panel className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-ink">Julpynt</h2>
          <p className="mt-1 text-sm text-stone-500">
            Snö, barrgirlang runt sidhuvudet, julgran och nedräkning till julafton. Pyntet växer i fyra nivåer ju
            närmare julafton det är och syns på alla sidor (i live-vyn bara snö och nedräkning).
          </p>
        </div>
        <Link href="/admin/debug?tab=holiday" className={secondaryButton}>
          Förhandsgranska datum
        </Link>
      </div>

      <p className="rounded-2xl bg-sand px-4 py-3 text-sm text-stone-700 dark:text-stone-300">
        Idag ({today.day} {MONTHS[today.month - 1]}):{" "}
        {state.active ? `pyntet syns på nivå ${state.level} • ${countdownText(state.daysToEve)}` : "pyntet syns inte"}
      </p>

      <form action={updateHolidaySettingsAction} className="space-y-5">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {checkbox("enabled", "Visa julpynt", "Huvudbrytare – stänger av allt pynt.")}
          {checkbox("snow", "Snö i bakgrunden")}
          {checkbox("garland", "Girlang runt sidhuvudet")}
          {checkbox("tree", "Julgran nere till höger", "Visas inte på mobil.")}
          {checkbox("countdown", "Nedräkning till julafton")}
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Mängd snö</h3>
          <p className="text-sm text-stone-500">
            I procent av standard: 100 % är standard, 200 % dubbelt så mycket och 0 % inget. Snöfallet anpassas efter
            skärmens storlek och snötäcket efter skärmens höjd, så det ser likadant ut på stora och små skärmar.
          </p>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["snowfallPercent", "Snöfall", "Hur tätt det snöar"],
                ["snowDriftPercent", "Snötäcke", "Hur högt snön lägger sig längst ned"]
              ] as const
            ).map(([name, label, hint]) => (
              <label key={name} className="space-y-1 text-sm">
                <span className="block font-medium text-ink">{label}</span>
                <span className="flex items-center gap-2">
                  <input name={name} type="number" min={0} max={300} step={10} defaultValue={settings[name]} className="w-24" />
                  <span className="text-stone-500">%</span>
                </span>
                <span className="block text-xs text-stone-500">{hint}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Period</h3>
          <div className="flex flex-wrap gap-6">
            {dateFields("start", "Visa från")}
            {dateFields("end", "Visa till och med")}
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Nivåer</h3>
          <p className="text-sm text-stone-500">
            Nivå 1 gäller från periodens start. Ange vilken dag i december nivå 2, 3 och 4 börjar. Efter julafton
            ligger nivå 4 kvar till periodens slut.
          </p>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["level2Day", "Nivå 2 från", "Kulor och de första julstjärnorna"],
                ["level3Day", "Nivå 3 från", "Fler julstjärnor, bär, blinkande ljus"],
                ["level4Day", "Nivå 4 från", "Fullt pynt, stjärna och paket"]
              ] as const
            ).map(([name, label, hint]) => (
              <label key={name} className="space-y-1 text-sm">
                <span className="block font-medium text-ink">{label}</span>
                <span className="flex items-center gap-2">
                  <input name={name} type="number" min={1} max={31} defaultValue={settings[name]} className="w-20" />
                  <span className="text-stone-500">december</span>
                </span>
                <span className="block text-xs text-stone-500">{hint}</span>
              </label>
            ))}
          </div>
        </div>

        <SubmitButton label="Spara julpynt" pendingLabel="Sparar..." className={primaryButton} />
      </form>
    </Panel>
  );
}
