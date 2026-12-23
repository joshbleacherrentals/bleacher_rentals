"use client";

import { useEffect } from "react";
import { useCurrentUser } from "@/hooks/db/useCurrentUser";
import { markReleasesOpened } from "../state/useOpenedReleases";

/** Takes the unread dot off a release in the list. Put it on the release's page. */
export function MarkReleaseOpened({ version }: { version: string }) {
  const userUuid = useCurrentUser().data?.[0]?.id;
  useEffect(() => {
    if (userUuid) markReleasesOpened(userUuid, [version]);
  }, [userUuid, version]);
  return null;
}
