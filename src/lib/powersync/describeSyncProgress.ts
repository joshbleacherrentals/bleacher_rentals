/**
 * What the header's sync bar shows, decided from the SDK's status. A pure function, so the rules
 * are tested without a browser or the SDK; `SyncProgressBar` is the thin shell that feeds it.
 *
 * The signal is `status.downloadProgress`: it exists only while a sync iteration is downloading
 * rows (a new role brings new buckets, a database reset replaces them) and is `null` otherwise.
 * The SDK calls it an approximation: data arrives in bulk, so the number jumps rather than creeps.
 */

/**
 * A download smaller than this is not worth a bar: a changed card is a few operations and lasts a
 * few milliseconds, so the bar would only flash on every edit. A device that has never synced
 * shows its bar whatever the size.
 */
export const MIN_VISIBLE_OPERATIONS = 100;

/**
 * How long a download with no figures worth showing (a handful of operations, or none at all, as
 * when a role is removed and the device only drops rows) must last before the bar pulses for it.
 * Ordinary edits finish in milliseconds and never reach it.
 */
export const SMALL_DOWNLOAD_DELAY_MS = 1000;

export type SyncProgressInput = {
  connecting: boolean;
  connected: boolean;
  /** `undefined` while the SDK has not read it yet: that is not the same as `false`. */
  hasSynced: boolean | undefined;
  /** The SDK's `dataFlowStatus.downloading`: true from the checkpoint until its changes are applied. */
  downloading: boolean;
  /**
   * True once `downloading` has stayed true for `SMALL_DOWNLOAD_DELAY_MS`. The caller measures the
   * time, so the rules here stay free of clocks.
   */
  downloadIsLong: boolean;
  /** The SDK's `downloadProgress`, or null when it reports no figures. */
  progress: { totalOperations: number; downloadedFraction: number } | null;
};

export type SyncProgressView =
  | { kind: "hidden" }
  /** Busy, but there is no number to show: a first download not yet started, or a download with no operations. */
  | { kind: "indeterminate" }
  | { kind: "determinate"; percent: number };

function toPercent(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  // Floor, so 100 means "all received", never "almost".
  return Math.min(100, Math.max(0, Math.floor(fraction * 100)));
}

export function describeSyncProgress(input: SyncProgressInput): SyncProgressView {
  const neverSynced = input.hasSynced === false;

  if (input.progress && (neverSynced || input.progress.totalOperations >= MIN_VISIBLE_OPERATIONS)) {
    return { kind: "determinate", percent: toPercent(input.progress.downloadedFraction) };
  }

  if (neverSynced && (input.connecting || input.connected)) return { kind: "indeterminate" };

  // A download with nothing worth a percentage: pulse only once it has outlasted an ordinary edit.
  // `downloading` is checked again here because the long flag is cleared one render after it ends.
  if (input.downloading && input.downloadIsLong) return { kind: "indeterminate" };

  return { kind: "hidden" };
}
