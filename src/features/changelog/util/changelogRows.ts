import type { Release } from "../releases/types";
import { compareVersions } from "./compareVersions";

/**
 * The ChangeLog rows a deploy still has to add, oldest first. A release that is written but not part of
 * this deploy yet (newer than package.json) waits for its own.
 */
export function changelogRows(
  releases: Pick<Release, "version" | "title" | "blurb">[],
  { deployed, existing }: { deployed: string; existing: Set<string> },
): { version: string; body_md: string }[] {
  return releases
    .filter(({ version }) => !existing.has(version) && compareVersions(version, deployed) <= 0)
    .sort((a, b) => compareVersions(a.version, b.version))
    .map(({ version, title, blurb }) => ({ version, body_md: `${title}\n\n${blurb}` }));
}
