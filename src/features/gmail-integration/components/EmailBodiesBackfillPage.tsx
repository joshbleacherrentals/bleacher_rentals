"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import type { DetailsBackfillResult } from "../server/detailsBackfill";

type Totals = { saved: number; gone: number };

type Status =
  | { state: "idle" }
  | { state: "running" }
  | { state: "stopped" }
  | { state: "failed"; error: string }
  | { state: "done" };

async function runBatch(skip: string[]): Promise<DetailsBackfillResult> {
  const res = await fetch("/api/gmail/details-backfill", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ skip }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed with status ${res.status}.`);
  return body as DetailsBackfillResult;
}

/**
 * Dev Tools → Email Bodies Backfill: saves from Gmail the body and files of every email saved
 * before bodies were saved with the email, so opening any email reads it from our database. A
 * batch at a time until none are left; it can be stopped and started again at any time.
 */
export default function EmailBodiesBackfillPage() {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [totals, setTotals] = useState<Totals>({ saved: 0, gone: 0 });
  const [remaining, setRemaining] = useState<number | null>(null);
  const [failures, setFailures] = useState<{ id: string; error: string }[]>([]);
  const stopRequested = useRef(false);

  const run = async () => {
    stopRequested.current = false;
    setStatus({ state: "running" });
    setTotals({ saved: 0, gone: 0 });
    setFailures([]);
    const failed: { id: string; error: string }[] = [];

    for (;;) {
      if (stopRequested.current) {
        setStatus({ state: "stopped" });
        return;
      }
      let result: DetailsBackfillResult;
      try {
        result = await runBatch(failed.map((f) => f.id));
      } catch (e) {
        setStatus({ state: "failed", error: e instanceof Error ? e.message : "Request failed." });
        return;
      }
      failed.push(...result.failed);
      setFailures([...failed]);
      setTotals((t) => ({ saved: t.saved + result.saved, gone: t.gone + result.gone }));
      setRemaining(Math.max(0, result.remaining - failed.length));
      // Nothing done this batch: what is left is only what keeps failing.
      if (result.saved + result.gone === 0) {
        setStatus({ state: "done" });
        return;
      }
    }
  };

  const running = status.state === "running";

  return (
    <div className="p-6 max-w-2xl">
      <PageHeader
        title="Email Bodies Backfill"
        subtitle="Saves from Gmail the body and files of every email saved before they were saved with the email, so every email opens from our own database. Safe to stop and run again: it only does what is missing."
      />

      <div className="flex flex-wrap gap-2">
        <Button onClick={run} disabled={running}>
          {running && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {status.state === "idle" ? "Start" : "Run again"}
        </Button>
        {running && (
          <Button variant="outline" onClick={() => (stopRequested.current = true)}>
            Stop after this batch
          </Button>
        )}
      </div>

      {status.state !== "idle" && (
        <div className="mt-6 rounded border bg-gray-50 p-4 text-sm">
          <p className="font-medium">
            {status.state === "running" && "Saving…"}
            {status.state === "stopped" && "Stopped."}
            {status.state === "done" &&
              (failures.length === 0 ? "Done." : `Done, except ${failures.length} that failed.`)}
            {status.state === "failed" && <span className="text-red-600">{status.error}</span>}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-gray-600">Left to do</dt>
            <dd>{remaining ?? "…"}</dd>
            <dt className="text-gray-600">Saved now</dt>
            <dd>{totals.saved}</dd>
            <dt className="text-gray-600">No longer in Gmail</dt>
            <dd>{totals.gone}</dd>
            <dt className="text-gray-600">Failed</dt>
            <dd>{failures.length}</dd>
          </dl>
          {failures.length > 0 && (
            <ul className="mt-3 max-h-48 overflow-auto text-xs text-red-600">
              {failures.map((f) => (
                <li key={f.id}>
                  {f.id}: {f.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
