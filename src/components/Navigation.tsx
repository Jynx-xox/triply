"use client";

import { forget } from "@/features/offline/storage";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, LogOut, Settings, Luggage } from "lucide-react";

export function Navigation() {
  const path = usePathname();
  const item =
    "flex flex-col items-center gap-1.5 rounded-xl px-0 py-2 md:gap-2 md:px-3 md:py-3 hover:bg-muted aria-[current=page]:bg-muted md:flex-row";
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-[1001] grid grid-cols-4 border-t bg-background p-1 md:flex md:gap-2 pb-[max(.5rem,env(safe-area-inset-bottom))] text-xs md:text-sm md:static md:my-12 md:flex-col md:border-none md:p-0"
    >
      <Link
        href="/trips"
        aria-current={
          path === "/trips" || path.startsWith("/trips/") ? "page" : undefined
        }
        className={item}
      >
        <Luggage size={20} />
        My trips
      </Link>
      <a href="/offline.html" className={item}>
        <Download size={20} />
        Downloads
      </a>
      <Link
        href="/settings"
        aria-current={path === "/settings" ? "page" : undefined}
        className={item}
      >
        <Settings size={20} />
        Settings
      </Link>
      <form
        action="/auth/logout"
        method="post"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = e.currentTarget;
          try {
            await forget();
          } catch {
            alert(
              "Unable to clear downloads. Clear this site’s data in browser settings if needed.",
            );
          }
          form.submit();
        }}
      >
        <button className={item + " w-full font-semibold"}>
          <LogOut size={20} />
          Sign out
        </button>
      </form>
    </nav>
  );
}
