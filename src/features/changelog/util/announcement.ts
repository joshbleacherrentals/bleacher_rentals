import type { Release } from "../releases/types";
import { compareVersions, isValidVersion } from "./compareVersions";
import { toEpochMs } from "./timestamps";

export type Announcement = { version: string; title: string };

/** What the server runs now, and the newest release it announces. */
export type RunningVersion = { version: string; announcement: Announcement | null };

const isNewer = (version: string, than: string | null | undefined) =>
  !than || !isValidVersion(than) || compareVersions(version, than) > 0;

/** The newest announced release that is out. One written ahead of its deploy does not count yet. */
export function newestAnnouncement(
  releases: Pick<Release, "version" | "title" | "announce">[],
  runningVersion: string,
): Announcement | null {
  const out = releases
    .filter((r) => r.announce && compareVersions(r.version, runningVersion) <= 0)
    .sort((a, b) => compareVersions(b.version, a.version));
  return out[0] ? { version: out[0].version, title: out[0].title } : null;
}

type Reader = {
  /** The version of the code in this tab. */
  tabVersion: string;
  /** Users.changelog_announcement_seen */
  seen: string | null | undefined;
};

/** Whether to open the window. Someone who joined after the release never knew the app without it. */
export function shouldOpenWindow(
  announcement: Announcement | null,
  {
    tabVersion,
    seen,
    joinedAt,
    releasedAt,
  }: Reader & { joinedAt: string | null | undefined; releasedAt: string | null | undefined },
): boolean {
  if (!announcement || !isNewer(announcement.version, seen)) return false;
  // This tab still runs older code, without that page: it gets the message to refresh instead.
  if (compareVersions(announcement.version, tabVersion) > 0) return false;
  const joined = toEpochMs(joinedAt);
  const released = toEpochMs(releasedAt);
  return joined === null || released === null || joined <= released;
}

/** Whether to tell an open tab that a refresh brings an announced release. */
export const shouldOfferRefresh = (
  announcement: Announcement | null,
  { tabVersion, seen }: Reader,
): boolean =>
  announcement !== null &&
  compareVersions(announcement.version, tabVersion) > 0 &&
  isNewer(announcement.version, seen);

/** Whether the database knows of a release newer than this tab: time to ask the server. */
export const hasNewerRelease = (rows: { version: string | null }[], tabVersion: string): boolean =>
  rows.some(
    ({ version }) =>
      version !== null && isValidVersion(version) && compareVersions(version, tabVersion) > 0,
  );
