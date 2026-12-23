import { beforeEach, describe, expect, it, vi } from "vitest";
import { Container, Texture } from "pixi.js";

const mocks = vi.hoisted(() => ({
  errorToast: vi.fn(),
  moveWorkTracker: vi.fn(),
  explainBilledWeekDrag: vi.fn(async () => null),
  canEditWorkTrackerByUuid: vi.fn(async () => true),
}));
vi.mock("@/components/toasts/ErrorToast", () => ({ createErrorToast: mocks.errorToast }));
vi.mock("@/components/toasts/SuccessToast", () => ({ createSuccessToast: vi.fn() }));
vi.mock("@/features/dashboard/db/client/db", () => ({ moveWorkTracker: mocks.moveWorkTracker }));
vi.mock("@/features/workTrackers/db/workTrackerEditAccess", () => ({
  canEditWorkTrackerByUuid: mocks.canEditWorkTrackerByUuid,
}));
vi.mock("@/features/workTrackers/db/workTrackerBilledWeek", () => ({
  explainBilledWeekDrag: mocks.explainBilledWeekDrag,
}));
// The pin draws a blur filter, which needs a real canvas.
vi.mock("../ui/event/MapPinIcon", async () => {
  const { Container } = await import("pixi.js");
  return { MapPinIcon: class extends Container {} };
});

import { MainGridCellRenderer } from "../cellRenderers/MainGridCellRenderer";
import { useDashboardBleachersStore } from "../state/useDashboardBleachersStore";
import { useSelectedBlockStore } from "../state/useSelectedBlock";
import { BleacherCell } from "../ui/BleacherCell";
import type { Bleacher } from "../types";
import { DELETED_ROW_MESSAGE } from "./deletedRow";
import { WorkTrackerDragManager } from "./WorkTrackerDragManager";

function bleacher(uuid: string, isDeleted: boolean): Bleacher {
  return {
    bleacherUuid: uuid,
    bleacherNumber: 1,
    bleacherRows: 10,
    bleacherSeats: 100,
    summerHomeBase: null,
    winterHomeBase: null,
    bleacherEvents: [],
    blocks: [],
    workTrackers: [],
    maintenanceEvents: [],
    subrentalEvents: [],
    damageReports: [],
    linxupDeviceId: null,
    summerAccountManagerUuid: null,
    winterAccountManagerUuid: null,
    isDeleted,
  } as unknown as Bleacher;
}

const live = bleacher("live", false);
const deleted = bleacher("deleted", true);
const gridRows = {
  rowBleacherUuids: ["live", "deleted"],
  latestBleachersByUuid: new Map([
    ["live", live],
    ["deleted", deleted],
  ]),
  bleachers: [live, deleted],
  dates: ["2026-12-23"],
};

/** A private method of the grid renderer, run against only what it reads. */
const gridMethod = (name: string, row: number) =>
  (MainGridCellRenderer.prototype as any)[name].call(gridRows, row, 0);

beforeEach(() => {
  vi.clearAllMocks();
  // The +/- slides in; nothing here waits for the slide.
  vi.stubGlobal("requestAnimationFrame", () => 0);
  useSelectedBlockStore.getState().setField("isOpen", false);
  useDashboardBleachersStore.setState({ data: [live, deleted] });
});

describe("a deleted bleacher's row is read-only", () => {
  it("opens no cell editor, and says why", () => {
    gridMethod("handleLoadBlock", 1);
    expect(useSelectedBlockStore.getState().isOpen).toBe(false);
    expect(mocks.errorToast).toHaveBeenCalledWith([DELETED_ROW_MESSAGE]);

    gridMethod("handleLoadBlock", 0);
    expect(useSelectedBlockStore.getState().isOpen).toBe(true);
  });

  it("does not take the Ctrl/Cmd+click shortcut to a new work tracker", () => {
    expect(gridMethod("handleCreateWorkTrackerShortcut", 1)).toBe(false);
  });

  it("shows neither +/- nor Swap, also when the pooled cell changes bleacher", () => {
    const cell = new BleacherCell({
      getTexture: () => Texture.EMPTY,
      destroyAll: () => {},
    } as any);
    const { toggle, swapButton } = cell as any as { toggle: Container; swapButton: Container };

    cell.setBleacher(deleted, false);
    cell.setFormExpanded(true);
    cell.setSwapState("prominent");
    expect(toggle.visible).toBe(false);
    expect(swapButton.visible).toBe(false);

    cell.setBleacher(live);
    expect(toggle.visible).toBe(true);
    expect(swapButton.visible).toBe(true);

    cell.setBleacher(deleted, false);
    expect(toggle.visible).toBe(false);
    expect(swapButton.visible).toBe(false);
  });

  it("takes no work tracker dropped on it", async () => {
    const manager = WorkTrackerDragManager as any;
    manager.gridInfo = {};
    manager.dates = gridRows.dates;
    manager.rowBleacherUuids = gridRows.rowBleacherUuids;
    manager.globalToCell = () => ({ row: 1, col: 0 });
    manager.isDragging = true;
    manager.dragCtx = {
      tracker: { workTrackerUuid: "wt-1", driverUuid: "d-1", status: "draft" },
      sourceBleacherUuid: "live",
      sourceDate: "2026-12-23",
    };

    await manager.onPointerUp({ global: { x: 0, y: 0 } });

    expect(mocks.errorToast).toHaveBeenCalledWith([DELETED_ROW_MESSAGE]);
    expect(mocks.moveWorkTracker).not.toHaveBeenCalled();
  });
});
