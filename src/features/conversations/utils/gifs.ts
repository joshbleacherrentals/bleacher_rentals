// GIFs from KLIPY (docs/specs/conversations-01-internal-chat.md §13). Its rules
// (docs.klipy.com/integration-requirements) shape this file: the browser asks KLIPY itself, never
// through our server; links are used exactly as given; results keep their order; no copy is kept.

const API = "https://api.klipy.com/api/v1";
const PER_PAGE = 30;

/** Null: the app has no key, and the "+" menu leaves GIFs out. */
export const KLIPY_API_KEY = process.env.NEXT_PUBLIC_KLIPY_API_KEY || null;

/** The GIF of a message, as it is stored with it. */
export type MessageGif = {
  url: string;
  slug: string;
  title: string;
  width: number | null;
  height: number | null;
};

/** A GIF in the picker's grid. */
export type GifResult = MessageGif & { previewUrl: string };

export type GifPage = { gifs: GifResult[]; page: number; hasNext: boolean };

/** Why the grid is empty, in words for the person looking at it. */
export class GifSearchError extends Error {
  constructor(
    message: string,
    /** Trying again at once would only fail again. */
    readonly final: boolean,
  ) {
    super(message);
  }
}

/** The database accepts no other link (`conversation_messages_gif_from_klipy`). */
export const isKlipyUrl = (url: string): boolean =>
  /^https:\/\/([a-z0-9-]+\.)*klipy\.com\//.test(url);

type ApiFile = { url?: string; width?: number; height?: number };
type ApiItem = {
  slug?: string;
  title?: string;
  file?: Partial<Record<"hd" | "md" | "sm" | "xs", { webp?: ApiFile; gif?: ApiFile }>>;
};
type ApiResponse = {
  data?: { data?: ApiItem[]; current_page?: number; has_next?: boolean };
};

/** WebP moves like a GIF at about a tenth of the size. */
function fileOf(item: ApiItem, sizes: ("hd" | "md" | "sm" | "xs")[]): ApiFile | null {
  for (const size of sizes) {
    for (const file of [item.file?.[size]?.webp, item.file?.[size]?.gif]) {
      if (file?.url && isKlipyUrl(file.url)) return file;
    }
  }
  return null;
}

export function parseGifPage(response: ApiResponse, page: number): GifPage {
  const gifs = (response.data?.data ?? []).flatMap((item): GifResult[] => {
    const full = fileOf(item, ["hd", "md", "sm"]);
    const preview = fileOf(item, ["sm", "xs", "md", "hd"]);
    if (!item.slug || !full?.url || !preview?.url) return [];
    return [
      {
        slug: item.slug,
        title: item.title?.trim() || "GIF",
        url: full.url,
        width: full.width || null,
        height: full.height || null,
        previewUrl: preview.url,
      },
    ];
  });
  return { gifs, page, hasNext: response.data?.has_next === true };
}

/** One page of GIFs: those that match, or the trending ones when nothing is typed. */
export async function fetchGifs(
  apiKey: string,
  query: string,
  page: number,
  signal?: AbortSignal,
): Promise<GifPage> {
  const params = new URLSearchParams({
    page: String(page),
    per_page: String(PER_PAGE),
    // The strictest level: this is a work chat.
    content_filter: "high",
    format_filter: "webp,gif",
  });
  if (query) params.set("q", query);

  const res = await fetch(
    `${API}/${encodeURIComponent(apiKey)}/gifs/${query ? "search" : "trending"}?${params}`,
    { signal },
  );
  if (res.status === 429) {
    throw new GifSearchError("Too many GIF searches right now. Try again later.", true);
  }
  if (!res.ok) throw new GifSearchError("GIFs could not be loaded.", res.status < 500);
  return parseGifPage(await res.json(), page);
}

/** Tells KLIPY a GIF was sent, which improves its search. No one is named, and a failure is ignored. */
export function reportGifShared(apiKey: string, slug: string, query: string): void {
  void fetch(`${API}/${encodeURIComponent(apiKey)}/gifs/share/${encodeURIComponent(slug)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query ? { q: query } : {}),
  }).catch(() => {});
}
