"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { fileKind, type FileKind } from "@/lib/files/files";
import { heicSize } from "@/lib/files/heic";
import {
  acceptAttachments,
  attachmentPath,
  CONVERSATION_ATTACHMENTS_BUCKET,
  type NewAttachment,
} from "../utils/attachments";

/** A file in the message box, not sent yet. */
export type PendingAttachment = NewAttachment & {
  kind: FileKind;
  /** A local link to an image or a video, for its thumbnail. */
  previewUrl: string | null;
  state: "uploading" | "ready" | "failed";
  error?: string;
};

/** An image's size in pixels, or nulls when the browser cannot read it. */
async function imageSize(file: File): Promise<{ width: number | null; height: number | null }> {
  try {
    const heic = await heicSize(file);
    if (heic) return heic;
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return { width: null, height: null };
  }
}

/**
 * The files of the message being written. Each uploads as soon as it is added, so sending is quick,
 * and is removed from storage when it is taken off or the chat is left without sending.
 */
export function usePendingAttachments(supabase: SupabaseClient<any>, userUuid: string | null) {
  const [files, setFiles] = useState<PendingAttachment[]>([]);
  // The same list, readable at once: two pastes can land before React renders.
  const current = useRef<PendingAttachment[]>([]);
  // The message's id is chosen before it is sent, because its files are stored under it.
  const messageId = useRef<string>(crypto.randomUUID());
  // Files being written with their message: leaving the chat meanwhile must not remove them.
  const sending = useRef(new Set<string>());

  const update = useCallback((change: (list: PendingAttachment[]) => PendingAttachment[]) => {
    current.current = change(current.current);
    setFiles(current.current);
  }, []);

  const removeStored = useCallback(
    (paths: string[]) => {
      if (paths.length === 0) return;
      // Nobody waits for it: a file left behind is not listed on any message.
      void supabase.storage.from(CONVERSATION_ATTACHMENTS_BUCKET).remove(paths);
    },
    [supabase],
  );

  const add = useCallback(
    async (picked: File[]) => {
      if (picked.length === 0) return;
      if (!userUuid) {
        createErrorToastNoThrow(["Your account is still loading. Try again in a moment."]);
        return;
      }
      const { accepted, refused } = acceptAttachments(picked, current.current.length);
      if (refused.length > 0) createErrorToastNoThrow(["Some files were not added", ...refused]);

      const added = accepted.map((file) => {
        const id = crypto.randomUUID();
        const kind = fileKind(file.type, file.name);
        const pending: PendingAttachment = {
          id,
          storagePath: attachmentPath(userUuid, messageId.current, id, file.name),
          fileName: file.name,
          contentType: file.type || null,
          sizeBytes: file.size,
          width: null,
          height: null,
          kind,
          previewUrl: kind === "image" || kind === "video" ? URL.createObjectURL(file) : null,
          state: "uploading",
        };
        return { file, pending };
      });
      update((list) => [...list, ...added.map(({ pending }) => pending)]);

      await Promise.all(
        added.map(async ({ file, pending }) => {
          const patch = (change: Partial<PendingAttachment>) =>
            update((list) => list.map((f) => (f.id === pending.id ? { ...f, ...change } : f)));
          try {
            const [size, { error }] = await Promise.all([
              pending.kind === "image" ? imageSize(file) : { width: null, height: null },
              supabase.storage
                .from(CONVERSATION_ATTACHMENTS_BUCKET)
                .upload(pending.storagePath, file, {
                  contentType: file.type || undefined,
                  upsert: false,
                }),
            ]);
            if (error) throw error;
            // Taken off, or the chat left, while it was uploading.
            if (!current.current.some((f) => f.id === pending.id)) {
              removeStored([pending.storagePath]);
              return;
            }
            patch({ ...size, state: "ready" });
          } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "";
            patch({ state: "failed", error: message || "The upload failed." });
          }
        }),
      );
    },
    [removeStored, supabase, update, userUuid],
  );

  const drop = useCallback(
    (ids: ReadonlySet<string>) => {
      const gone = current.current.filter((f) => ids.has(f.id));
      update((list) => list.filter((f) => !ids.has(f.id)));
      for (const f of gone) if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      return gone;
    },
    [update],
  );

  const remove = useCallback(
    (id: string) => {
      if (sending.current.has(id)) return;
      const gone = drop(new Set([id]));
      removeStored(gone.filter((f) => f.state === "ready").map((f) => f.storagePath));
    },
    [drop, removeStored],
  );

  /**
   * Sends the message with the files that are ready: `write` gets its id and files. They leave the
   * box only once it succeeds; one that throws leaves them for another try.
   */
  const sendWith = useCallback(
    async (write: (id: string, attachments: NewAttachment[]) => Promise<void>) => {
      const ready = current.current.filter((f) => f.state === "ready");
      const ids = new Set(ready.map((f) => f.id));
      sending.current = ids;
      try {
        await write(
          messageId.current,
          ready.map(({ id, storagePath, fileName, contentType, sizeBytes, width, height }) => ({
            id,
            storagePath,
            fileName,
            contentType,
            sizeBytes,
            width,
            height,
          })),
        );
        messageId.current = crypto.randomUUID();
        drop(ids);
      } finally {
        sending.current = new Set();
      }
    },
    [drop],
  );

  // Leaving the chat: files that were never sent go.
  const removeStoredRef = useRef(removeStored);
  removeStoredRef.current = removeStored;
  useEffect(
    () => () => {
      const unsent = current.current.filter((f) => !sending.current.has(f.id));
      current.current = [];
      for (const f of unsent) if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      removeStoredRef.current(unsent.filter((f) => f.state === "ready").map((f) => f.storagePath));
    },
    [],
  );

  return {
    files,
    add,
    remove,
    sendWith,
    /** Every file is up: the message can go. */
    allReady: files.every((f) => f.state === "ready"),
  };
}
