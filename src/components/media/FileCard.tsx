"use client";

import { Download } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import { formatFileSize, type FileKind } from "@/lib/files/files";
import { FILE_KIND_ICON } from "./fileKindIcon";
import { MediaThumbnail } from "./MediaThumbnail";

/**
 * A file as Gmail shows it: a card with a picture of it (or its kind's icon) and its name. Hovering
 * shows the size and a download button; clicking calls `onOpen`, which opens the MediaViewer for
 * what it can show and downloads the rest.
 */
export function FileCard({
  name,
  kind,
  sizeBytes,
  thumbnailUrl,
  downloadUrl,
  onOpen,
}: {
  name: string;
  kind: FileKind;
  sizeBytes: number | null;
  thumbnailUrl?: string | null;
  downloadUrl: string | null;
  onOpen: () => void;
}) {
  const { icon: Icon, color } = FILE_KIND_ICON[kind];
  const size = formatFileSize(sizeBytes);

  return (
    <div className="group relative h-[120px] w-[180px] overflow-hidden rounded-md border border-gray-200 bg-white">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open ${name}`}
        className="flex h-full w-full cursor-pointer flex-col text-left"
      >
        <span className="block min-h-0 w-full flex-1 overflow-hidden bg-gray-100">
          <MediaThumbnail kind={kind} url={thumbnailUrl} />
        </span>
        <span className="flex h-9 w-full shrink-0 items-center gap-2 border-t border-gray-200 px-2.5">
          <Icon className={`size-4 shrink-0 ${color}`} />
          <span className="truncate text-xs font-medium text-gray-700">{name}</span>
        </span>
      </button>

      {/* Gmail's hover: the name and size over a dark veil, with a download button. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col justify-between bg-gray-900/70 p-2.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
        <div className="min-w-0">
          <p className="line-clamp-2 break-words text-xs font-medium text-white">{name}</p>
          {size && <p className="mt-0.5 text-[11px] text-gray-300">{size}</p>}
        </div>
        {downloadUrl && (
          <div className="flex justify-end">
            <AppTooltip content="Download">
              <a
                href={downloadUrl}
                download={name}
                aria-label={`Download ${name}`}
                className="pointer-events-auto flex size-8 items-center justify-center rounded-full bg-white/90 text-gray-700 transition-colors hover:bg-white"
              >
                <Download className="size-4" />
              </a>
            </AppTooltip>
          </div>
        )}
      </div>
    </div>
  );
}
