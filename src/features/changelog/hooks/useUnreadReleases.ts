"use client";

import { useEffect, useMemo } from "react";
import { useCurrentUser } from "@/hooks/db/useCurrentUser";
import { markChangelogRead } from "../db/markChangelogRead";
import {
  followOtherTabs,
  markReleasesOpened,
  rememberNewReleases,
  useOpenedReleases,
} from "../state/useOpenedReleases";
import { toEpochMs } from "../util/timestamps";
import {
  NOTHING_OPENED,
  releasedSince,
  unreadReleases,
  type ReleaseRow,
} from "../util/unreadReleases";

/**
 * The releases this person has not opened, for the list. Using it counts as looking at the list: that
 * clears the dot in the sidebar, while each release stays unread until it is opened.
 */
export function useUnreadReleases(rows: ReleaseRow[]) {
  const user = useCurrentUser().data?.[0];
  const userUuid = user?.id;
  const lastReadAt = user?.changelog_last_read_at;
  const opened = useOpenedReleases((s) => (userUuid && s.byUser[userUuid]) || NOTHING_OPENED);

  const fresh = useMemo(
    () => (userUuid ? releasedSince(rows, lastReadAt) : []),
    [rows, userUuid, lastReadAt],
  );

  useEffect(followOtherTabs, []);

  useEffect(() => {
    if (!userUuid || fresh.length === 0) return;
    // First remember them: moving the date is what makes them no longer newer than it.
    rememberNewReleases(userUuid, fresh);
    const latest = Math.max(...rows.map((row) => toEpochMs(row.released_at) ?? 0));
    void markChangelogRead(userUuid, latest);
  }, [userUuid, fresh, rows]);

  const unread = useMemo(() => new Set(unreadReleases(opened, fresh)), [opened, fresh]);

  return {
    unread,
    markAllRead: () => {
      if (userUuid) markReleasesOpened(userUuid, [...unread]);
    },
  };
}
