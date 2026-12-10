"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { useClerkSupabaseClient } from "@/utils/supabase/useClerkSupabaseClient";
import {
  addDraftAttachment,
  deleteDraft,
  removeDraftAttachment,
  saveNewDraft,
  updateDraft,
} from "../db/emailDrafts";
import {
  acceptFiles,
  attachmentStoragePath,
  EMAIL_DRAFT_ATTACHMENTS_BUCKET,
} from "../logic/draftAttachments";
import { worthSaving, type DraftContent } from "../logic/emailDraft";
import { useDraftAttachments, type DraftAttachment } from "./useDraftAttachments";

/** How long the box waits after a change before saving it. */
const SAVE_DELAY_MS = 800;

/** A file in the box: uploaded (listed on the draft), still uploading, or failed. */
export type BoxFile = {
  id: string;
  fileName: string;
  sizeBytes: number;
  state: "uploaded" | "uploading" | "failed";
  error?: string;
};

type Uploading = { id: string; fileName: string; sizeBytes: number; error?: string };

/**
 * The draft behind a reply or compose box. Nothing is saved until something is typed or a file is
 * added; from then on the box is saved a moment after each change, on this device (PowerSync
 * uploads it), so it survives a reload and works offline. A file is uploaded the moment it is
 * added, which saves the draft first if need be, since the file is filed under it.
 *
 * `sender` and `ownerUuid` are null until the signed-in user has loaded: nothing is saved before.
 */
export function useEmailDraft(params: {
  contactUuid: string;
  sender: { address: string; name: string | null } | null;
  ownerUuid: string | null;
  /** The draft the box was opened from, if any. */
  initialId: string | null;
  content: DraftContent;
}) {
  const { contactUuid, sender, ownerUuid, content } = params;
  const supabase = useClerkSupabaseClient();

  const [draftId, setDraftId] = useState<string | null>(params.initialId);
  const idRef = useRef<string | null>(params.initialId);
  // Writes run one after another, so a draft is created once and updated in order.
  const chain = useRef<Promise<void>>(Promise.resolve());
  // Once sent or discarded, nothing more is written.
  const finished = useRef(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "failed">(
    params.initialId ? "saved" : "idle",
  );

  const uploaded = useDraftAttachments(draftId);
  const [uploading, setUploading] = useState<Uploading[]>([]);
  // Files removed while still uploading: their upload is thrown away when it finishes.
  const cancelled = useRef(new Set<string>());

  const latest = useRef(content);
  latest.current = content;
  const latestSender = useRef(sender);
  latestSender.current = sender;
  const latestOwner = useRef(ownerUuid);
  latestOwner.current = ownerUuid;

  /** Saves the box as it is now: creates the draft the first time. Resolves to its id. */
  const save = useCallback((): Promise<string | null> => {
    const run = chain.current.then(async () => {
      const who = latestSender.current;
      const owner = latestOwner.current;
      if (finished.current || !who || !owner) return;
      const input = {
        id: idRef.current ?? crypto.randomUUID(),
        now: new Date().toISOString(),
        contactUuid,
        sender: who,
        ownerUuid: owner,
        content: latest.current,
      };
      setSaveState("saving");
      try {
        if (idRef.current) {
          await updateDraft(input);
        } else {
          await saveNewDraft(input);
          idRef.current = input.id;
          setDraftId(input.id);
        }
        setSaveState("saved");
      } catch (error) {
        console.error("Could not save the draft:", error);
        setSaveState("failed");
      }
    });
    chain.current = run.catch(() => {});
    return run.then(() => idRef.current);
  }, [contactUuid]);

  // Saved a moment after each change, once there is something worth saving. A draft that was
  // opened is not saved again until it changes.
  const contentKey = JSON.stringify(content);
  const firstKey = useRef(contentKey);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fileCount = uploaded.length + uploading.length;
  useEffect(() => {
    if (finished.current || contentKey === firstKey.current) return;
    if (!idRef.current && !worthSaving(latest.current, fileCount)) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void save();
    }, SAVE_DELAY_MS);
  }, [contentKey, fileCount, save]);

  /** Saves now what is waiting to be saved. */
  const flush = useCallback(async () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      await save();
    }
    await chain.current;
  }, [save]);

  // Leaving the page or closing the box keeps what was typed.
  useEffect(
    () => () => {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        void save();
      }
    },
    [save],
  );

  const addFiles = useCallback(
    async (picked: File[]) => {
      if (finished.current || picked.length === 0) return;
      const owner = latestOwner.current;
      if (!owner || !latestSender.current) {
        createErrorToastNoThrow(["Your account is still loading. Try again in a moment."]);
        return;
      }
      const bytesSoFar =
        uploaded.reduce((sum, file) => sum + file.sizeBytes, 0) +
        uploading.reduce((sum, file) => sum + file.sizeBytes, 0);
      const { accepted, refused } = acceptFiles(picked, bytesSoFar, fileCount);
      for (const { reason } of refused) createErrorToastNoThrow([reason]);
      if (accepted.length === 0) return;

      const entries = accepted.map((file) => ({
        file,
        id: crypto.randomUUID(),
      }));
      setUploading((current) => [
        ...current,
        ...entries.map(({ file, id }) => ({ id, fileName: file.name, sizeBytes: file.size })),
      ]);

      const draft = await save();
      await Promise.all(
        entries.map(async ({ file, id }) => {
          const fail = (message: string) =>
            setUploading((current) =>
              current.map((entry) => (entry.id === id ? { ...entry, error: message } : entry)),
            );
          if (!draft) return fail("The draft could not be saved.");
          const path = attachmentStoragePath(owner, draft, id, file.name);
          const { error } = await supabase.storage
            .from(EMAIL_DRAFT_ATTACHMENTS_BUCKET)
            .upload(path, file, { contentType: file.type || undefined, upsert: false });
          if (error) return fail(error.message || "The upload failed.");
          if (cancelled.current.has(id) || finished.current) {
            await supabase.storage.from(EMAIL_DRAFT_ATTACHMENTS_BUCKET).remove([path]);
            return;
          }
          try {
            await addDraftAttachment({
              id,
              draftId: draft,
              ownerUuid: owner,
              fileName: file.name,
              contentType: file.type || null,
              sizeBytes: file.size,
              storagePath: path,
            });
            setUploading((current) => current.filter((entry) => entry.id !== id));
          } catch (insertError: any) {
            await supabase.storage.from(EMAIL_DRAFT_ATTACHMENTS_BUCKET).remove([path]);
            fail(insertError?.message ?? "The file could not be listed on the draft.");
          }
        }),
      );
    },
    [fileCount, save, supabase, uploaded, uploading],
  );

  const removeFile = useCallback(
    async (id: string) => {
      const stored = uploaded.find((file) => file.id === id);
      if (stored) {
        try {
          await removeDraftAttachment(id);
        } catch (error: any) {
          createErrorToastNoThrow([`Could not remove ${stored.fileName}`, error?.message ?? ""]);
          return;
        }
        void supabase.storage.from(EMAIL_DRAFT_ATTACHMENTS_BUCKET).remove([stored.storagePath]);
        return;
      }
      cancelled.current.add(id);
      setUploading((current) => current.filter((entry) => entry.id !== id));
    },
    [supabase, uploaded],
  );

  /** Stops saving, for a send: what is waiting is saved first. Resolves to the draft's id. */
  const finishForSend = useCallback(async (): Promise<string | null> => {
    await flush();
    finished.current = true;
    return idRef.current;
  }, [flush]);

  /** Throws the draft away, with its files. */
  const discard = useCallback(async () => {
    finished.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    await chain.current;
    for (const entry of uploading) cancelled.current.add(entry.id);
    const id = idRef.current;
    if (!id) return;
    await deleteDraft(id);
    const paths = uploaded.map((file) => file.storagePath);
    if (paths.length > 0) {
      const { error } = await supabase.storage.from(EMAIL_DRAFT_ATTACHMENTS_BUCKET).remove(paths);
      if (error) console.error("Draft discarded, but its files could not be removed:", error);
    }
  }, [supabase, uploaded, uploading]);

  const files = useMemo<BoxFile[]>(
    () => [
      ...uploaded.map((file: DraftAttachment) => ({
        id: file.id,
        fileName: file.fileName,
        sizeBytes: file.sizeBytes,
        state: "uploaded" as const,
      })),
      ...uploading
        .filter((entry) => !uploaded.some((file) => file.id === entry.id))
        .map((entry) => ({
          id: entry.id,
          fileName: entry.fileName,
          sizeBytes: entry.sizeBytes,
          state: entry.error ? ("failed" as const) : ("uploading" as const),
          error: entry.error,
        })),
    ],
    [uploaded, uploading],
  );

  return {
    draftId,
    saveState,
    files,
    uploadedIds: uploaded.map((file) => file.id),
    isUploading: uploading.some((entry) => !entry.error),
    hasFailedFiles: uploading.some((entry) => entry.error),
    addFiles,
    removeFile,
    flush,
    finishForSend,
    discard,
  };
}
