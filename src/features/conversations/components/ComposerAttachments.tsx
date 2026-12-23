"use client";

import { useRef } from "react";
import { AtSign, ImagePlay, Loader2, Paperclip, Plus, X } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { FILE_KIND_ICON } from "@/components/media/fileKindIcon";
import { MediaThumbnail } from "@/components/media/MediaThumbnail";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatFileSize } from "@/lib/files/files";
import { cn } from "@/lib/utils";
import type { PendingAttachment } from "../hooks/usePendingAttachments";

/** The row of files above the text: a thumbnail for an image or a video, a card for the rest. */
export function ComposerAttachments({
  files,
  onRemove,
}: {
  files: PendingAttachment[];
  onRemove: (id: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="flex max-h-44 flex-wrap gap-2 overflow-y-auto px-3 pt-3">
      {files.map((file) => (
        <PendingFile key={file.id} file={file} onRemove={() => onRemove(file.id)} />
      ))}
    </ul>
  );
}

function PendingFile({ file, onRemove }: { file: PendingAttachment; onRemove: () => void }) {
  const failed = file.state === "failed";
  const { icon: Icon, color } = FILE_KIND_ICON[file.kind];

  return (
    <li
      className={cn(
        "group relative h-16 overflow-hidden rounded-lg border",
        failed ? "border-red-300 bg-red-50" : "border-gray-200 bg-gray-50",
      )}
    >
      <AppTooltip content={failed ? `${file.fileName}: ${file.error}` : file.fileName}>
        {file.previewUrl ? (
          <div className="h-full w-24">
            <MediaThumbnail kind={file.kind} url={file.previewUrl} alt={file.fileName} />
          </div>
        ) : (
          <div className="flex h-full w-52 items-center gap-2.5 px-3">
            <Icon className={cn("size-6 shrink-0", color)} strokeWidth={1.5} />
            <div className="min-w-0 pr-4">
              <p className="truncate text-xs font-medium text-gray-700">{file.fileName}</p>
              <p className={cn("text-xs", failed ? "text-red-600" : "text-gray-500")}>
                {failed ? "Upload failed" : formatFileSize(file.sizeBytes)}
              </p>
            </div>
          </div>
        )}
      </AppTooltip>

      {file.state === "uploading" && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-white/60">
          <Loader2 className="size-5 animate-spin text-gray-600" aria-label="Uploading" />
        </span>
      )}
      {failed && file.previewUrl && (
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-red-600 py-0.5 text-center text-xs text-white">
          Failed
        </span>
      )}

      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${file.fileName}`}
        className="absolute right-1 top-1 flex size-5 cursor-pointer items-center justify-center rounded-full bg-gray-900/70 text-white transition-colors hover:bg-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
      >
        <X className="size-3" />
      </button>
    </li>
  );
}

/** The "+" of the message box: files from the computer's picker (`onAdd`), a GIF, or an @mention. */
export function AddToMessageMenu({
  onAdd,
  onGif,
  onMention,
}: {
  onAdd?: (files: File[]) => void;
  // These two are called once the menu has closed, so that they can move the focus.
  onGif?: () => void;
  onMention: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const afterClose = useRef<(() => void) | null>(null);

  return (
    <>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const picked = Array.from(event.target.files ?? []);
          // Emptied so that the same file can be picked again.
          event.target.value = "";
          onAdd?.(picked);
        }}
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Add to the message"
            className="flex size-8 cursor-pointer items-center justify-center rounded-md text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none"
          >
            <Plus className="size-5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          side="top"
          className="w-52"
          onCloseAutoFocus={(event) => {
            const next = afterClose.current;
            if (!next) return;
            afterClose.current = null;
            // The focus goes to the text or the GIF search, not back to the "+".
            event.preventDefault();
            next();
          }}
        >
          {onAdd && (
            <DropdownMenuItem onSelect={() => input.current?.click()}>
              <Paperclip />
              Add files or photos
            </DropdownMenuItem>
          )}
          {onGif && (
            <DropdownMenuItem
              onSelect={() => {
                afterClose.current = onGif;
              }}
            >
              <ImagePlay />
              Send a GIF
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => {
              afterClose.current = onMention;
            }}
          >
            <AtSign />
            Mention someone
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
