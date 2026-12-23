import type { ComponentType } from "react";
import type { AreaKey } from "./areas";

/** One change in a release: a section on the release's page. */
export type ReleaseChange = {
  /** The end of its link, "#files-in-chats". Unique in the release; never change it once released. */
  slug: string;
  title: string;
  area: AreaKey;
  /** One sentence, for search results. */
  summary: string;
  /** Markdown, shown on the release's page. */
  details: string;
  /** What people will notice. These come first; the rest is under "Also in this release". */
  big?: boolean;
  /**
   * An example over the text, in the release's own `demos` folder. It is made of copies of the app's
   * components, never the live ones, so that an old release keeps showing the app as it was.
   */
  Demo?: ComponentType;
  /** Where to try it in the app. */
  tryIt?: { label: string; href: string };
};

export type Release = {
  version: string;
  /**
   * YYYY-MM-DD, only in releases up to 1.51.0. Leave it out: the deploy records the day in the
   * ChangeLog table, and the page reads it from there.
   */
  releasedOn?: string;
  /** What the release is about, in a few words. */
  title: string;
  /** One or two sentences about the whole release. */
  blurb: string;
  /**
   * Opens the release over the app, once for each person, the next time they load it. Only for a
   * release worth stopping everyone for; the others get the "New" badge and the dot in the list.
   */
  announce?: boolean;
  changes: ReleaseChange[];
  /** Markdown: who can do what. Folded away on the page. */
  permissions?: string;
};
