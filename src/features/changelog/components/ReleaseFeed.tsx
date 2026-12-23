"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useReleaseDates } from "../hooks/useReleaseDates";
import { useUnreadReleases } from "../hooks/useUnreadReleases";
import { AREAS, type AreaKey } from "../releases/areas";
import {
  areasOf,
  filterReleases,
  formatReleaseDay,
  groupByMonth,
  type ListedRelease,
  withReleaseDates,
} from "../releases/releaseList";
import { AreaTag } from "./AreaTag";

/** Months that start open: what is coming, or the latest month, and the one before. */
const OPEN_MONTHS = 2;
/** Releases a month shows before "Show all": a busy month has more than twenty. */
const FIRST_IN_MONTH = 6;

/**
 * The releases by month, one card each. Older months start folded, so the page stays short however
 * many releases there are. A search or a tag looks through all of them and lists the changes it found.
 */
export function ReleaseFeed({
  releases: written,
  basePath,
}: {
  releases: ListedRelease[];
  basePath: string;
}) {
  const released = useReleaseDates();
  const releases = withReleaseDates(written, released);
  const { unread, markAllRead } = useUnreadReleases(released.rows);
  const [area, setArea] = useState<AreaKey | null>(null);
  const [search, setSearch] = useState("");

  const filtering = area !== null || search.trim() !== "";
  const shown = filterReleases(releases, { area, search });

  return (
    <main className="h-full overflow-auto p-4 sm:p-6" data-testid="release-feed">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="What's new"
          subtitle="Everything that changed in Dash, newest first."
          action={
            releases.some((release) => unread.has(release.version)) && (
              <Button variant="outline" size="sm" className="cursor-pointer" onClick={markAllRead}>
                Mark all as read
              </Button>
            )
          }
        />

        <label className="relative mb-3 block">
          <span className="sr-only">Search the releases</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-gray-400"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search the releases"
            className="w-full rounded-md border border-gray-300 bg-white py-2 pr-3 pl-9 text-sm placeholder:text-gray-400 focus:border-greenAccent focus:ring-1 focus:ring-greenAccent focus:outline-none"
          />
        </label>

        <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label="Show changes to">
          <AreaPill label="All" on={area === null} onClick={() => setArea(null)} />
          {areasOf(releases.flatMap((release) => release.changes)).map((key) => (
            <AreaPill
              key={key}
              label={AREAS[key].label}
              on={area === key}
              onClick={() => setArea(area === key ? null : key)}
            />
          ))}
        </div>

        {shown.length === 0 && (
          <p className="py-8 text-center text-sm text-gray-500" role="status">
            No releases match. Try another word, or pick All.
          </p>
        )}

        {filtering ? (
          <ReleaseCards releases={shown} unread={unread} basePath={basePath} withChanges />
        ) : (
          groupByMonth(shown).map(({ month, releases: inMonth }, index) => (
            <Month
              key={month}
              month={month}
              releases={inMonth}
              unread={unread}
              basePath={basePath}
              startsOpen={index < OPEN_MONTHS}
            />
          ))
        )}
      </div>
    </main>
  );
}

function Month({
  month,
  releases,
  unread,
  basePath,
  startsOpen,
}: {
  month: string;
  releases: ListedRelease[];
  unread: Set<string>;
  basePath: string;
  startsOpen: boolean;
}) {
  const [all, setAll] = useState(releases.length <= FIRST_IN_MONTH + 1);
  const unreadCount = releases.filter((release) => unread.has(release.version)).length;
  return (
    <details open={startsOpen} className="group/month mb-4">
      <summary className="mb-2 flex cursor-pointer list-none items-center gap-1.5 rounded-md py-1 text-sm font-semibold text-gray-900 hover:text-lightBlue focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 text-gray-400 transition-transform group-open/month:rotate-90"
          aria-hidden
        />
        {month}
        <span className="font-normal text-gray-500">
          {releases.length} {releases.length === 1 ? "release" : "releases"}
        </span>
        {unreadCount > 0 && (
          <span className="flex items-center gap-1.5 pl-1 font-normal text-blue-600">
            <UnreadDot />
            {unreadCount} unread
          </span>
        )}
      </summary>
      <ReleaseCards
        releases={all ? releases : releases.slice(0, FIRST_IN_MONTH)}
        unread={unread}
        basePath={basePath}
      />
      {!all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-3 w-full cursor-pointer rounded-md border border-gray-300 bg-white py-2 text-sm text-gray-700 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
        >
          Show all {releases.length} releases of {month}
        </button>
      )}
    </details>
  );
}

function ReleaseCards({
  releases,
  unread,
  basePath,
  withChanges = false,
}: {
  releases: ListedRelease[];
  unread: Set<string>;
  basePath: string;
  /** Also a line for each change, which opens the release at that change. */
  withChanges?: boolean;
}) {
  return (
    <ul className="space-y-3">
      {releases.map((release) => {
        const href = `${basePath}/${release.version}`;
        return (
          <li
            key={release.version}
            className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm"
          >
            <Link
              href={href}
              className="group flex flex-col gap-1 p-4 hover:bg-gray-50 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none focus-visible:ring-inset sm:flex-row sm:gap-6"
            >
              <span className="flex shrink-0 gap-2 text-xs leading-6 text-gray-500 sm:w-24 sm:flex-col sm:gap-0">
                <span className="font-medium text-gray-700">{release.version}</span>
                <span className="sm:leading-4">{formatReleaseDay(release.releasedOn)}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-darkBlue group-hover:text-lightBlue">
                  {release.title}
                  {unread.has(release.version) && (
                    <span className="ml-2 inline-block align-middle" data-testid="release-unread">
                      <UnreadDot />
                      <span className="sr-only">Unread</span>
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block text-sm text-gray-700">{release.blurb}</span>
                {!withChanges && (
                  <span className="mt-2.5 flex flex-wrap gap-1.5">
                    {areasOf(release.changes).map((key) => (
                      <AreaTag key={key} area={key} />
                    ))}
                  </span>
                )}
              </span>
              <ChevronRight
                className="hidden size-4 shrink-0 self-center text-gray-400 sm:block"
                aria-hidden
              />
            </Link>
            {withChanges && release.changes.length > 0 && (
              <ul className="divide-y divide-gray-200 border-t border-gray-200 bg-gray-50">
                {release.changes.map((change) => (
                  <li key={change.slug}>
                    <Link
                      href={`${href}#${change.slug}`}
                      className="flex items-center justify-between gap-3 px-4 py-2 text-sm text-gray-900 hover:bg-gray-100 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none focus-visible:ring-inset sm:pl-[136px]"
                    >
                      {change.title}
                      <AreaTag area={change.area} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The same dot as next to "What's New" in the sidebar. */
const UnreadDot = () => <span className="block size-2 rounded-full bg-blue-600" aria-hidden />;

function AreaPill({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "cursor-pointer rounded-full border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none",
        on
          ? "border-darkBlue bg-darkBlue text-white"
          : "border-gray-300 bg-white text-gray-700 hover:bg-gray-100",
      )}
    >
      {label}
    </button>
  );
}
