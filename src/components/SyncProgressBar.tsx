"use client";

import { useEffect, useState } from "react";
import { useStatus } from "@powersync/react";
import {
  describeSyncProgress,
  SMALL_DOWNLOAD_DELAY_MS,
} from "@/lib/powersync/describeSyncProgress";

/**
 * A thin bar under the header's right-hand links. It fills while PowerSync downloads a lot of data
 * to the local database (a new role, a database reset, a first visit), and pulses while a download
 * with no figures lasts more than a second (a role removed: the device only drops rows). It renders
 * nothing the rest of the time. Place it inside a `relative` box: it sticks to that box's bottom
 * edge. The rules for when it shows live in `describeSyncProgress`.
 */
export function SyncProgressBar() {
  const status = useStatus();
  const downloading = status.dataFlowStatus.downloading ?? false;

  // The only clock in the feature: whether this download has outlasted an ordinary edit. Flipping
  // `downloading` restarts it, so a run of short downloads never adds up to a pulse.
  const [downloadIsLong, setDownloadIsLong] = useState(false);
  useEffect(() => {
    if (!downloading) return;
    const timer = setTimeout(() => setDownloadIsLong(true), SMALL_DOWNLOAD_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setDownloadIsLong(false);
    };
  }, [downloading]);

  const view = describeSyncProgress({
    connecting: status.connecting,
    connected: status.connected,
    hasSynced: status.hasSynced,
    downloading,
    downloadIsLong,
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
