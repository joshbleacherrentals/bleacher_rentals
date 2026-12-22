"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { usePermissionsStore } from "@/features/userAccess/state/usePermissionsStore";
import { CONVERSATION_ATTACHMENTS_BUCKET } from "../utils/attachments";
import { draftPreview, removeExpiredDrafts, subscribeToDrafts } from "../utils/drafts";

/** The current user's unsent message in a chat, as one line; null when there is none. */
export function useDraftPreview(conversationUuid: string): string | null {
  const userUuid = usePermissionsStore((s) => s.userId);
  return useSyncExternalStore(
    subscribeToDrafts,
    () => (userUuid ? draftPreview(userUuid, conversationUuid) : null),
    () => null,
  );
}

/** Once per page load: drafts too old to keep go, with their files. */
export function useRemoveExpiredDrafts(supabase: SupabaseClient<any>) {
  const userUuid = usePermissionsStore((s) => s.userId);
  useEffect(() => {
    if (!userUuid) return;
    void removeExpiredDrafts(userUuid, async (paths) => {
      const { error } = await supabase.storage.from(CONVERSATION_ATTACHMENTS_BUCKET).remove(paths);
      if (error) throw error;
    });
  }, [supabase, userUuid]);
}
