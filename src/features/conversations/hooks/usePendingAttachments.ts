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

/** The part of it that is written with the message, or in a draft. */
export const toNewAttachment = ({
  id,
  storagePath,
  fileName,
  contentType,
  sizeBytes,
  width,
  height,
}: PendingAttachment): NewAttachment => ({
  id,
  storagePath,
  fileName,
  contentType,
  sizeBytes,
  width,
  height,
});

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

/** A file of a draft: uploaded before, so its picture needs a new link. */
const fromDraft = (file: NewAttachment): PendingAttachment => ({
  ...file,
  kind: fileKind(file.contentType, file.fileName),
  previewUrl: null,
  state: "ready",
});

/**
 * The files of the message being written. Each uploads as soon as it is added, so sending is quick,
 * and is removed from storage when it is taken off, or when the chat is left and no draft keeps it.
 */
export function usePendingAttachments(
  supabase: SupabaseClient<any>,
  userUuid: string | null,
  {
    initial,
    isKept,
  }: {
    /** The files of the draft the chat opens with. */
    initial: readonly NewAttachment[];
    /** On leaving the chat: whether the saved draft has this file. */
    isKept: (id: string) => boolean;
  },
) {
  const [files, setFiles] = useState<PendingAttachment[]>(() => initial.map(fromDraft));
  // The same list, readable at once: two pastes can land before React renders.
  const current = useRef(files);
  const mounted = useRef(true);
  // The message's id is chosen before it is sent, because its files are stored under it.
  const messageId = useRef<string>(crypto.randomUUID());
  /** Files whose link was asked for, by storage path. */
  const checked = useRef(new Set<string>());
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
            if (!mounted.current || !current.current.some((f) => f.id === pending.id)) {
              removeStored([pending.storagePath]);
              return;
            }
            checked.current.add(pending.storagePath);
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
        await write(messageId.current, ready.map(toNewAttachment));
        messageId.current = crypto.randomUUID();
        drop(ids);
      } finally {
        sending.current = new Set();
      }
    },
    [drop],
  );

  /** The draft was changed in another tab: its files instead of these, which stay in storage. */
  const adopt = useCallback(
    (saved: readonly NewAttachment[]) =>
      update((list) => {
        const mine = new Map(list.map((f) => [f.id, f]));
        return [
          ...saved.map((file) => mine.get(file.id) ?? fromDraft(file)),
          ...list.filter((f) => f.state !== "ready"),
        ];
      }),
    [update],
  );

  // Files of a draft: links for their pictures, and those no longer in storage are taken off.
  const unlinked = files
    .filter((f) => f.state === "ready" && !f.previewUrl && !checked.current.has(f.storagePath))
    .map((f) => f.storagePath)
    .join("\n");
  useEffect(() => {
    if (!unlinked) return;
    const paths = unlinked.split("\n");
    void supabase.storage
      .from(CONVERSATION_ATTACHMENTS_BUCKET)
      .createSignedUrls(paths, 60 * 60)
      .then(({ data, error }) => {
        // No connection: the files are still there to send, only without their pictures.
        if (error || !mounted.current) return;
        for (const path of paths) checked.current.add(path);
        const linkOf = new Map(data.map((d) => [d.path, d.error ? null : d.signedUrl]));
        const gone = current.current.filter((f) => linkOf.get(f.storagePath) === null);
        update((list) =>
          list
            .filter((f) => !gone.includes(f))
            .map((f) =>
              f.kind === "image" || f.kind === "video"
                ? { ...f, previewUrl: f.previewUrl ?? linkOf.get(f.storagePath) ?? null }
                : f,
            ),
        );
        if (gone.length > 0) {
          createErrorToastNoThrow([
            "Some files of your draft are gone. Add them again.",
            ...gone.map((f) => f.fileName),
          ]);
        }
      });
  }, [supabase, unlinked, update]);

  // Leaving the chat: files that were not sent go, but for those the draft keeps.
  const leaving = useRef({ removeStored, isKept });
  leaving.current = { removeStored, isKept };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const { removeStored, isKept } = leaving.current;
      const unsent = current.current.filter((f) => !sending.current.has(f.id) && !isKept(f.id));
      for (const f of current.current) if (f.previewUrl) URL.revokeObjectURL(f.previewUrl);
      removeStored(unsent.filter((f) => f.state === "ready").map((f) => f.storagePath));
    };
  }, []);

  return {
    files,
    add,
    remove,
    adopt,
    sendWith,
    /** Every file is up: the message can go. */
    allReady: files.every((f) => f.state === "ready"),
  };
}
