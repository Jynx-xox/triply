import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { ThemeToggle } from "@/components/ThemeToggle";
import "@fontsource-variable/manrope";
import "./globals.css";

export const metadata: Metadata = { title: "Triply", referrer: "same-origin" };

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const dark = (await cookies()).get("theme")?.value === "dark";
  return (
    <html lang="en" className={dark ? "dark" : ""}>
      <body>
        <div className="absolute right-5 top-5 z-10 md:right-9 md:top-8">
          <ThemeToggle initial={dark} />
        </div>
        {children}
      </body>
    </html>
  );
}
