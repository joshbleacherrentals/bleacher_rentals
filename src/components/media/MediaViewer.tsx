"use client";

import { useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { AppTooltip } from "@/components/AppTooltip";
import LoadingSpinner from "@/components/LoadingSpinner";
import type { FileKind } from "@/lib/files/files";
import { cn } from "@/lib/utils";
import { FILE_KIND_ICON } from "./fileKindIcon";
import { useShownImage } from "./useShownImage";
import { ZoomableImage } from "./ZoomableImage";

export type ViewableKind = Extract<FileKind, "image" | "video" | "pdf">;

/** What the viewer can show; anything else is downloaded. */
export const isViewable = (kind: FileKind): kind is ViewableKind =>
  kind === "image" || kind === "video" || kind === "pdf";

export type MediaItem = {
  id: string;
  name: string;
  kind: ViewableKind;
  /** A link the browser can show. */
  url: string;
  /** A link that saves the file, under its real name. None when it may not be saved (a KLIPY GIF). */
  downloadUrl?: string;
};

const ROUND_BUTTON =
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-white hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

/**
 * THE way the app shows an image, a video or a PDF full screen (docs/STYLE_GUIDE.md): dark, over
 * everything, with the name, a download button and, for several items, previous and next (also the
 * arrow keys). Clicks on an image zoom to 200%, 300% and back. Escape, the x and a click beside the item close it. Mount it only while it is open:
 *
 *   {openAt !== null && <MediaViewer items={items} startIndex={openAt} onClose={() => setOpenAt(null)} />}
 */
export function MediaViewer({
  items,
  startIndex = 0,
  onClose,
}: {
  items: MediaItem[];
  startIndex?: number;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(startIndex);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const item = items[Math.min(index, items.length - 1)];
  if (!item) return null;

  const { icon: Icon } = FILE_KIND_ICON[item.kind];
  const several = items.length > 1;
  const step = (by: number) => setIndex((i) => (i + by + items.length) % items.length);
  const closeOnBackdrop = (event: React.MouseEvent) => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        {/* Above every dialog in the app; the highest of them is at 1200. */}
        <DialogPrimitive.Overlay
          data-theme-keep
          className="fixed inset-0 z-[1300] bg-gray-950/85"
        />
        <DialogPrimitive.Content
          data-theme-keep
          aria-describedby={undefined}
          // Focus the viewer, not its first button, whose tooltip would open with it.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (event.currentTarget as HTMLElement).focus();
          }}
          // Escape closes the viewer only, not a window behind it that listens on `window`.
          onEscapeKeyDown={(event) => event.stopPropagation()}
          // React sends a portal's events to its parents too: a right click here must not open the
          // menu of the message the file belongs to, nor a click select the row behind.
          onContextMenu={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            event.stopPropagation();
            // A focused video uses the arrows to seek.
            if (!several || event.target instanceof HTMLVideoElement) return;
            if (event.key === "ArrowLeft") step(-1);
            if (event.key === "ArrowRight") step(1);
          }}
          className="fixed inset-0 z-[1300] flex flex-col outline-none"
        >
          <div className="flex h-14 shrink-0 items-center gap-3 bg-gradient-to-b from-black/60 to-transparent px-4 text-white">
            <Icon className="size-5 shrink-0" />
            <DialogPrimitive.Title className="min-w-0 flex-1 truncate text-sm font-medium">
              {item.name}
            </DialogPrimitive.Title>
            {several && (
              <span className="shrink-0 text-xs text-gray-300">
                {index + 1} of {items.length}
              </span>
            )}
            {item.downloadUrl && (
              <AppTooltip content="Download" side="bottom">
                <a
                  href={item.downloadUrl}
                  download={item.name}
                  aria-label="Download"
                  className={ROUND_BUTTON}
                >
                  <Download className="size-5" />
                </a>
              </AppTooltip>
            )}
            <AppTooltip content="Close" side="bottom">
              <button type="button" onClick={onClose} aria-label="Close" className={ROUND_BUTTON}>
                <X className="size-5" />
              </button>
            </AppTooltip>
          </div>

          <div className="flex min-h-0 flex-1 items-center gap-2 px-2 pb-6">
            {several && (
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous"
                className={ROUND_BUTTON}
              >
                <ChevronLeft className="size-6" />
              </button>
            )}
            <div
              onClick={closeOnBackdrop}
              className={cn(
                // An enlarged image stays clear of the bar and the arrows.
                "flex h-full min-w-0 flex-1 items-center justify-center overflow-hidden",
                !several && "px-4",
              )}
            >
              {failedUrl === item.url ? (
                <CannotShow />
              ) : item.kind === "pdf" ? (
                <iframe
                  key={item.id}
                  title={item.name}
                  src={item.url}
                  className="h-full w-full max-w-5xl rounded bg-white"
                />
              ) : item.kind === "video" ? (
                <video
                  key={item.id}
                  src={item.url}
                  controls
                  autoPlay
                  playsInline
                  onError={() => setFailedUrl(item.url)}
                  className="max-h-full max-w-full shadow-2xl"
                />
              ) : (
                <ViewerImage key={item.id} url={item.url} name={item.name} />
              )}
            </div>
            {several && (
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next"
                className={ROUND_BUTTON}
              >
                <ChevronRight className="size-6" />
              </button>
            )}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const CannotShow = () => (
  <p className="text-center text-sm text-gray-200">
    This file cannot be shown here. Download it to open it.
  </p>
);

function ViewerImage({ url, name }: { url: string; name: string }) {
  const { src, failed, onError } = useShownImage(url);
  if (failed) return <CannotShow />;
  // An iPhone's HEIC photo, being converted.
  if (!src) return <LoadingSpinner />;
  return <ZoomableImage src={src} name={name} onError={onError} />;
}
