"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import type { BackfillPageResult } from "../server/backfillPage";

type Totals = { scanned: number; alreadyHad: number; added: number; skipped: number };
const NO_TOTALS: Totals = { scanned: 0, alreadyHad: 0, added: 0, skipped: 0 };

/** A failed page is tried this many times, waiting a little longer each time, before stopping. */
const ATTEMPTS = 3;

type Status =
  | { state: "idle" }
  | { state: "running" }
  | { state: "stopped" }
  | { state: "failed"; error: string }
  | { state: "done" };

async function runPage(page: number): Promise<BackfillPageResult> {
  const res = await fetch("/api/allo/backfill", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ page }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed with status ${res.status}.`);
  return body as BackfillPageResult;
}

/**
 * Dev Tools → Allô Backfill: copies every Allô call and text into AlloCommunications, a page at a
 * time, newest first. Already-copied items are skipped, so it can always be started over: a rerun
 * after a stop, or after the webhook is on, only adds what is missing.
 */
export default function AlloBackfillPage() {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState<number | null>(null);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [totals, setTotals] = useState<Totals>(NO_TOTALS);
  const stopRequested = useRef(false);

  const run = async (fromPage: number, keepTotals: boolean) => {
    stopRequested.current = false;
    setStatus({ state: "running" });
    if (!keepTotals) setTotals(NO_TOTALS);

    let current = fromPage;
    for (;;) {
      if (stopRequested.current) {
        setPage(current);
        setStatus({ state: "stopped" });
        return;
      }
      setPage(current);

      let result: BackfillPageResult | null = null;
      let lastError = "";
      for (let attempt = 1; attempt <= ATTEMPTS && !result; attempt++) {
        try {
          result = await runPage(current);
        } catch (e) {
          lastError = e instanceof Error ? e.message : "Request failed.";
          if (attempt < ATTEMPTS) await new Promise((r) => setTimeout(r, 2000 * attempt));
        }
      }
      if (!result) {
        setStatus({ state: "failed", error: `Page ${current}: ${lastError}` });
        return;
      }

      const r = result;
      setTotalPages(r.totalPages);
      setTotalCount(r.totalCount);
      setTotals((t) => ({
        scanned: t.scanned + r.scanned,
        alreadyHad: t.alreadyHad + r.alreadyHad,
        added: t.added + r.added,
        skipped: t.skipped + r.skipped,
      }));
      if (!r.hasMore) {
        setStatus({ state: "done" });
        return;
      }
      current += 1;
    }
  };

  const running = status.state === "running";
  const canContinue = status.state === "stopped" || status.state === "failed";

  return (
    <div className="p-6 max-w-2xl">
      <PageHeader
        title="Allô Backfill"
        subtitle="Copies every Allô call and text into the database, newest first. Anything already copied is skipped, so you can stop and start over at any time: a rerun only adds what is missing."
      />

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => run(1, false)} disabled={running}>
          {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {status.state === "idle" ? "Start" : "Start over"}
        </Button>
        {canContinue && (
          <Button variant="outline" onClick={() => run(page, true)}>
            Continue from page {page}
          </Button>
        )}
        {running && (
          <Button variant="outline" onClick={() => (stopRequested.current = true)}>
            Stop after this page
          </Button>
        )}
      </div>

      {status.state !== "idle" && (
        <div className="mt-6 rounded border bg-gray-50 p-4 text-sm">
          <p className="font-medium">
            {status.state === "running" && `Page ${page}${totalPages ? ` of ${totalPages}` : ""}…`}
            {status.state === "stopped" && `Stopped before page ${page}.`}
            {status.state === "done" &&
              (totals.added === 0
                ? "Done. Nothing was missing."
                : `Done. ${totals.added} ${totals.added === 1 ? "call or text was" : "calls and texts were"} added.`)}
            {status.state === "failed" && <span className="text-red-600">{status.error}</span>}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-gray-600">In Allô</dt>
            <dd>{totalCount ?? "…"}</dd>
            <dt className="text-gray-600">Checked</dt>
            <dd>{totals.scanned}</dd>
            <dt className="text-gray-600">Added now</dt>
            <dd>{totals.added}</dd>
            <dt className="text-gray-600">Already copied</dt>
            <dd>{totals.alreadyHad}</dd>
            <dt className="text-gray-600">Skipped (faxes and the like)</dt>
            <dd>{totals.skipped}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
