import {
  isStoredKind,
  toCommunicationRow,
  type AlloAttachmentRow,
  type AlloCommunicationRow,
  type AlloItem,
} from "../logic/toCommunicationRow";

// Allô Backfill (Dev Tools): copies Allô's calls and texts into AlloCommunications one page at a
// time, newest first. The page calls it again and again until Allô has no more pages.
//
// It never relies on where it stopped. Each page skips the items we already have, so a run can be
// stopped and started again later from page 1: pages it already copied cost one search and add
// nothing, and anything new since (or missed) is added and counted.

/** Items per Allô search. Allô allows 100; 50 keeps a page of new calls well within 10 seconds. */
export const BACKFILL_PAGE_SIZE = 50;
/** Calls fetched from Allô at once. */
const DETAIL_CONCURRENCY = 10;
/**
 * At most one call fetch starts this often: about 14 a second, under Allô's 20 a second, leaving
 * room for the webhook on the same key. Concurrency alone is not enough: close to Allô (on Vercel)
 * each fetch is quick, and 10 at a time went past 20 a second.
 */
export const DETAIL_START_INTERVAL_MS = 70;

export type BackfillDeps = {
  /** POST /v2/api/conversations/items/search. */
  search: (body: { page: number; size: number }) => Promise<{
    data: AlloItem[];
    pagination: { page: number; total_pages: number; total_count: number; has_more: boolean };
  }>;
  /** GET /v2/api/conversations/items/{id}?extend=transcript, the item itself (Allô's `data`). */
  getItem: (id: string) => Promise<AlloItem>;
  /** Which of these Allô ids are already stored. */
  existingIds: (alloIds: string[]) => Promise<Set<string>>;
  /** Upserts the rows on allo_id and the attachments on (communication, file name). */
  save: (rows: { row: AlloCommunicationRow; attachments: AlloAttachmentRow[] }[]) => Promise<void>;
  now: () => string;
  /** Waits; tests pass one that does not. Defaults to setTimeout. */
  sleep?: (ms: number) => Promise<void>;
};

export type BackfillPageResult = {
  page: number;
  totalPages: number;
  totalCount: number;
  hasMore: boolean;
  /** Items on this page. */
  scanned: number;
  /** Calls and texts we already had. */
  alreadyHad: number;
  /** Calls and texts copied now. */
  added: number;
  /** Faxes and anything else that is not a call or a text, or is missing its basics. */
  skipped: number;
};

export async function backfillPage(page: number, deps: BackfillDeps): Promise<BackfillPageResult> {
  const { data, pagination } = await deps.search({ page, size: BACKFILL_PAGE_SIZE });

  const stored = data.filter(isStoredKind).filter((i) => typeof i.id === "string");
  const have = await deps.existingIds(stored.map((i) => i.id as string));
  const missing = stored.filter((i) => !have.has(i.id as string));

  // Search results carry no summary or transcript, so each new call is fetched on its own. A
  // text is complete in the search result.
  const calls = missing.filter((item) => item.type === "CALL");
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const start = Date.now();
  const fetched = await mapLimit(calls, DETAIL_CONCURRENCY, async (item, i) => {
    const delay = start + i * DETAIL_START_INTERVAL_MS - Date.now();
    if (delay > 0) await sleep(delay);
    return deps.getItem(item.id as string);
  });
  const byId = new Map(calls.map((item, i) => [item.id, fetched[i]]));
  const full = missing.map((item) => byId.get(item.id) ?? item);

  const now = deps.now();
  const rows = full
    .map((item) => toCommunicationRow(item, now))
    .filter((r): r is NonNullable<typeof r> => r !== null);
  if (rows.length > 0) await deps.save(rows);

  return {
    page: pagination.page,
    totalPages: pagination.total_pages,
    totalCount: pagination.total_count,
    hasMore: pagination.has_more,
    scanned: data.length,
    alreadyHad: stored.length - missing.length,
    added: rows.length,
    skipped: data.length - stored.length + (missing.length - rows.length),
  };
}

/** Runs `fn` over `items`, at most `limit` at a time, keeping their order. */
async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
