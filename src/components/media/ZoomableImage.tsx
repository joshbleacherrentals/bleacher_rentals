"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** Each click goes to the next one, and from the last back to the first. */
const ZOOMS = [1, 2, 3];

export const nextZoom = (zoom: number): number => ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length];

type Box = { left: number; top: number; width: number; height: number };

/**
 * The point of the image to enlarge around, in percent: the one under the pointer, which therefore
 * stays under it. Beside the image, its nearest edge.
 */
export function zoomPoint(pointer: { x: number; y: number }, box: Box): { x: number; y: number } {
  const percent = (at: number, start: number, size: number) =>
    size > 0 ? Math.min(100, Math.max(0, ((at - start) / size) * 100)) : 50;
  return {
    x: percent(pointer.x, box.left, box.width),
    y: percent(pointer.y, box.top, box.height),
  };
}

/** Where the image sits when it is not enlarged: offsets, unlike its rectangle, ignore the zoom. */
function restingBox(image: HTMLImageElement): Box {
  const parent = image.offsetParent?.getBoundingClientRect();
  return {
    left: (parent?.left ?? 0) + image.offsetLeft,
    top: (parent?.top ?? 0) + image.offsetTop,
    width: image.offsetWidth,
    height: image.offsetHeight,
  };
}

/**
 * An image fitted to its parent, which must hide what overflows. A click (or Enter) enlarges it to
 * twice that size, the next to three times, and the next puts it back. Moving the pointer moves over
 * the enlarged image.
 */
export function ZoomableImage({
  src,
  name,
  onError,
}: {
  src: string;
  name: string;
  onError: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const zoomed = zoom > 1;
  const next = nextZoom(zoom);
  const [point, setPoint] = useState({ x: 50, y: 50 });

  const follow = (event: React.MouseEvent<HTMLImageElement>) =>
    setPoint(zoomPoint({ x: event.clientX, y: event.clientY }, restingBox(event.currentTarget)));

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      role="button"
      tabIndex={0}
      aria-label={`${name}, zoom to ${next * 100}%`}
      draggable={false}
      onError={onError}
      onClick={(event) => {
        if (!zoomed) follow(event);
        setZoom(next);
      }}
      onPointerMove={(event) => zoomed && follow(event)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!zoomed) setPoint({ x: 50, y: 50 });
        setZoom(next);
      }}
      style={{
        transform: zoomed ? `scale(${zoom})` : undefined,
        transformOrigin: `${point.x}% ${point.y}%`,
      }}
      className={cn(
        "max-h-full max-w-full object-contain shadow-2xl transition-transform duration-150 select-none focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
        // A finger moves over the enlarged image instead of scrolling the page.
        zoomed && "touch-none",
        next > zoom ? "cursor-zoom-in" : "cursor-zoom-out",
      )}
    />
  );
}
