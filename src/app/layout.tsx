import { Device } from "@/features/offline/Device";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import { ThemeToggle } from "@/components/ThemeToggle";
import "@fontsource-variable/manrope";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#00695f",
  viewportFit: "cover",
};
export const metadata: Metadata = {
  title: "Triply",
  icons: { icon: "/triply-192.png", apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Triply" },
  referrer: "same-origin",
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  const dark = (await cookies()).get("theme")?.value === "dark";
  return (
    <html lang="en" className={dark ? "dark" : ""}>
      <body>
        <a
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[1100] focus:rounded-xl focus:bg-background focus:p-3"
          href="#main-content"
        >
          Skip to main content
        </a>
        <div className="theme-switch absolute right-4 top-4 z-10 md:right-9 md:top-8">
          <ThemeToggle initial={dark} />
        </div>
        {children}
        <Device />
      </body>
    </html>
  );
}
