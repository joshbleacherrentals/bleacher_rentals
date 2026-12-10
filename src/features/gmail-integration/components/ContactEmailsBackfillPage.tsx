"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import type { HistoryBatchResult } from "../server/contactHistory";

type Totals = { pulled: number; blocked: number; emailsAdded: number; bodiesSaved: number };

const MAX_ATTEMPTS = 4;
const RETRY_WAIT_MS = 5_000;

const NO_TOTALS: Totals = { pulled: 0, blocked: 0, emailsAdded: 0, bodiesSaved: 0 };

type Status =
  | { state: "idle" }
  | { state: "running" }
  | { state: "stopped" }
  | { state: "failed"; error: string }
  | { state: "done" };

async function runBatch(skip: string[]): Promise<HistoryBatchResult> {
  const res = await fetch("/api/gmail/contact-history-backfill", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ skip }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed with status ${res.status}.`);
  return body as HistoryBatchResult;
}

/**
 * Dev Tools → Contact Emails Backfill: saves every contact's email history from every company
 * mailbox, with the emails' bodies, so nobody has to pull a contact by hand. About 25 seconds of
 * contacts per call, until none are left. A contact is marked done for its address as soon as it
 * is pulled, so this can be stopped and started again at any time without redoing anyone. Bodies
 * it had no time for load when opened, or with Email Bodies Backfill.
 */
export default function ContactEmailsBackfillPage() {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [totals, setTotals] = useState<Totals>(NO_TOTALS);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [failures, setFailures] = useState<{ id: string; error: string }[]>([]);
  const stopRequested = useRef(false);

  const run = async () => {
    stopRequested.current = false;
    setStatus({ state: "running" });
    setTotals(NO_TOTALS);
    setFailures([]);
    const failed: { id: string; error: string }[] = [];

    for (;;) {
      if (stopRequested.current) {
        setStatus({ state: "stopped" });
        return;
      }
      let result: HistoryBatchResult | null = null;
      // A call can run past the 60-second limit on a slow contact; what it finished is saved, so
      // ask again a few times before giving up.
      for (let attempt = 1; !result; attempt++) {
        try {
          result = await runBatch(failed.map((f) => f.id));
        } catch (e) {
          if (attempt >= MAX_ATTEMPTS || stopRequested.current) {
            setStatus({
              state: "failed",
              error: e instanceof Error ? e.message : "Request failed.",
            });
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, RETRY_WAIT_MS));
        }
      }
      failed.push(...result.failed);
      setFailures([...failed]);
      setTotals((t) => ({
        pulled: t.pulled + result.pulled,
        blocked: t.blocked + result.blocked,
        emailsAdded: t.emailsAdded + result.emailsAdded,
        bodiesSaved: t.bodiesSaved + result.bodiesSaved,
      }));
      setRemaining(Math.max(0, result.remaining - failed.length));
      // Nobody done this batch: what is left is only what keeps failing.
      if (result.pulled + result.blocked === 0) {
        setStatus({ state: "done" });
        return;
      }
    }
  };

  const running = status.state === "running";

  return (
    <div className="p-6 max-w-2xl">
      <PageHeader
        title="Contact Emails Backfill"
        subtitle="Saves every contact's emails from every company mailbox, with their contents, so each contact's Emails tab is complete without anyone pressing Pull from Gmail. Safe to stop and run again: a contact is only done once per email address."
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
            {status.state === "running" && "Pulling…"}
            {status.state === "stopped" && "Stopped."}
            {status.state === "done" &&
              (failures.length === 0 ? "Done." : `Done, except ${failures.length} that failed.`)}
            {status.state === "failed" && <span className="text-red-600">{status.error}</span>}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-gray-600">Contacts left</dt>
            <dd>{remaining ?? "…"}</dd>
            <dt className="text-gray-600">Contacts pulled</dt>
            <dd>{totals.pulled}</dd>
            <dt className="text-gray-600">Skipped (company or blocked address)</dt>
            <dd>{totals.blocked}</dd>
            <dt className="text-gray-600">Emails saved</dt>
            <dd>{totals.emailsAdded}</dd>
            <dt className="text-gray-600">Bodies saved</dt>
            <dd>{totals.bodiesSaved}</dd>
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
