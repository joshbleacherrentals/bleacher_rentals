import { compareVersions } from "./compareVersions";
import { toEpochMs } from "./timestamps";

export type ReleaseRow = { version: string | null; released_at: string | null };

/** What one person has and has not opened, by version. */
export type OpenedReleases = {
  /** Were new on a visit to the list, and not opened since. */
  pending: string[];
  opened: string[];
};

export const NOTHING_OPENED: OpenedReleases = { pending: [], opened: [] };

/**
 * The versions released since the person last looked at the list. For someone who never did, only the
 * newest one: marking years of releases would point at nothing.
 */
export function releasedSince(rows: ReleaseRow[], lastReadAt: string | null | undefined): string[] {
  const released = rows.flatMap(({ version, released_at }) => {
    const at = toEpochMs(released_at);
    return version && at !== null ? [{ version, at }] : [];
  });
  const since = toEpochMs(lastReadAt);
  if (since !== null) return released.filter(({ at }) => at > since).map((r) => r.version);
  released.sort((a, b) => b.at - a.at || compareVersions(b.version, a.version));
  return released.slice(0, 1).map((r) => r.version);
}

/** Every release still to open. */
export const unreadReleases = ({ pending, opened }: OpenedReleases, fresh: string[]): string[] =>
  [...new Set([...pending, ...fresh])].filter((version) => !opened.includes(version));

/** Remembers the new ones, because looking at the list moves the date they were compared with. */
export const withSeen = (state: OpenedReleases, fresh: string[]): OpenedReleases => ({
  ...state,
  pending: unreadReleases(state, fresh),
});

export const withOpened = ({ pending, opened }: OpenedReleases, versions: string[]) => ({
  pending: pending.filter((version) => !versions.includes(version)),
  opened: [...new Set([...opened, ...versions])],
});
