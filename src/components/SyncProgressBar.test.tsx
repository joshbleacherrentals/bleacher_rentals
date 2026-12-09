import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const useStatus = vi.fn();
vi.mock("@powersync/react", () => ({ useStatus: () => useStatus() }));

import { SyncProgressBar } from "./SyncProgressBar";

const status = (over: Record<string, unknown> = {}) => ({
  connecting: false,
  connected: true,
  hasSynced: true,
  downloadProgress: null,
  ...over,
});

const render = () => renderToStaticMarkup(<SyncProgressBar />);

describe("SyncProgressBar", () => {
  beforeEach(() => useStatus.mockReset());

  it("renders nothing when the device is idle and in sync", () => {
    useStatus.mockReturnValue(status());
    expect(render()).toBe("");
  });

  it("draws the bar at the downloaded percent while a big download runs", () => {
    useStatus.mockReturnValue(
      status({ downloadProgress: { totalOperations: 5000, downloadedFraction: 0.42 } }),
    );
    const html = render();
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-valuenow="42"');
    expect(html).toContain("width:42%");
    expect(html).toContain("Syncing data… 42%");
  });

  it("pulses a full-width bar with no value while the first download has not started", () => {
    useStatus.mockReturnValue(status({ hasSynced: false, connecting: true, connected: false }));
    const html = render();
    expect(html).toContain('role="progressbar"');
    expect(html).not.toContain("aria-valuenow");
    expect(html).toContain("animate-pulse");
    expect(html).toContain("width:100%");
    expect(html).toContain("Syncing data…");
  });

  it("renders nothing for a tiny download on a device that has synced before", () => {
    useStatus.mockReturnValue(
      status({ downloadProgress: { totalOperations: 4, downloadedFraction: 0.5 } }),
    );
    expect(render()).toBe("");
  });
});
