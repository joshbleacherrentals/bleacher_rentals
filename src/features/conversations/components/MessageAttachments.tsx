"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AudioCard } from "@/components/media/AudioCard";
import { FileCard } from "@/components/media/FileCard";
import { MediaThumbnail } from "@/components/media/MediaThumbnail";
import { MediaViewer, isViewable, type MediaItem } from "@/components/media/MediaViewer";
import { createErrorToastNoThrow } from "@/components/toasts/ErrorToast";
import { fileKind, signedDownloadUrl } from "@/lib/files/files";
import { cn } from "@/lib/utils";
import { useAttachmentUrls } from "../hooks/useAttachmentUrls";
import { fitImage, type MessageAttachment } from "../utils/attachments";

/** One image fills more of the bubble; several share a row. */
const ONE_IMAGE = { width: 280, height: 240 };
const ONE_OF_SEVERAL = { width: 136, height: 136 };

/**
 * The files of a message, in its bubble. Images, videos and PDFs open in the media viewer, where the
 * arrows go through the message's own files; audio plays in its card; anything else downloads.
 */
export function MessageAttachments({
  supabase,
  files,
  hasText,
}: {
  supabase: SupabaseClient<any>;
  files: MessageAttachment[];
  /** Text follows under the files. */
  hasText: boolean;
}) {
  const { urls, isError } = useAttachmentUrls(supabase, files);
  // The items as they were when opened: links renewed meanwhile must not restart a video.
  const [viewer, setViewer] = useState<{ items: MediaItem[]; startIndex: number } | null>(null);
  if (files.length === 0) return null;

  const kindOf = (file: MessageAttachment) => fileKind(file.contentType, file.fileName);
  const imageMax =
    files.filter((file) => kindOf(file) === "image").length > 1 ? ONE_OF_SEVERAL : ONE_IMAGE;

  const open = (file: MessageAttachment) => {
    const url = urls[file.storagePath];
    if (!url) {
      createErrorToastNoThrow([
        isError ? "The file could not be opened. Check your connection." : "The file is loading.",
      ]);
      return;
    }
    if (!isViewable(kindOf(file))) {
      window.location.assign(signedDownloadUrl(url, file.fileName));
      return;
    }
    const items = files.flatMap((f): MediaItem[] => {
      const kind = kindOf(f);
      const link = urls[f.storagePath];
      if (!link || !isViewable(kind)) return [];
      const downloadUrl = signedDownloadUrl(link, f.fileName);
      return [{ id: f.id, name: f.fileName, kind, url: link, downloadUrl }];
    });
    setViewer({ items, startIndex: items.findIndex((item) => item.id === file.id) });
  };

  return (
    <div className={cn("flex flex-wrap gap-2 py-1", hasText && "mb-1")}>
      {files.map((file) => {
        const kind = kindOf(file);
        const url = urls[file.storagePath] ?? null;
        if (kind === "image") {
          const size = fitImage(file.width, file.height, imageMax);
          return (
            <button
              key={file.id}
              type="button"
              onClick={() => open(file)}
              aria-label={`Open ${file.fileName}`}
              style={{ width: size.width, height: size.height }}
              className="max-w-full cursor-pointer overflow-hidden rounded-md border border-gray-200 bg-white focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
            >
              <MediaThumbnail kind="image" url={url} alt={file.fileName} />
            </button>
          );
        }
        if (kind === "audio") {
          return (
            <AudioCard
              key={file.id}
              name={file.fileName}
              contentType={file.contentType}
              url={url}
              downloadUrl={url && signedDownloadUrl(url, file.fileName)}
            />
          );
        }
        return (
          <FileCard
            key={file.id}
            name={file.fileName}
            kind={kind}
            sizeBytes={file.sizeBytes}
            thumbnailUrl={kind === "video" ? url : null}
            downloadUrl={url && signedDownloadUrl(url, file.fileName)}
            onOpen={() => open(file)}
          />
        );
      })}
      {viewer && <MediaViewer {...viewer} onClose={() => setViewer(null)} />}
    </div>
  );
}
