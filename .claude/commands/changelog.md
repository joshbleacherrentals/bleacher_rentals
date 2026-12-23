---
description: Build the release's What's New page for a PR and bump the version
argument-hint: <PR number>
---

Build the What's New page (`/changelog`) of the release in PR
https://github.com/joshbleacherrentals/bleacher_rentals/pull/$1

Each release is a page made of code: `src/features/changelog/releases/<version>/`. There are no
markdown files in `versions/` anymore; never create one. Read the newest release in that folder first
and match its structure, tone and quality. `1.52.0` is the model.

Read the **whole** PR (every commit and every changed file, not just the description), then:

1. **Pick the version**, from the current one in `package.json`, in proportion to what the PR contains
   (patch for fixes, minor for new features, major for breaking changes). If `releases/index.ts` already
   has a release newer than `package.json`, someone started this one: use that version and complete it.
   If the version is already taken on `origin/develop`, take the next one.
2. **Write `src/features/changelog/releases/<version>/index.ts`** (types in `../types.ts`).
3. **Build the examples** in `releases/<version>/demos/`.
4. **List it** in `src/features/changelog/releases/index.ts`, newest first.
5. **Set `version` in `package.json`** (and `package-lock.json`, if it carries the old number) to the
   same number.
6. **Check it** (below).

## What goes in `index.ts`

- `title`: the release in a few words. `blurb`: one or two sentences about the whole release.
- **No `releasedOn`.** The deploy records the day in the database and the page reads it from there.
- `changes`, in order of importance. `big: true` for what people will notice, usually one to four, each
  with a `Demo`. The rest are small and appear under "Also in this release".
- Each change: a `slug` (its link, never changed after release), a `title`, one `area` from
  `../areas.ts`, a one-sentence `summary` for search, `details` in markdown, and `tryIt` when there is a
  page to open.
- `announce`: `true` opens this release full-screen over the app, once for each person, the next time
  they load it. **If the person asking said whether to announce it, do that. If they said nothing, you
  decide.** Announce when it changes how account managers or admins do something they do every week, or
  adds something they would want and not find by themselves. Do not announce fixes, small
  improvements, changes for a few people, or a second release within a week of an announced one unless
  it is clearly bigger: a window that opens too often is closed unread. When in doubt, leave it out.
  Always say in your report whether it is announced, and why in one sentence.
- `permissions`: who can do what, when the release changes it. It must agree with
  `permissionPageData.ts`.

## Who is reading this

Two audiences, neither technical:

- **Account managers**, whose day-to-day is booking events and coordinating drivers. They care about
  what changes in the work they do every day.
- **Admins**, who run the company. They care about maintenance, practicality, and whether the software
  is making jobs easier over the long term.

Write to them, not to developers:

- **Short and to the point.** Only what people will care about. Leave out refactors, dependency bumps
  and plumbing unless they change something visible.
- **Say where it is:** the page, the window, the button, the tab.
- Lead with what changed for the reader, not with how it was built.
- Plain words, short sentences, sentence case, no emoji in titles.

## The examples

Show each big change with a small moving example, not a screenshot. Follow "Release pages" in
`docs/STYLE_GUIDE.md`:

- **Copy the markup** of the real component into `demos/`; never import the live one. Old releases must
  keep the look of their time. `releases.test.ts` fails on any other import than React, `next/image`,
  `lucide-react`, `cn`, `DemoFrame`, `useDemoLoop` and files next to it. Do not import from another
  release's `demos` either: copy it.
- Wrap it in `DemoFrame`. Use `useDemoLoop` for a loop. Its **last step is the still picture** for people
  who asked for less motion, so that step must show the whole story. Give it a fixed height, so the page
  does not jump.
- Clickable only when the click is the point, with a `hint` that says so. Nothing in it saves data.
- Made-up names and numbers only, never a real customer, driver or price.
- A release of small fixes needs no example. Do not invent one.

## Check it

```bash
npx vitest run src/features/changelog src/styleGuide.test.ts
npm run tc
npx prettier --check "src/features/changelog/releases/**/*.{ts,tsx,css}"
```

Then open `/changelog/<version>` in the browser if you can sign in, and watch every example play once. If
it is announced, also open any page with `?announce=<version>` to see the window (local only).
If you cannot, say so instead of calling it checked.

The `changelog` job in CI runs `scripts/changelog/checkChangelog.cli.ts`: the version must be bumped, and
its page must be complete, listed, and new in the PR. It looks at **commits**, so commit first to run it
yourself: `npx tsx scripts/changelog/checkChangelog.cli.ts develop`.

Go ahead and write the files directly.
