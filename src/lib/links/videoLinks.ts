import { splitLinks } from "./links";
import { parseLoomEmbedUrl } from "./loomEmbed";

/** A link to a video on another site that can be played inside Dash. */
export type VideoLink = {
  site: "YouTube" | "Loom";
  /** The page on that site. */
  href: string;
  /** The player, which starts at once: it is only loaded after a click. */
  playerUrl: string;
  /** Where the site gives the title and the picture (oEmbed). */
  infoUrl: string;
};

/** "90", "90s" and "1m30s" are all 90 seconds. */
function seconds(time: string | null): number {
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(time ?? "");
  if (!match) return 0;
  const [, h, m, s] = match.map((n) => Number(n ?? 0));
  return h * 3600 + m * 60 + s;
}

function youTubeId(url: URL): string | null {
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  const [first, second] = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = first;
  else if (host === "youtube.com") {
    if (first === "watch") id = url.searchParams.get("v");
    else if (["shorts", "live", "embed"].includes(first)) id = second;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

/** Null for any link that is not a YouTube or Loom video. Only the video's id and start time are kept. */
export function parseVideoLink(href: string): VideoLink | null {
  if (!URL.canParse(href)) return null;
  const url = new URL(href);
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  url.protocol = "https:";
  const start = seconds(url.searchParams.get("t") ?? url.searchParams.get("start"));

  const id = youTubeId(url);
  if (id) {
    const page = `https://www.youtube.com/watch?v=${id}`;
    return {
      site: "YouTube",
      href,
      // YouTube's own address for a player that sets no cookies before it plays.
      playerUrl: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ""}`,
      infoUrl: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`,
    };
  }
  const loom = parseLoomEmbedUrl(url.href);
  if (loom) {
    const page = loom.replace("/embed/", "/share/");
    return {
      site: "Loom",
      href,
      playerUrl: `${loom}?autoplay=1${start ? `&t=${start}` : ""}`,
      infoUrl: `https://www.loom.com/v1/oembed?url=${encodeURIComponent(page)}`,
    };
  }
  return null;
}

/** More than this in one message stay plain links. */
const MAX_VIDEOS = 3;

/** The videos a text links to, each once. */
export function videoLinksOf(text: string): VideoLink[] {
  const videos = new Map<string, VideoLink>();
  for (const part of splitLinks(text)) {
    const video = part.type === "link" ? parseVideoLink(part.href) : null;
    if (video && !videos.has(video.infoUrl)) videos.set(video.infoUrl, video);
  }
  return [...videos.values()].slice(0, MAX_VIDEOS);
}
