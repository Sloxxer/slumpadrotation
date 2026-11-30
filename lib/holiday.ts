// Julpynt: vilken nivå som gäller ett visst datum. Ren logik utan beroenden så
// att webbläsaren kan räkna själv (en skärm som står på i flera dagar byter nivå).

import { APP_TIME_ZONE } from "@/lib/live-rotation";

export type HolidaySettings = {
  enabled: boolean;
  snow: boolean;
  garland: boolean;
  tree: boolean;
  countdown: boolean;
  // Mängd i procent av standard (100 = standard, 0 = inget).
  snowfallPercent: number;
  snowDriftPercent: number;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  level2Day: number;
  level3Day: number;
  level4Day: number;
};

export const DEFAULT_HOLIDAY_SETTINGS: HolidaySettings = {
  enabled: true,
  snow: true,
  garland: true,
  tree: true,
  countdown: true,
  snowfallPercent: 100,
  snowDriftPercent: 100,
  startMonth: 12,
  startDay: 1,
  endMonth: 1,
  endDay: 6,
  level2Day: 8,
  level3Day: 15,
  level4Day: 21
};

export type HolidayLevel = 1 | 2 | 3 | 4;

export type HolidayState = {
  // Om pyntet ska visas just nu (inom perioden och påslaget).
  active: boolean;
  level: HolidayLevel;
  // Dagar kvar till julafton, 0 på julafton, null efter julafton.
  daysToEve: number | null;
};

// Datum (svensk tid) för en tidpunkt.
export function stockholmDate(ms: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric"
  }).formatToParts(ms);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function inPeriod(settings: HolidaySettings, month: number, day: number) {
  const value = month * 100 + day;
  const start = settings.startMonth * 100 + settings.startDay;
  const end = settings.endMonth * 100 + settings.endDay;
  // Perioden kan gå över nyår (t.ex. 1 dec – 6 jan).
  return start <= end ? value >= start && value <= end : value >= start || value <= end;
}

export function levelFor(settings: HolidaySettings, month: number, day: number): HolidayLevel {
  if (month === 12) {
    if (day >= settings.level4Day) return 4;
    if (day >= settings.level3Day) return 3;
    if (day >= settings.level2Day) return 2;
    return 1;
  }
  // Efter jul (januari) ligger fullt pynt kvar; före december är det nivå 1.
  return month <= 2 ? 4 : 1;
}

function daysToChristmasEve(year: number, month: number, day: number) {
  if (month === 12 && day > 24) return null;
  if (month < 6) return null; // januari–maj: julen har varit
  return Math.round((Date.UTC(year, 11, 24) - Date.UTC(year, month - 1, day)) / 86_400_000);
}

export function holidayStateAt(
  settings: HolidaySettings,
  date: { year: number; month: number; day: number },
  // Förhandsvisning visar pyntet oavsett huvudbrytare och period.
  force = false
): HolidayState {
  return {
    active: force || (settings.enabled && inPeriod(settings, date.month, date.day)),
    level: levelFor(settings, date.month, date.day),
    daysToEve: daysToChristmasEve(date.year, date.month, date.day)
  };
}

export function countdownText(daysToEve: number | null) {
  if (daysToEve === null) return "God fortsättning!";
  if (daysToEve === 0) return "God jul!";
  return `Julafton om ${daysToEve} ${daysToEve === 1 ? "dag" : "dagar"}`;
}
