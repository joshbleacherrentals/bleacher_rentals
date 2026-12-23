"use client";

import { useEffect } from "react";
import { useCurrentUser } from "@/hooks/db/useCurrentUser";
import { markAnnouncementSeen } from "../db/markAnnouncementSeen";
import { markReleasesOpened } from "../state/useOpenedReleases";
import { shouldOpenWindow } from "../util/announcement";

/**
 * Takes the unread dot off a release in the list. Put it on the release's page. An announced release
 * read here does not open in the window anymore.
 */
export function MarkReleaseOpened({
  version,
  title,
  announce = false,
}: {
  version: string;
  title: string;
  announce?: boolean;
}) {
  const user = useCurrentUser().data?.[0];
  const userUuid = user?.id;
  const seen = user?.changelog_announcement_seen;

  useEffect(() => {
    if (userUuid) markReleasesOpened(userUuid, [version]);
  }, [userUuid, version]);

  const wouldOpen =
    announce &&
    shouldOpenWindow(
      { version, title },
      {
        tabVersion: process.env.NEXT_PUBLIC_APP_VERSION ?? "0.0.0",
        seen,
        joinedAt: null,
        releasedAt: null,
      },
    );
  useEffect(() => {
    if (userUuid && wouldOpen) void markAnnouncementSeen(userUuid, version);
  }, [userUuid, wouldOpen, version]);

  return null;
}
