import type { Metadata } from "next";
import type { ReactNode } from "react";
import { HolidayLayer, HolidayProvider } from "@/components/holiday";
import { ThemeProvider } from "@/components/theme-provider";
import { ThemeToggle } from "@/components/theme-toggle";
import { getHolidaySettings } from "@/lib/holiday-settings";
import "./globals.css";

export const metadata: Metadata = {
  title: "Slumpad rotation",
  description: "Webbapp för avdelningsrotation och slumpad zonfördelning."
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const holidaySettings = await getHolidaySettings();

  return (
    <html lang="sv" suppressHydrationWarning>
      <body>
        <ThemeProvider>
          <HolidayProvider settings={holidaySettings}>
            <HolidayLayer />
            <div className="mx-auto flex min-h-screen w-full max-w-[96rem] flex-col px-4 py-8 sm:px-6 lg:px-8">
              {children}
            </div>
            <ThemeToggle />
          </HolidayProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
