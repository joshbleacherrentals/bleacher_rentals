"use client";

import { useState } from "react";
import { MediaViewer } from "@/components/media/MediaViewer";
import { cn } from "@/lib/utils";
import { fitImage } from "../utils/attachments";
import type { MessageGif } from "../utils/gifs";

const MAX = { width: 280, height: 240 };

/** A message's GIF, in its bubble. KLIPY keeps the file: one it has removed says so. */
export function MessageGifImage({ gif, hasText }: { gif: MessageGif; hasText: boolean }) {
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const size = fitImage(gif.width, gif.height, MAX);

  if (failed) {
    return <p className="py-1 text-sm italic text-gray-500">This GIF is not available.</p>;
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open GIF: ${gif.title}`}
        style={{ width: size.width, aspectRatio: `${size.width} / ${size.height}` }}
        className={cn(
          "my-1 block max-w-full cursor-pointer overflow-hidden rounded-md bg-gray-200 focus-visible:ring-2 focus-visible:ring-lightBlue focus-visible:outline-none",
          hasText && "mb-2",
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- KLIPY's own link, never a copy. */}
        <img
          src={gif.url}
          alt={gif.title}
          loading="lazy"
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      </button>
      {open && (
        <MediaViewer
          items={[{ id: gif.slug, name: gif.title, kind: "image", url: gif.url }]}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
