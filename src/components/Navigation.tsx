"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Settings, Luggage } from "lucide-react";

export function Navigation() {
  const path = usePathname();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 flex justify-around gap-1 border-t bg-background p-2 pb-[max(.5rem,env(safe-area-inset-bottom))] text-sm md:static md:my-12 md:flex-col md:border-none md:p-0"
    >
      {(
        [
          ["/trips", "My trips", Luggage],
          ["/settings", "Settings", Settings],
        ] as const
      ).map(([href, label, Icon]) => (
        <Link
          key={href}
          href={href}
          aria-current={
            path === href || path.startsWith(href + "/") ? "page" : undefined
          }
          className="flex flex-col items-center gap-2 rounded-xl px-3 py-3 aria-[current=page]:bg-muted md:flex-row"
        >
          <Icon size={20} />
          {label}
        </Link>
      ))}
      <form action="/auth/logout" method="post">
        <button className="flex flex-col items-center gap-2 rounded-xl px-3 py-3 font-semibold hover:bg-muted md:flex-row">
          <LogOut size={20} />
          Sign out
        </button>
      </form>
    </nav>
  );
}
