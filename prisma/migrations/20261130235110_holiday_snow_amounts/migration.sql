-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_HolidaySettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "snow" BOOLEAN NOT NULL DEFAULT true,
    "garland" BOOLEAN NOT NULL DEFAULT true,
    "tree" BOOLEAN NOT NULL DEFAULT true,
    "countdown" BOOLEAN NOT NULL DEFAULT true,
    "snowfallPercent" INTEGER NOT NULL DEFAULT 100,
    "snowDriftPercent" INTEGER NOT NULL DEFAULT 100,
    "startMonth" INTEGER NOT NULL DEFAULT 12,
    "startDay" INTEGER NOT NULL DEFAULT 1,
    "endMonth" INTEGER NOT NULL DEFAULT 1,
    "endDay" INTEGER NOT NULL DEFAULT 6,
    "level2Day" INTEGER NOT NULL DEFAULT 8,
    "level3Day" INTEGER NOT NULL DEFAULT 15,
    "level4Day" INTEGER NOT NULL DEFAULT 21,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_HolidaySettings" ("countdown", "enabled", "endDay", "endMonth", "garland", "id", "level2Day", "level3Day", "level4Day", "snow", "startDay", "startMonth", "tree", "updatedAt") SELECT "countdown", "enabled", "endDay", "endMonth", "garland", "id", "level2Day", "level3Day", "level4Day", "snow", "startDay", "startMonth", "tree", "updatedAt" FROM "HolidaySettings";
DROP TABLE "HolidaySettings";
ALTER TABLE "new_HolidaySettings" RENAME TO "HolidaySettings";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
