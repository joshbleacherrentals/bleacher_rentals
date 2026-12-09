import { describe, it, expect } from "vitest";
import {
  describeSyncProgress,
  MIN_VISIBLE_OPERATIONS,
  type SyncProgressInput,
} from "./describeSyncProgress";

const base: SyncProgressInput = {
  connecting: false,
  connected: true,
  hasSynced: true,
  downloading: false,
  downloadIsLong: false,
  progress: null,
};

const downloading = (
  totalOperations: number,
  downloadedFraction: number,
  over: Partial<SyncProgressInput> = {},
): SyncProgressInput => ({
  ...base,
  downloading: true,
  progress: { totalOperations, downloadedFraction },
  ...over,
});

describe("describeSyncProgress", () => {
  it("shows nothing when the device is idle and in sync", () => {
    expect(describeSyncProgress(base)).toEqual({ kind: "hidden" });
  });

  it("shows the percent of a big download (a new role, a database reset)", () => {
    expect(describeSyncProgress(downloading(5000, 0.42))).toEqual({
      kind: "determinate",
      percent: 42,
    });
  });

  it("starts at 0 and only reaches 100 when everything has been received", () => {
    expect(describeSyncProgress(downloading(5000, 0))).toEqual({ kind: "determinate", percent: 0 });
    expect(describeSyncProgress(downloading(5000, 0.996))).toEqual({
      kind: "determinate",
      percent: 99,
    });
    expect(describeSyncProgress(downloading(5000, 1))).toEqual({
      kind: "determinate",
      percent: 100,
    });
  });

  it("keeps a bad fraction inside 0..100", () => {
    expect(describeSyncProgress(downloading(5000, 1.4))).toEqual({
      kind: "determinate",
      percent: 100,
    });
    expect(describeSyncProgress(downloading(5000, -0.2))).toEqual({
      kind: "determinate",
      percent: 0,
    });
    expect(describeSyncProgress(downloading(5000, Number.NaN))).toEqual({
      kind: "determinate",
      percent: 0,
    });
  });

  it("hides a tiny download on a device that has synced before, so the bar does not flash", () => {
    expect(describeSyncProgress(downloading(MIN_VISIBLE_OPERATIONS - 1, 0.5))).toEqual({
      kind: "hidden",
    });
  });

  it("pulses for a tiny download once it has lasted long enough to be noticed", () => {
    expect(
      describeSyncProgress(downloading(MIN_VISIBLE_OPERATIONS - 1, 0.5, { downloadIsLong: true })),
    ).toEqual({ kind: "indeterminate" });
  });

  it("pulses for a long download that carries no operations at all (a role was removed)", () => {
    expect(describeSyncProgress(downloading(0, 0, { downloadIsLong: true }))).toEqual({
      kind: "indeterminate",
    });
  });

  it("pulses for a long download that reports no progress figures", () => {
    expect(
      describeSyncProgress({ ...base, downloading: true, downloadIsLong: true, progress: null }),
    ).toEqual({ kind: "indeterminate" });
  });

  it("stays hidden for a download without figures until it has lasted long enough", () => {
    expect(describeSyncProgress({ ...base, downloading: true, progress: null })).toEqual({
      kind: "hidden",
    });
  });

  it("does not pulse once the download is over, even if the long flag lags a render behind", () => {
    expect(describeSyncProgress({ ...base, downloading: false, downloadIsLong: true })).toEqual({
      kind: "hidden",
    });
  });

  it("keeps the percent for a big download, long or not", () => {
    expect(describeSyncProgress(downloading(5000, 0.42, { downloadIsLong: true }))).toEqual({
      kind: "determinate",
      percent: 42,
    });
  });

  it("shows a download that reaches the threshold", () => {
    expect(describeSyncProgress(downloading(MIN_VISIBLE_OPERATIONS, 0.5))).toEqual({
      kind: "determinate",
      percent: 50,
    });
  });

  it("shows even a tiny download on a device that has never synced", () => {
    expect(describeSyncProgress(downloading(3, 0.5, { hasSynced: false }))).toEqual({
      kind: "determinate",
      percent: 50,
    });
  });

  it("is indeterminate while a device that never synced waits for its first download", () => {
    expect(describeSyncProgress({ ...base, hasSynced: false, connecting: true })).toEqual({
      kind: "indeterminate",
    });
    expect(describeSyncProgress({ ...base, hasSynced: false, connected: true })).toEqual({
      kind: "indeterminate",
    });
  });

  it("stays hidden when a never-synced device is offline and not trying to connect", () => {
    expect(describeSyncProgress({ ...base, hasSynced: false, connected: false })).toEqual({
      kind: "hidden",
    });
  });

  it("does not treat an unknown hasSynced as never synced", () => {
    expect(describeSyncProgress({ ...base, hasSynced: undefined, connecting: true })).toEqual({
      kind: "hidden",
    });
  });

  it("stays hidden while reconnecting a device that has synced before", () => {
    expect(
      describeSyncProgress({ ...base, hasSynced: true, connected: false, connecting: true }),
    ).toEqual({ kind: "hidden" });
  });
});
