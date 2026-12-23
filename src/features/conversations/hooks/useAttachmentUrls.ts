"use client";

import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { CONVERSATION_ATTACHMENTS_BUCKET, type MessageAttachment } from "../utils/attachments";

const LINK_SECONDS = 60 * 60;
/** Links are renewed before they run out, so a chat left open keeps working. */
const RENEW_MS = 50 * 60 * 1000;

/** Links to a message's files, by storage path, each good for an hour. Needs a connection. */
export function useAttachmentUrls(
  supabase: SupabaseClient<any>,
  files: readonly MessageAttachment[],
) {
  const paths = files.map((file) => file.storagePath);
  const { data, isError } = useQuery({
    queryKey: ["conversation-attachment-urls", paths],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(CONVERSATION_ATTACHMENTS_BUCKET)
        .createSignedUrls(paths, LINK_SECONDS);
      if (error) throw error;
      return Object.fromEntries(
        data.flatMap(({ path, signedUrl }) => (path && signedUrl ? [[path, signedUrl]] : [])),
      ) as Record<string, string>;
    },
    enabled: paths.length > 0,
    staleTime: RENEW_MS,
    gcTime: RENEW_MS,
    refetchInterval: RENEW_MS,
  });
  return { urls: data ?? {}, isError };
}
