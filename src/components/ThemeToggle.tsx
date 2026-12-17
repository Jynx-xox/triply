"use client";

import { Moon, Sun } from "lucide-react";
import { useState } from "react";

export function ThemeToggle({ initial }: { initial: boolean }) {
  const [dark, setDark] = useState(initial);
  function toggle() {
    document.documentElement.classList.toggle("dark", !dark);
    document.cookie =
      "theme=" +
      (dark ? "light" : "dark") +
      "; Path=/; Max-Age=31536000; SameSite=Lax";
    setDark(!dark);
  }
  return (
    <button
      type="button"
      aria-label={dark ? "Use light mode" : "Use dark mode"}
      className="grid size-11 place-items-center rounded-full border bg-background hover:bg-muted"
      onClick={toggle}
    >
      {dark ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
