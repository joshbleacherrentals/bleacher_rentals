"use client";

import { useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/PageHeader";
import type { DraftCleanupResult, FoundDraft } from "../server/draftCleanup";

type Status =
  | { state: "idle" }
  | { state: "running"; dryRun: boolean }
  | { state: "stopped"; dryRun: boolean }
  | { state: "failed"; error: string }
  | { state: "done"; dryRun: boolean };

async function runBatch(after: string | null, dryRun: boolean): Promise<DraftCleanupResult> {
  const res = await fetch("/api/gmail/draft-cleanup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ after, dryRun }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? `Request failed with status ${res.status}.`);
  return body as DraftCleanupResult;
}

/**
 * Dev Tools → Email Drafts Cleanup: Pull from Gmail used to save Gmail drafts as received emails.
 * This checks every saved email that could be one against Gmail, a batch at a time. "Check" only
 * lists the drafts; "Delete drafts" deletes them. Emails Gmail no longer has are left alone.
 */
export default function EmailDraftsCleanupPage() {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [checked, setChecked] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<FoundDraft[]>([]);
  const [deleted, setDeleted] = useState(0);
  const [gone, setGone] = useState(0);
  const [failures, setFailures] = useState<{ id: string; error: string }[]>([]);
  const stopRequested = useRef(false);

  const run = async (dryRun: boolean) => {
    if (
      !dryRun &&
      !window.confirm(
        "Delete every saved email that Gmail says is still a draft? This cannot be undone in the app (the drafts stay in Gmail).",
      )
    ) {
      return;
    }
    stopRequested.current = false;
    setStatus({ state: "running", dryRun });
    setChecked(0);
    setRemaining(null);
    setDrafts([]);
    setDeleted(0);
    setGone(0);
    setFailures([]);

    let after: string | null = null;
    for (;;) {
      if (stopRequested.current) {
        setStatus({ state: "stopped", dryRun });
        return;
      }
      let result: DraftCleanupResult;
      try {
        result = await runBatch(after, dryRun);
      } catch (e) {
        setStatus({ state: "failed", error: e instanceof Error ? e.message : "Request failed." });
        return;
      }
      setChecked((n) => n + result.checked);
      setRemaining(result.remaining);
      setDrafts((d) => [...d, ...result.drafts]);
      setDeleted((n) => n + result.deleted);
      setGone((n) => n + result.gone.length);
      setFailures((f) => [...f, ...result.failed]);
      if (!result.nextAfter) {
        setStatus({ state: "done", dryRun });
        return;
      }
      after = result.nextAfter;
    }
  };

  const running = status.state === "running";
  const dryRun = "dryRun" in status && status.dryRun;

  return (
    <div className="p-6 max-w-3xl">
      <PageHeader
        title="Email Drafts Cleanup"
        subtitle="Pull from Gmail used to save Gmail drafts as if they were received emails. This asks Gmail about every saved received email and deletes the ones that are still drafts there. Check first: it only lists them. Emails Gmail no longer has are left alone."
      />

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => run(true)} disabled={running}>
          {running && dryRun && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Check (no deletes)
        </Button>
        <Button variant="destructive" onClick={() => run(false)} disabled={running}>
          {running && !dryRun && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Delete drafts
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
            {status.state === "running" && (dryRun ? "Checking…" : "Deleting…")}
            {status.state === "stopped" && "Stopped."}
            {status.state === "done" &&
              (failures.length === 0 ? "Done." : `Done, except ${failures.length} that failed.`)}
            {status.state === "failed" && <span className="text-red-600">{status.error}</span>}
          </p>
          <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-gray-600">Checked</dt>
            <dd>{checked}</dd>
            <dt className="text-gray-600">Left to check</dt>
            <dd>{remaining ?? "…"}</dd>
            <dt className="text-gray-600">Drafts found</dt>
            <dd>{drafts.length}</dd>
            <dt className="text-gray-600">Deleted</dt>
            <dd>{deleted}</dd>
            <dt className="text-gray-600">No longer in Gmail (kept)</dt>
            <dd>{gone}</dd>
            <dt className="text-gray-600">Failed</dt>
            <dd>{failures.length}</dd>
          </dl>
          {drafts.length > 0 && (
            <table className="mt-4 w-full text-xs">
              <thead className="text-left text-gray-600">
                <tr>
                  <th className="py-1 pr-2">Mailbox</th>
                  <th className="py-1 pr-2">To</th>
                  <th className="py-1 pr-2">Subject</th>
                  <th className="py-1">Date</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d) => (
                  <tr key={d.id} className="border-t">
                    <td className="py-1 pr-2">{d.mailbox}</td>
                    <td className="py-1 pr-2">{d.to_addresses}</td>
                    <td className="py-1 pr-2">{d.subject || "(no subject)"}</td>
                    <td className="py-1">{d.date ? new Date(d.date).toLocaleString() : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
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
