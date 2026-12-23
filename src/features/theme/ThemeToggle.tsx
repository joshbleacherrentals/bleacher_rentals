"use client";

import { Contrast, Moon, Sun } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { useThemeStore, type ThemeMode } from "./themeStore";

const OPTIONS: { mode: ThemeMode; label: string; icon: typeof Sun }[] = [
  { mode: "system", label: "System", icon: Contrast },
  { mode: "light", label: "Light", icon: Sun },
  { mode: "dark", label: "Dark", icon: Moon },
];

/** The three-way switch of the driver app: System, Light, Dark. */
export function ThemeToggle() {
  const mode = useThemeStore((state) => state.mode);
  const setMode = useThemeStore((state) => state.setMode);
  const selected = OPTIONS.findIndex((option) => option.mode === mode);

  return (
    <div className="flex flex-col items-center gap-2">
      <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">
        Appearance
      </span>
      <div
        role="radiogroup"
        aria-label="Appearance"
        className="relative flex rounded-full border border-gray-300 bg-gray-200 p-1"
      >
        <span
          aria-hidden
          className="absolute left-1 top-1 h-8 w-12 rounded-full bg-white shadow-sm transition-transform"
          style={{ transform: `translateX(${selected * 100}%)` }}
        />
        {OPTIONS.map(({ mode: option, label, icon: Icon }) => (
          <AppTooltip key={option} content={label}>
            <button
              type="button"
              role="radio"
              aria-checked={mode === option}
              aria-label={label}
              onClick={() => setMode(option)}
              className={`relative flex h-8 w-12 cursor-pointer items-center justify-center rounded-full ${
                mode === option ? "text-darkBlue" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              <Icon className="h-4 w-4" />
            </button>
          </AppTooltip>
        ))}
      </div>
    </div>
  );
}
