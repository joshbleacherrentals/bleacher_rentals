import { AREAS, AREA_KEYS, type AreaKey } from "./areas";
import { toEpochMs } from "../util/timestamps";
import type { Release, ReleaseChange } from "./types";

/** A release as the list needs it. Plain data: the page's server part hands it to the browser. */
export type ListedRelease = Pick<Release, "version" | "releasedOn" | "title" | "blurb"> & {
  changes: (Pick<ReleaseChange, "slug" | "title" | "area" | "summary"> & { text: string })[];
};

export const toListedRelease = (release: Release): ListedRelease => ({
  version: release.version,
  releasedOn: release.releasedOn,
  title: release.title,
  blurb: release.blurb,
  changes: release.changes.map(({ slug, title, area, summary, details }) => ({
    slug,
    title,
    area,
    summary,
    text: `${title} ${summary} ${details} ${AREAS[area].label}`.toLowerCase(),
  })),
});

/** The areas a release touches, in the fixed order. */
export const areasOf = (changes: { area: AreaKey }[]): AreaKey[] =>
  AREA_KEYS.filter((area) => changes.some((change) => change.area === area));

/**
 * The releases that match, with only the changes that do. A release whose own title, blurb or version
 * matches stays even when none of its changes does.
 */
export function filterReleases(
  releases: ListedRelease[],
  { area, search }: { area: AreaKey | null; search: string },
): ListedRelease[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const has = (text: string) => words.every((word) => text.includes(word));
  return releases.flatMap((release) => {
    const inArea = release.changes.filter((change) => !area || change.area === area);
    if (inArea.length === 0) return [];
    const changes = inArea.filter((change) => has(change.text));
    const own = `${release.version} ${release.title} ${release.blurb}`.toLowerCase();
    return changes.length > 0 || has(own) ? [{ ...release, changes }] : [];
  });
}

const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

const TORONTO_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto" });

/** The day of a ChangeLog row, in Toronto: "2026-12-18". Null when it cannot be read. */
export function releaseDay(releasedAt: string | null): string | null {
  const ms = toEpochMs(releasedAt);
  return ms === null ? null : TORONTO_DAY.format(ms);
}

/**
 * Gives each release its day. Old files carry their own; newer ones get the day this environment
 * recorded. While those are loading, a release without a day is left out rather than called unreleased.
 */
export const withReleaseDates = (
  releases: ListedRelease[],
  { dates, isLoading }: { dates: Map<string, string>; isLoading: boolean },
): ListedRelease[] =>
  releases
    .map((r) => ({ ...r, releasedOn: r.releasedOn ?? dates.get(r.version) }))
    .filter((r) => r.releasedOn || !isLoading);

/** "Dec 18, 2026" */
export const formatReleaseDay = (releasedOn: string | undefined): string =>
  releasedOn ? DAY.format(new Date(`${releasedOn}T00:00:00Z`)) : "Not released yet";

/** Months in the order of the releases. What is not released yet is "Coming up". */
export function groupByMonth(
  releases: ListedRelease[],
): { month: string; releases: ListedRelease[] }[] {
  const groups = new Map<string, ListedRelease[]>();
  for (const release of releases) {
    const month = release.releasedOn
      ? MONTH.format(new Date(`${release.releasedOn}T00:00:00Z`))
      : "Coming up";
    groups.set(month, [...(groups.get(month) ?? []), release]);
  }
  return [...groups].map(([month, inMonth]) => ({ month, releases: inMonth }));
}
