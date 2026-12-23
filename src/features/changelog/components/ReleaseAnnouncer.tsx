"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { useStatus } from "@powersync/react";
import { useCurrentUser } from "@/hooks/db/useCurrentUser";
import { markChangelogRead } from "../db/markChangelogRead";
import { useReleaseDates } from "../hooks/useReleaseDates";
import { TAB_VERSION, useRunningVersion } from "../hooks/useRunningVersion";
import { hasNewerRelease, shouldOfferRefresh, shouldOpenWindow } from "../util/announcement";
import { toEpochMs } from "../util/timestamps";
import { releasedSince } from "../util/unreadReleases";
import { showUpdateMessage } from "./UpdateMessage";

const ReleaseWindow = dynamic(() => import("./ReleaseWindow"), { ssr: false });

/** After this long the person is at work: the window waits for the next load. */
const OPEN_WITHIN_MS = 30_000;
const SETTLE_MS = 1_000;
let firstShownAt: number | null = null;

/**
 * Shows a release marked `announce`: its page in a window, once for each person, right after the app
 * loads. It never opens later than that, over someone's work. A tab that was already open when the
 * release came out gets a message in the corner instead, because it does not have the new code yet.
 */
export function ReleaseAnnouncer() {
  const { rows } = useReleaseDates();
  const user = useCurrentUser().data?.[0];
  const status = useStatus();
  const pathname = usePathname();
  const preview = useSearchParams().get("announce");
  const running = useRunningVersion(hasNewerRelease(rows, TAB_VERSION));
  const [open, setOpen] = useState<string | null>(null);
  /** Shown in this tab already: closing it must not bring it back when something syncs. */
  const shown = useRef<string | null>(null);

  const announcement = running?.announcement ?? null;
  const seen = user?.changelog_announcement_seen;
  // Until this load has synced, "not seen" may only mean "seen on another computer".
  const synced = (status.lastSyncedAt?.getTime() ?? 0) >= performance.timeOrigin;
  // A customer's page is what the customer sees, and the releases are already on their own pages.
  const isQuietPage = pathname.startsWith("/quote/") || pathname.startsWith("/changelog");

  useEffect(() => {
    firstShownAt ??= Date.now();
  }, []);

  useEffect(() => {
    if (!user || !synced || !announcement || shown.current === announcement.version) return;
    // The sync says it is done a moment before what it brought is read, "seen" included. A change of any
    // of these starts the wait again.
    const timer = setTimeout(() => {
      if (shouldOfferRefresh(announcement, { tabVersion: TAB_VERSION, seen })) {
        shown.current = announcement.version;
        showUpdateMessage(announcement.title);
        return;
      }
      if (isQuietPage || Date.now() - (firstShownAt ?? 0) > OPEN_WITHIN_MS) return;
      const show = shouldOpenWindow(announcement, {
        tabVersion: TAB_VERSION,
        seen,
        joinedAt: user.created_at,
        releasedAt: rows.find(({ version }) => version === announcement.version)?.released_at,
      });
      if (!show) return;
      shown.current = announcement.version;
      setOpen(announcement.version);
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [user, seen, synced, announcement, isQuietPage, rows]);

  // For whoever writes a release: any page with ?announce=1.52.0, on their own computer only.
  useEffect(() => {
    if (process.env.NODE_ENV === "development" && preview) setOpen(preview);
  }, [preview]);

  if (!open) return null;

  const close = () => {
    setOpen(null);
    if (!user || open !== announcement?.version) return;
    // The page in the window has marked itself as seen (`MarkReleaseOpened`). When it was the only news, the "New" badge has nothing left to point at.
    const news = releasedSince(rows, user.changelog_last_read_at);
    if (news.length > 0 && news.every((version) => version === open)) {
      const row = rows.find(({ version }) => version === open);
      void markChangelogRead(user.id, toEpochMs(row?.released_at) ?? 0);
    }
  };

  return <ReleaseWindow version={open} onClose={close} />;
}
