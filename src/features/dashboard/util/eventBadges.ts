import type { BleacherEvent } from "../types";
import { useAlertCountsStore } from "../state/useAlertCountsStore";
import { useDepositOverdueStore } from "../state/useDepositOverdueStore";

/**
 * The badges an event wears on the grid: the alert badge and the overdue-deposit coin. Fields with
 * nothing to show are left out, so a spread of the result adds only what is there.
 *
 * Alerts are those of the event plus those of its place on this bleacher (`bleacherEventUuid`).
 * One function for every span of an event, saved or previewed (the one open in the event form), so
 * the tile does not lose its badges the moment the event is opened.
 */
export function eventBadges(
  eventUuid: string,
  bleacherEventUuid: string,
): Pick<BleacherEvent, "alertCount" | "depositOverdueDays"> {
  const alerts = useAlertCountsStore.getState();
  const totalAlerts =
    (alerts.byEventUuid.get(eventUuid) ?? 0) +
    (alerts.byBleacherEventUuid.get(bleacherEventUuid) ?? 0);
  const depositOverdueDays = useDepositOverdueStore.getState().byEventUuid.get(eventUuid);

  return {
    ...(totalAlerts > 0 && { alertCount: totalAlerts }),
    ...(depositOverdueDays !== undefined && { depositOverdueDays }),
  };
}
