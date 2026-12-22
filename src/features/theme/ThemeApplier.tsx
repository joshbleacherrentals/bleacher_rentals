"use client";

import { useEffect } from "react";
import { resolveScheme, useThemeStore } from "./themeStore";

/**
 * Puts the chosen scheme on `<html data-theme>`, which globals.css turns into colours. An attribute,
 * not the `dark` class: that class would also switch on the `dark:` styles, which the filter would
 * then invert back to light.
 */
export function ThemeApplier() {
  const mode = useThemeStore((state) => state.mode);

  useEffect(() => {
    const root = document.documentElement;
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      root.dataset.theme = resolveScheme(mode, query.matches);
    };

    apply();
    query.addEventListener("change", apply);
    return () => {
      query.removeEventListener("change", apply);
      delete root.dataset.theme;
    };
  }, [mode]);

  return null;
}
