import { create } from "zustand";

const permissionNow = (): NotificationPermission =>
  typeof window !== "undefined" && "Notification" in window ? Notification.permission : "denied";

/** What the browser allows, and whether the instructions are open. Shared by the bar, the bell and the window. */
export const usePopUpSetup = create(() => ({ permission: permissionNow(), isOpen: false }));

export const openPopUpSetup = () => usePopUpSetup.setState({ isOpen: true });

const readPermission = () => usePopUpSetup.setState({ permission: permissionNow() });

/** Asks the browser, which only a click may do. */
export async function askForPopUps() {
  if (permissionNow() === "default") await Notification.requestPermission();
  readPermission();
}

/** Follows a change made in the browser's own settings, while the page is open. */
export function followPopUpPermission(): () => void {
  let status: PermissionStatus | null = null;
  let stopped = false;
  readPermission();
  window.addEventListener("focus", readPermission);
  navigator.permissions
    ?.query({ name: "notifications" })
    .then((found) => {
      if (stopped) return;
      status = found;
      status.addEventListener("change", readPermission);
    })
    .catch(() => {});
  return () => {
    stopped = true;
    window.removeEventListener("focus", readPermission);
    status?.removeEventListener("change", readPermission);
  };
}
