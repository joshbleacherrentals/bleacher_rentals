"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { NOTHING_OPENED, withOpened, withSeen, type OpenedReleases } from "../util/unreadReleases";

const KEY = "changelog-opened";

type State = { byUser: Record<string, OpenedReleases> };

/** Which releases each person opened, kept in this browser. */
export const useOpenedReleases = create<State>()(
  persist((): State => ({ byUser: {} }), { name: KEY, version: 1 }),
);

function change(userUuid: string, next: (state: OpenedReleases) => OpenedReleases) {
  // Another tab may have written since: a release is often opened in a new one.
  void useOpenedReleases.persist?.rehydrate();
  useOpenedReleases.setState(({ byUser }) => ({
    byUser: { ...byUser, [userUuid]: next(byUser[userUuid] ?? NOTHING_OPENED) },
  }));
}

export const rememberNewReleases = (userUuid: string, versions: string[]) =>
  change(userUuid, (state) => withSeen(state, versions));

export const markReleasesOpened = (userUuid: string, versions: string[]) =>
  change(userUuid, (state) => withOpened(state, versions));

/** Follows what other tabs write. Returns the function that stops it. */
export function followOtherTabs(): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === KEY) void useOpenedReleases.persist?.rehydrate();
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
