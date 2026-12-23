import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeMode = "system" | "light" | "dark";
export type ColorScheme = "light" | "dark";

type ThemeState = {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
};

/** The person's choice, kept in this browser only, as the driver app keeps it on the phone. */
export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      mode: "light",
      setMode: (mode) => set({ mode }),
    }),
    { name: "br-theme-preference" },
  ),
);

export function resolveScheme(mode: ThemeMode, systemPrefersDark: boolean): ColorScheme {
  if (mode !== "system") return mode;
  return systemPrefersDark ? "dark" : "light";
}
