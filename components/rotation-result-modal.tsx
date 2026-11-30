"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { HolidayCountdown } from "@/components/holiday";
import { LiveStatus, RotationBoard, useLiveState, type BoardAssignment } from "@/components/rotation-board";
import type { LiveSchedule } from "@/lib/live-rotation";
import { cn } from "@/lib/utils";

type RotationResultModalProps = {
  closeHref: string;
  createdAtLabel: string;
  departmentName: string;
  groupName: string;
  score: number;
  animate?: boolean;
  liveSchedule?: LiveSchedule | null;
  assignments: BoardAssignment[];
  unassignedPeople?: Array<{ id: string; name: string }>;
};

// Klockan i webbläsaren, uppdaterad varje sekund. null tills sidan är monterad
// så att server- och klientrendering blir lika.
function useNow(enabled: boolean) {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [enabled]);

  return now;
}

export function RotationResultModal({
  closeHref,
  createdAtLabel,
  departmentName,
  groupName,
  score,
  animate = true,
  liveSchedule = null,
  assignments,
  unassignedPeople = []
}: RotationResultModalProps) {
  // ---------- Live ----------
  const now = useNow(Boolean(liveSchedule));
  const { liveState } = useLiveState(liveSchedule, now);

  // ---------- Helskärm och skärmlås ----------
  const panelRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [wakeLockSupported, setWakeLockSupported] = useState(false);
  const [keepAwake, setKeepAwake] = useState(false);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === panelRef.current);
    document.addEventListener("fullscreenchange", onChange);
    setWakeLockSupported("wakeLock" in navigator);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void panelRef.current?.requestFullscreen?.();
    }
  }, []);

  useEffect(() => {
    if (!keepAwake) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;

    const request = async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {
        if (!cancelled) setKeepAwake(false);
      }
    };
    // Skärmlåset släpps när fliken döljs – begär det igen när den syns.
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };

    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release();
    };
  }, [keepAwake]);

  return (
    // !m-0: fönstret ligger i PageShells <main class="space-y-8">, vars marginal
    // annars flyttar ner det fasta lagret 2rem och lämnar en odämpad remsa överst.
    <div className="fixed inset-0 z-50 !m-0 flex items-center justify-center bg-ink/45 px-4 py-6 backdrop-blur-sm dark:bg-black/60">
      <div
        ref={panelRef}
        className={cn(
          "relative w-full overflow-y-auto bg-white p-6 shadow-[0_32px_120px_rgba(16,24,32,0.28)] dark:bg-[#1e293b] dark:shadow-[0_32px_120px_rgba(0,0,0,0.6)] md:p-8",
          fullscreen ? "h-full max-h-none max-w-none rounded-none" : "max-h-[90vh] max-w-[92vw] rounded-[2rem]"
        )}
      >
        <div className="absolute right-5 top-5 flex gap-2">
          {liveSchedule ? (
            <button
              type="button"
              onClick={toggleFullscreen}
              className="flex h-11 items-center justify-center rounded-full border border-stone-300 px-4 text-sm font-semibold text-stone-500 transition hover:border-teal hover:text-teal dark:border-[#475569] dark:text-stone-400"
            >
              {fullscreen ? "Avsluta helskärm" : "Helskärm"}
            </button>
          ) : null}
          {!fullscreen ? (
            <Link
              href={closeHref}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-stone-300 text-xl font-semibold text-stone-500 transition hover:border-teal hover:text-teal dark:border-[#475569] dark:text-stone-400"
              aria-label="Stäng rotation"
            >
              ×
            </Link>
          ) : null}
        </div>

        <div className="space-y-6">
          <div className={cn("space-y-3", liveSchedule ? "pr-40" : "pr-12")}>
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-stone-500 dark:text-stone-400">
                {liveSchedule ? "Live-rotation" : "Ny rotation"}
              </p>
              <HolidayCountdown />
            </div>
            <h2 className="text-3xl font-semibold text-ink md:text-4xl">{departmentName}</h2>
          </div>

          {!fullscreen ? (
            <div className="flex flex-wrap gap-3">
              <div className="min-w-[150px] rounded-2xl bg-sand px-4 py-3">
                <p className="text-xs uppercase tracking-[0.18em] text-stone-500">Skift</p>
                <p className="mt-1 text-base font-semibold text-ink">{groupName}</p>
              </div>
              <div className="min-w-[220px] rounded-2xl bg-sand px-4 py-3">
                <p className="text-xs uppercase tracking-[0.18em] text-stone-500">Skapad</p>
                <p className="mt-1 text-base font-semibold text-ink">{createdAtLabel}</p>
              </div>
              <div className="min-w-[120px] rounded-2xl bg-sand px-4 py-3">
                <p className="text-xs uppercase tracking-[0.18em] text-stone-500">Poäng</p>
                <p className="mt-1 text-base font-semibold text-ink">{score}</p>
              </div>
            </div>
          ) : null}

          <RotationBoard
            assignments={assignments}
            // Utan live-läge står alla kvar på startplatsen. Med live-läge är steget
            // okänt tills klockan har tickat första gången i webbläsaren.
            step={liveSchedule ? (liveState?.step ?? null) : 0}
            dimmed={liveState?.phase === "break"}
            showNext={liveState?.phase === "work" && liveState.next !== null}
            animate={animate}
            unassignedPeople={unassignedPeople}
            status={
              liveSchedule && liveState && now !== null ? (
                <LiveStatus state={liveState} now={now} schedule={liveSchedule} />
              ) : null
            }
          />

          {liveSchedule && wakeLockSupported ? (
            <label className="flex w-fit items-center gap-2 text-sm text-stone-500 dark:text-stone-400">
              <input
                type="checkbox"
                checked={keepAwake}
                onChange={(event) => setKeepAwake(event.target.checked)}
                className="size-4 min-h-0 w-4 rounded border-stone-300 p-0"
              />
              Håll skärmen tänd
            </label>
          ) : null}
        </div>
      </div>
    </div>
  );
}
