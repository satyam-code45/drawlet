"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const isDarkNow = () => document.documentElement.classList.contains("dark");
const watchTheme = (onChange: () => void) => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
};

export default function ThemeToggle({ onToggle }: { onToggle?: () => void }) {
  const isDark = useSyncExternalStore(watchTheme, isDarkNow, () => false);

  const toggle = () => {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("theme", next ? "dark" : "light");
    onToggle?.();
  };

  return (
    <button
      onClick={toggle}
      className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? <Sun className="size-[18px]" strokeWidth={1.5} /> : <Moon className="size-[18px]" strokeWidth={1.5} />}
    </button>
  );
}
