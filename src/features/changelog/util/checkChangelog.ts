import type { Release } from "../releases/types";
import { VERSION_PATTERN } from "./compareVersions";

export type CheckInput = {
  /** version field from package.json on the PR head */
  headVersion: string;
  /** version field from package.json on the target branch */
  baseVersion: string;
  /** the release for headVersion in releases/index.ts, or null if it is not listed there */
  release: Release | null;
  /** paths added in this PR relative to the target branch */
  addedFiles: string[];
};

export type CheckResult = { ok: true } | { ok: false; reason: string };

export const releasePath = (version: string) =>
  `src/features/changelog/releases/${version}/index.ts`;

/** Shorter than this is a placeholder, not something to read. */
const MIN_BLURB_CHARS = 20;

export function checkChangelog(input: CheckInput): CheckResult {
  const { headVersion, baseVersion, release, addedFiles } = input;
  const path = releasePath(headVersion);
  const fail = (reason: string): CheckResult => ({ ok: false, reason });

  if (!VERSION_PATTERN.test(headVersion)) {
    return fail(`package.json version "${headVersion}" is not major.minor.patch.`);
  }
  if (headVersion === baseVersion) {
    return fail(
      `package.json version is still ${baseVersion}. Bump it and add ${path} describing what changed.`,
    );
  }
  if (addedFiles.includes(`versions/${headVersion}.md`)) {
    return fail(
      `versions/${headVersion}.md is the old format, which nothing reads anymore. ` +
        `Write the release in ${path} instead.`,
    );
  }
  if (!release) {
    return fail(
      `Version was bumped to ${headVersion}, but there is no such release. ` +
        `Add ${path} and list it in releases/index.ts.`,
    );
  }
  if (!release.title.trim() || release.blurb.trim().length < MIN_BLURB_CHARS) {
    return fail(`${path} needs a title, and a blurb of one or two sentences.`);
  }
  if (!release.changes.some((change) => change.title.trim() && change.details.trim())) {
    return fail(`${path} describes no changes.`);
  }
  if (release.releasedOn) {
    return fail(`Remove releasedOn from ${path}: the deploy records the day by itself.`);
  }
  if (!addedFiles.includes(path)) {
    return fail(
      `${path} exists but was not added by this pull request. Each release needs its own new page.`,
    );
  }
  return { ok: true };
}
