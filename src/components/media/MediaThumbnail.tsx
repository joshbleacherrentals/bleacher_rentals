"use client";

import { useState } from "react";
import { Play } from "lucide-react";
import type { FileKind } from "@/lib/files/files";
import { cn } from "@/lib/utils";
import { FILE_KIND_ICON } from "./fileKindIcon";
import { useShownImage } from "./useShownImage";

/**
 * A small picture of a file, filling its parent: the image itself, a video's first frame with a play
 * mark, or the icon of any other kind (also while `url` is not known, or when it cannot be shown).
 * An iPhone's HEIC photo shows too; its icon pulses while it is converted.
 */
export function MediaThumbnail({
  kind,
  url,
  alt = "",
  iconClassName = "size-10",
}: {
  kind: FileKind;
  url: string | null | undefined;
  alt?: string;
  iconClassName?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const { icon: Icon, color } = FILE_KIND_ICON[kind];
  const shown = url && url !== failedUrl ? url : null;
  const image = useShownImage(kind === "image" ? url : null);

  if (image.src) {
    return (
      // A plain img: the link is a short-lived signed one, not something next/image can cache.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={image.src}
        alt={alt}
        loading="lazy"
        draggable={false}
        onError={image.onError}
        className="size-full object-cover"
      />
    );
  }
  if (shown && kind === "video") {
    return (
      <span className="relative block size-full">
        <video
          src={shown}
          aria-label={alt || undefined}
          preload="metadata"
          muted
          playsInline
          onError={() => setFailedUrl(shown)}
          className="size-full object-cover"
        />
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-9 items-center justify-center rounded-full bg-black/60 text-white">
            <Play className="size-4 fill-current" />
          </span>
        </span>
      </span>
    );
  }
  return (
    <span className="flex size-full items-center justify-center">
      <Icon
        className={cn(iconClassName, color, image.converting && "animate-pulse")}
        strokeWidth={1.5}
      />
    </span>
  );
}
