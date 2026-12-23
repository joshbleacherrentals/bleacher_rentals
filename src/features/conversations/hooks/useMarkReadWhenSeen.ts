"use client";

import { useCallback, useEffect, useRef } from "react";
import { markMessagesRead } from "../db/readReceipts";
import { isLookingAt, noteLooking, stopLooking } from "../utils/looking";

/** Moving the mouse fires many events a second; one note a second is enough. */
const NOTE_EVERY_MS = 1000;

/**
 * Marks the chat read, but only while the person is looking at it: Dash is the window in use, and they
 * moved the mouse, scrolled or typed in the last 30 seconds. Otherwise its new messages stay unread, so
 * they make a sound and can still send an email; they become read at the first move, key or return.
 */
export function useMarkReadWhenSeen(conversationUuid: string, userUuid: string | null) {
  const waiting = useRef(false);

  const markRead = useCallback(() => {
    if (!userUuid) return;
    waiting.current = !isLookingAt(conversationUuid);
    if (!waiting.current) void markMessagesRead(conversationUuid, userUuid);
  }, [conversationUuid, userUuid]);

  useEffect(() => {
    let notedAt = 0;
    let pointer = "";
    const onActivity = () => {
      if (!document.hasFocus()) return;
      const now = Date.now();
      if (now - notedAt >= NOTE_EVERY_MS) {
        notedAt = now;
        noteLooking(conversationUuid, now);
      }
      if (waiting.current) markRead();
    };
    const onMove = (event: PointerEvent) => {
      // A browser can report a move when the page scrolls under a mouse that lies still.
      const at = `${event.screenX},${event.screenY}`;
      if (at === pointer) return;
      pointer = at;
      onActivity();
    };
    const onLeave = () => {
      notedAt = 0;
      stopLooking(conversationUuid);
    };

    onActivity(); // Opening the chat.
    window.addEventListener("focus", onActivity);
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    window.addEventListener("wheel", onActivity, { passive: true });
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("blur", onLeave);
    window.addEventListener("pagehide", onLeave);
    return () => {
      onLeave();
      window.removeEventListener("focus", onActivity);
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      window.removeEventListener("wheel", onActivity);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("blur", onLeave);
      window.removeEventListener("pagehide", onLeave);
    };
  }, [conversationUuid, markRead]);

  return markRead;
}
