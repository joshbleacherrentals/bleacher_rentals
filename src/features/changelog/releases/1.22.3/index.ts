import type { Release } from "../types";

export const release: Release = {
  version: "1.22.3",
  releasedOn: "2026-11-09",
  title: "Groundwork for new features",
  blurb: "Nothing changes for you. The app can now run Python, which later features need.",
  changes: [
    {
      slug: "python",
      title: "Behind the scenes: the app can now run Python",
      area: "general",
      summary: "A hidden test page.",
      big: true,
      details: `**Nothing changes in how you book events or work with drivers.** We added a small hidden test page at \`/api/py/health\` that only shows a short "Python is running" message to people who are signed in. It is groundwork for future features that need Python. If you are not signed in, you cannot see it.`,
    },
  ],
};
