import type { Release } from "../../src/features/changelog/releases/types";

/**
 * The releases, for a script. Their examples are React components with CSS modules, which only the
 * app's bundler understands: here a stylesheet is an empty object, and nothing is ever rendered.
 */
export function loadReleases(): Release[] {
  require.extensions[".css"] = (module) => {
    module.exports = {};
  };
  return (require("../../src/features/changelog/releases") as { RELEASES: Release[] }).RELEASES;
}
