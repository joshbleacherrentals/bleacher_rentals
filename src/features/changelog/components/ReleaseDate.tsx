"use client";

import { useReleaseDates } from "../hooks/useReleaseDates";
import { formatReleaseDay } from "../releases/releaseList";

/** "Version 1.52.0 · Dec 23, 2026", from the file or, for a newer release, from the deploy's record. */
export function ReleaseDate({ version, releasedOn }: { version: string; releasedOn?: string }) {
  const { dates, isLoading } = useReleaseDates();
  const day = releasedOn ?? dates.get(version);
  return (
    <>
      Version {version}
      {(day || !isLoading) && ` · ${formatReleaseDay(day)}`}
    </>
  );
}
