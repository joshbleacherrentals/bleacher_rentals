"use client";

import { useMemo } from "react";
import { db } from "@/components/providers/SystemProvider";
import { expect, useTypedQuery } from "@/lib/powersync/typedQuery";
import { releaseDay } from "../releases/releaseList";

type Row = { version: string | null; released_at: string | null };

/**
 * The day each version reached this environment, as YYYY-MM-DD. The deploy writes it
 * (scripts/changelog/insertChangelog.cli.ts), because a release's own file cannot know it beforehand.
 */
export function useReleaseDates() {
  const compiled = useMemo(
    () => db.selectFrom("ChangeLog").select(["version", "released_at"]).compile(),
    [],
  );
  const { data, isLoading } = useTypedQuery(compiled, expect<Row>());

  const dates = useMemo(() => {
    const days = new Map<string, string>();
    for (const { version, released_at } of data ?? []) {
      const day = releaseDay(released_at);
      if (version && day) days.set(version, day);
    }
    return days;
  }, [data]);

  return { dates, isLoading };
}
