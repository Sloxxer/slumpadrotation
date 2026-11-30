import { DEFAULT_HOLIDAY_SETTINGS, type HolidaySettings } from "@/lib/holiday";
import { prisma } from "@/lib/prisma";

// Läser julpyntets inställningar (en rad med id 1). Saknas raden, eller går
// databasen inte att läsa, används standardvärdena – pyntet får aldrig fälla sidan.
export async function getHolidaySettings(): Promise<HolidaySettings> {
  try {
    const row = await prisma.holidaySettings.findUnique({ where: { id: 1 } });
    if (!row) return DEFAULT_HOLIDAY_SETTINGS;
    const { id: _id, updatedAt: _updatedAt, ...settings } = row;
    return settings;
  } catch {
    return DEFAULT_HOLIDAY_SETTINGS;
  }
}
