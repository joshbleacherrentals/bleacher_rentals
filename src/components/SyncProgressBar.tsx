"use client";

import { useStatus } from "@powersync/react";
import { describeSyncProgress } from "@/lib/powersync/describeSyncProgress";

/**
 * A thin bar under the header's right-hand links that fills while PowerSync downloads data to the
 * local database (a new role, a database reset, a first visit). It renders nothing the rest of the
 * time. Place it inside a `relative` box: it sticks to that box's bottom edge. The rules for when
 * it shows live in `describeSyncProgress`.
 */
export function SyncProgressBar() {
  const status = useStatus();

  const view = describeSyncProgress({
    connecting: status.connecting,
    connected: status.connected,
    hasSynced: status.hasSynced,
    progress: status.downloadProgress,
  });

  if (view.kind === "hidden") return null;

  const determinate = view.kind === "determinate";
  const title = determinate ? `Syncing data… ${view.percent}%` : "Syncing data…";

  return (
    <div
      role="progressbar"
      aria-label="Syncing data"
      aria-valuemin={determinate ? 0 : undefined}
      aria-valuemax={determinate ? 100 : undefined}
      aria-valuenow={determinate ? view.percent : undefined}
      title={title}
      data-testid="sync-progress-bar"
      className="absolute inset-x-0 -bottom-1 h-1 overflow-hidden rounded-full bg-white/20"
    >
      <div
        className={
          determinate
            ? "h-full rounded-full bg-white transition-[width] duration-300"
            : "h-full rounded-full bg-white/70 animate-pulse"
        }
        style={{ width: determinate ? `${view.percent}%` : "100%" }}
      />
    </div>
  );
}
