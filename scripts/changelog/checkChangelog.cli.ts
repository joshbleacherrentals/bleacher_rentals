/**
 * CI entry point for the changelog PR gate: a release needs a new version and its own page on
 * /changelog (src/features/changelog/releases/<version>/).
 *
 * Usage: tsx scripts/changelog/checkChangelog.cli.ts <targetBranch>
 *
 * Assumes the target branch has been fetched (actions/checkout with
 * fetch-depth: 0, plus an explicit `git fetch origin <target>`).
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { checkChangelog } from "../../src/features/changelog/util/checkChangelog";
import { loadReleases } from "./loadReleases";

function git(args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
}

const target = process.argv[2];
if (!target) {
  console.error("usage: checkChangelog.cli.ts <targetBranch>");
  process.exit(2);
}

const ref = `origin/${target}`;

const headVersion = JSON.parse(readFileSync("package.json", "utf8")).version as string;

let baseVersion: string;
try {
  baseVersion = JSON.parse(git(["show", `${ref}:package.json`])).version as string;
} catch {
  console.error(`Could not read package.json from ${ref}. Is the branch fetched?`);
  process.exit(2);
}

const release = loadReleases().find((r) => r.version === headVersion) ?? null;

// Files added relative to the merge base with the target branch. Without --no-renames, a page written
// from an older one could count as renamed or copied instead of added.
const addedFiles = git(["diff", "--name-only", "--no-renames", "--diff-filter=A", `${ref}...HEAD`])
  .split("\n")
  .filter(Boolean);

const result = checkChangelog({ headVersion, baseVersion, release, addedFiles });

if (!result.ok) {
  console.error(`\n✖ Changelog check failed\n\n  ${result.reason}\n`);
  console.error(`  Target branch ${target} is at version ${baseVersion}.`);
  console.error(
    `  In Claude Code, /changelog <PR number> writes the page and bumps the version.\n`,
  );
  process.exit(1);
}

console.log(`✔ Changelog check passed — ${headVersion}: ${release?.title}`);
