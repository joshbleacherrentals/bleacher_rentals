"use client";

import { useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/components/providers/SystemProvider";
import { expect, typedGetAll, useTypedQuery } from "@/lib/powersync/typedQuery";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { useChatAlertPreferences } from "../state/useChatAlertPreferences";
import {
  alertLevel,
  alertRowsQuery,
  newAlerts,
  popUpsOf,
  type AlertLevel,
  type AlertRow,
} from "../utils/chatAlerts";
import { chatName } from "../kinds";
import { isLookingAt } from "../utils/looking";
import { isTheSoundTab, playChatSound, queueForSound } from "../utils/chatSound";
import type { ChatConversation } from "./useConversationList";

/** A mention can arrive just after its message: together they make one sound. */
const SETTLE_MS = 300;
/** Clocks differ a little between computers. */
const CLOCK_MARGIN_MS = 5 * 60 * 1000;

/** The sound and the pop-ups of new messages, for as long as Dash is open in a tab. */
export function useChatAlerts(conversations: readonly ChatConversation[]) {
  const router = useRouter();
  const userUuid = usePermissionsStore((s) => s.userId);

  const query = useMemo(
    () =>
      alertRowsQuery(
        db,
        userUuid ?? "__none__",
        new Date(Date.now() - CLOCK_MARGIN_MS).toISOString(),
      ),
    [userUuid],
  );
  const { data, isLoading } = useTypedQuery(query, expect<AlertRow>());

  const latest = useRef({ conversations, router });
  latest.current = { conversations, router };

  // Per user: what was there when the page opened is not news.
  const handled = useRef<{ query: typeof query; levels: Map<string, AlertLevel> } | null>(null);
  /** New messages that will make a sound, even when they are read before the timer fires. */
  const waiting = useRef(new Map<string, AlertRow>());
  const timer = useRef<number | null>(null);

  useEffect(() => queueForSound(), []);
  // One tab makes the sound for all of them: it must follow a setting changed in another.
  useEffect(() => {
    const { name } = useChatAlertPreferences.persist.getOptions();
    const onStorage = (event: StorageEvent) => {
      if (event.key === name) void useChatAlertPreferences.persist.rehydrate();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = null;
      waiting.current.clear();
    },
    [query],
  );

  useEffect(() => {
    if (isLoading || !data || !userUuid) return;
    if (handled.current?.query !== query) {
      handled.current = { query, levels: new Map(data.map((row) => [row.id, alertLevel(row)])) };
      return;
    }
    const { levels } = handled.current;
    for (const row of data) {
      const before = levels.get(row.id);
      if (before === "direct" || before === alertLevel(row)) continue;
      if (row.conversation_uuid && isLookingAt(row.conversation_uuid)) {
        levels.set(row.id, alertLevel(row));
      } else {
        waiting.current.set(row.id, row);
      }
    }
    if (waiting.current.size === 0 || timer.current !== null) return;

    timer.current = window.setTimeout(async () => {
      timer.current = null;
      const news = new Map(waiting.current);
      waiting.current.clear();
      // Read again for a mention that came since. A message read meanwhile is gone here: it still counts.
      for (const row of await typedGetAll(query, expect<AlertRow>()).catch(() => [])) {
        if (news.has(row.id)) news.set(row.id, row);
      }
      const { sound, popUps } = newAlerts([...news.values()], levels);
      const { conversations, router } = latest.current;
      const titles = new Map(
        conversations.map((c) => [c.conversationUuid, chatName(c.kind, c.title)]),
      );
      const preferences = useChatAlertPreferences.getState();

      if (sound && preferences.sound && isTheSoundTab()) playChatSound(sound);
      if (!preferences.popUps || !("Notification" in window)) return;
      if (Notification.permission !== "granted") return;
      for (const { conversationUuid, tag, title, body } of popUpsOf(popUps, (id) =>
        titles.get(id),
      )) {
        try {
          // Every open tab shows it: the browser keeps one per tag. Silent, as Dash has its own sound.
          const popUp = new Notification(title, { body, tag, silent: true, icon: "/favicon.png" });
          popUp.onclick = () => {
            useChatAlertPreferences.getState().set({ popUpsSeen: true });
            window.focus();
            router.push(`/messages/internal/${conversationUuid}`);
            popUp.close();
          };
        } catch {
          // Chrome on Android has no pop-ups of this kind.
        }
      }
    }, SETTLE_MS);
  }, [data, isLoading, query, userUuid]);
}
