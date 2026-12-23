"use client";

import { useEffect, useState } from "react";
import type { RunningVersion } from "../util/announcement";
import { compareVersions } from "../util/compareVersions";

/** The version of the code in this tab. */
export const TAB_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0";

const EVERY_MS = 60_000;
/** Then the deploy failed or was undone: the next load asks again. */
const MOST_TRIES = 30;

async function ask(): Promise<RunningVersion | null> {
  try {
    const response = await fetch("/api/app-version", { cache: "no-store" });
    return response.ok ? ((await response.json()) as RunningVersion) : null;
  } catch {
    // Offline, or signed out meanwhile.
    return null;
  }
}

/**
 * What the server runs: asked once on load and, once the database lists a newer release, every minute
 * until the server has it. The database gets its row a few minutes before the new code is live.
 */
export function useRunningVersion(newerIsComing: boolean): RunningVersion | null {
  const [running, setRunning] = useState<RunningVersion | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let tries = 0;
    const next = async () => {
      const answer = await ask();
      if (stopped) return;
      if (answer) setRunning(answer);
      tries += 1;
      const hasIt = answer !== null && compareVersions(answer.version, TAB_VERSION) > 0;
      if (newerIsComing && !hasIt && tries < MOST_TRIES) timer = setTimeout(next, EVERY_MS);
    };
    void next();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [newerIsComing]);

  return running;
}
